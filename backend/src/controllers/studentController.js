import {
  store,
  ROLES,
  sanitizeUser,
  appendAuditLog,
} from '../models/store.js'
import { createUserAccount } from '../services/authService.js'
import {
  calculateStudentAttendanceStats,
  getStudentSubjectBreakdown,
} from '../services/attendanceService.js'
import {
  registerFaceForStudent,
  getStudentFaceStatusPayload,
  resetStudentFaceRegistration,
} from '../services/faceRegistrationService.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import {
  sendSuccess,
  sendCreated,
  sendPaginated,
} from '../utils/apiResponse.js'
import {
  NotFoundError,
  ConflictError,
  ForbiddenError,
} from '../utils/AppError.js'

function buildStudentDto(student) {
  const stats = calculateStudentAttendanceStats(student.id)
  return {
    ...sanitizeUser(student),
    attendance: stats.percentage,
    stats,
  }
}

export const getAllStudents = asyncHandler(async (req, res) => {
  const { search = '', department, year, status, page = 1, limit = 20 } = req.query

  let students = store.users.filter((u) => u.role === ROLES.STUDENT)

  if (search) {
    const q = String(search).toLowerCase()
    students = students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.rollNo?.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    )
  }
  if (department) {
    students = students.filter(
      (s) => s.department?.toLowerCase() === String(department).toLowerCase()
    )
  }
  if (year) {
    students = students.filter((s) =>
      s.year?.toLowerCase().includes(String(year).toLowerCase())
    )
  }

  let mapped = students.map(buildStudentDto)

  if (status) {
    mapped = mapped.filter((s) => s.status === status)
  }

  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1)
  const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20))
  const total = mapped.length
  const start = (pageNum - 1) * limitNum
  const paged = mapped.slice(start, start + limitNum)

  return sendPaginated(
    res,
    paged,
    { page: pageNum, limit: limitNum, total },
    'Students retrieved'
  )
})

export const getStudentById = asyncHandler(async (req, res) => {
  const student = store.users.find(
    (u) => u.id === req.params.id && u.role === ROLES.STUDENT
  )
  if (!student) {
    throw new NotFoundError('Student not found')
  }

  const enrolledClasses = store.classes
    .filter((c) => c.studentIds.includes(student.id))
    .map(({ studentIds, ...cls }) => ({
      ...cls,
      studentCount: studentIds.length,
    }))

  return sendSuccess(
    res,
    {
      ...buildStudentDto(student),
      enrolledClasses,
      subjectBreakdown: getStudentSubjectBreakdown(student.id),
    },
    'Student profile retrieved'
  )
})

export const createStudent = asyncHandler(async (req, res) => {
  const newStudent = await createUserAccount({
    ...req.body,
    role: ROLES.STUDENT,
  })

  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'STUDENT_CREATED',
    resource: `student:${newStudent.id}`,
    details: `Created student ${newStudent.name} (${newStudent.rollNo})`,
  })

  return sendCreated(res, buildStudentDto(newStudent), 'Student created successfully')
})

export const updateStudent = asyncHandler(async (req, res) => {
  const student = store.users.find(
    (u) => u.id === req.params.id && u.role === ROLES.STUDENT
  )
  if (!student) {
    throw new NotFoundError('Student not found')
  }

  // Students can only edit basic profile fields on themselves
  const isPrivileged = [ROLES.ADMIN, ROLES.TEACHER].includes(req.user.role)
  if (!isPrivileged && req.user.id !== student.id) {
    throw new ForbiddenError('Cannot update another student')
  }

  const allowedFields = isPrivileged
    ? ['name', 'email', 'rollNo', 'department', 'year', 'section', 'status']
    : ['name']

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      if (field === 'email') {
        const nextEmail = req.body.email.trim().toLowerCase()
        const conflict = store.users.some(
          (u) => u.id !== student.id && u.email.toLowerCase() === nextEmail
        )
        if (conflict) throw new ConflictError('Email is already in use')
        student.email = nextEmail
      } else {
        student[field] = req.body[field]
      }
    }
  }

  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'STUDENT_UPDATED',
    resource: `student:${student.id}`,
    details: `Updated student ${student.name}`,
  })

  return sendSuccess(res, buildStudentDto(student), 'Student updated successfully')
})

export const deleteStudent = asyncHandler(async (req, res) => {
  const idx = store.users.findIndex(
    (u) => u.id === req.params.id && u.role === ROLES.STUDENT
  )
  if (idx === -1) {
    throw new NotFoundError('Student not found')
  }

  const [removed] = store.users.splice(idx, 1)
  store.classes.forEach((cls) => {
    cls.studentIds = cls.studentIds.filter((id) => id !== removed.id)
  })
  store.attendanceRecords = store.attendanceRecords.filter(
    (r) => r.studentId !== removed.id
  )

  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'STUDENT_DELETED',
    resource: `student:${removed.id}`,
    details: `Removed student ${removed.name} (${removed.rollNo})`,
  })

  return sendSuccess(res, { id: removed.id }, 'Student deleted successfully')
})

export const getStudentDashboard = asyncHandler(async (req, res) => {
  const studentId =
    !req.params.id || req.params.id === 'me' ? req.user.id : req.params.id
  if (req.user.role === ROLES.STUDENT && req.user.id !== studentId) {
    throw new ForbiddenError('Cannot access another student dashboard')
  }

  const student = store.users.find(
    (u) => u.id === studentId && u.role === ROLES.STUDENT
  )
  if (!student) {
    throw new NotFoundError('Student not found')
  }

  const stats = calculateStudentAttendanceStats(student.id)
  const subjectBreakdown = getStudentSubjectBreakdown(student.id)
  const studentRecords = store.attendanceRecords.filter((r) => r.studentId === student.id)
  const recentRecords = studentRecords.slice(0, 10)

  const monthMap = new Map()
  for (const rec of studentRecords) {
    const dt = new Date(`${rec.date}T00:00:00`)
    if (Number.isNaN(dt.getTime())) continue
    const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
    if (!monthMap.has(label)) {
      monthMap.set(label, { month: label, attended: 0, total: 0, rate: 0 })
    }
    const bucket = monthMap.get(label)
    bucket.total += 1
    if (rec.status === 'present' || rec.status === 'late') bucket.attended += 1
    bucket.rate = Math.round((bucket.attended / bucket.total) * 100)
  }
  const monthlyTrendData = Array.from(monthMap.values()).map(({ month, rate }) => ({
    month,
    rate,
  }))

  const enrolledClasses = store.classes
    .filter((c) => c.studentIds.includes(student.id))
    .map(({ studentIds, ...cls }) => ({
      ...cls,
      studentCount: studentIds.length,
    }))

  return sendSuccess(
    res,
    {
      student: sanitizeUser(student),
      stats,
      subjectBreakdown,
      monthlyTrendData,
      recentRecords,
      enrolledClasses,
    },
    'Student dashboard retrieved'
  )
})

export const getStudentAttendanceSummary = asyncHandler(async (req, res) => {
  const studentId = req.params.id
  const student = store.users.find(
    (u) => u.id === studentId && u.role === ROLES.STUDENT
  )
  if (!student) {
    throw new NotFoundError('Student not found')
  }

  const records = store.attendanceRecords.filter((r) => r.studentId === studentId)
  return sendSuccess(
    res,
    {
      studentId,
      stats: calculateStudentAttendanceStats(studentId),
      subjects: getStudentSubjectBreakdown(studentId),
      records,
    },
    'Student attendance summary retrieved'
  )
})

export const getStudentFaceStatus = asyncHandler(async (req, res) => {
  const studentId =
    !req.params.id || req.params.id === 'me' ? req.user.id : req.params.id
  if (req.user.role === ROLES.STUDENT && req.user.id !== studentId) {
    throw new ForbiddenError('Cannot access another student face registration status')
  }

  const statusPayload = getStudentFaceStatusPayload(studentId)
  return sendSuccess(res, statusPayload, 'Face registration status retrieved')
})

export const registerStudentFace = asyncHandler(async (req, res) => {
  const studentId =
    !req.params.id || req.params.id === 'me' ? req.user.id : req.params.id
  if (req.user.role === ROLES.STUDENT && req.user.id !== studentId) {
    throw new ForbiddenError('Cannot register face for another student')
  }

  const {
    imageDataUrl,
    imageBase64,
    useProfilePhoto = false,
    source = 'camera',
    qualityMetrics = {},
  } = req.body || {}

  const result = await registerFaceForStudent({
    actor: req.user,
    studentId,
    imageDataUrl: imageDataUrl || imageBase64,
    useProfilePhoto: Boolean(useProfilePhoto),
    source,
    qualityMetrics,
  })

  const updatedStudent = store.users.find((u) => u.id === studentId)

  return sendCreated(
    res,
    {
      student: sanitizeUser(updatedStudent),
      ...result,
    },
    'Student face registered and staged securely for AWS S3 and Rekognition'
  )
})

export const deleteStudentFace = asyncHandler(async (req, res) => {
  const result = await resetStudentFaceRegistration({
    actor: req.user,
    studentId: req.params.id,
  })
  return sendSuccess(res, result, 'Student face registration cleared')
})
