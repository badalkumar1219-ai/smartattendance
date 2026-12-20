import bcrypt from 'bcryptjs'
import { env } from '../config/env.js'
import {
  store,
  ROLES,
  ATTENDANCE_STATUS,
  sanitizeUser,
  generateId,
  appendAuditLog,
} from '../models/store.js'
import { calculateStudentAttendanceStats } from '../services/attendanceService.js'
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

function buildTeacherDto(teacher) {
  const classes = store.classes.filter((c) => c.teacherId === teacher.id)
  return {
    ...sanitizeUser(teacher),
    subjectsCount: classes.length,
    classes: classes.map(({ studentIds, ...cls }) => ({
      ...cls,
      students: studentIds.length,
    })),
  }
}

export const getAllTeachers = asyncHandler(async (req, res) => {
  const { search = '', department, status, page = 1, limit = 20 } = req.query

  let teachers = store.users.filter((u) => u.role === ROLES.TEACHER)

  if (search) {
    const q = String(search).toLowerCase()
    teachers = teachers.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.department?.toLowerCase().includes(q) ||
        t.employeeId?.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q)
    )
  }
  if (department) {
    teachers = teachers.filter(
      (t) => t.department?.toLowerCase() === String(department).toLowerCase()
    )
  }
  if (status) {
    teachers = teachers.filter((t) => t.status === status)
  }

  const mapped = teachers.map(buildTeacherDto)
  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1)
  const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20))
  const total = mapped.length
  const start = (pageNum - 1) * limitNum
  const paged = mapped.slice(start, start + limitNum)

  return sendPaginated(
    res,
    paged,
    { page: pageNum, limit: limitNum, total },
    'Teachers retrieved'
  )
})

export const getTeacherById = asyncHandler(async (req, res) => {
  const teacher = store.users.find(
    (u) => u.id === req.params.id && u.role === ROLES.TEACHER
  )
  if (!teacher) {
    throw new NotFoundError('Teacher not found')
  }
  return sendSuccess(res, buildTeacherDto(teacher), 'Teacher retrieved')
})

export const createTeacher = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password = 'demo123',
    employeeId,
    department = 'Computer Science',
    designation = 'Assistant Professor',
    status = 'active',
  } = req.body

  const normalizedEmail = email.trim().toLowerCase()
  if (store.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    throw new ConflictError('Email is already registered')
  }

  if (
    employeeId &&
    store.users.some(
      (u) =>
        u.employeeId && u.employeeId.toLowerCase() === employeeId.trim().toLowerCase()
    )
  ) {
    throw new ConflictError('Employee ID already exists')
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptSaltRounds)
  const initials = name
    .trim()
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

  const newTeacher = {
    id: `t-${Date.now().toString(36)}`,
    role: ROLES.TEACHER,
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    avatar: initials || 'TR',
    employeeId:
      employeeId?.trim() || `EMP${Math.floor(100 + Math.random() * 900)}`,
    department,
    designation,
    status,
    createdAt: new Date().toISOString(),
  }

  store.users.push(newTeacher)
  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'TEACHER_CREATED',
    resource: `teacher:${newTeacher.id}`,
    details: `Created teacher ${newTeacher.name} (${newTeacher.employeeId})`,
  })

  return sendCreated(res, buildTeacherDto(newTeacher), 'Teacher created successfully')
})

export const updateTeacher = asyncHandler(async (req, res) => {
  const teacher = store.users.find(
    (u) => u.id === req.params.id && u.role === ROLES.TEACHER
  )
  if (!teacher) {
    throw new NotFoundError('Teacher not found')
  }

  const isAdmin = req.user.role === ROLES.ADMIN
  if (!isAdmin && req.user.id !== teacher.id) {
    throw new ForbiddenError('Cannot update another teacher')
  }

  const allowedFields = isAdmin
    ? ['name', 'email', 'employeeId', 'department', 'designation', 'status']
    : ['name', 'designation']

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      if (field === 'email') {
        const nextEmail = req.body.email.trim().toLowerCase()
        const conflict = store.users.some(
          (u) => u.id !== teacher.id && u.email.toLowerCase() === nextEmail
        )
        if (conflict) throw new ConflictError('Email is already in use')
        teacher.email = nextEmail
      } else {
        teacher[field] = req.body[field]
      }
    }
  }

  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'TEACHER_UPDATED',
    resource: `teacher:${teacher.id}`,
    details: `Updated teacher ${teacher.name}`,
  })

  return sendSuccess(res, buildTeacherDto(teacher), 'Teacher updated successfully')
})

export const deleteTeacher = asyncHandler(async (req, res) => {
  const idx = store.users.findIndex(
    (u) => u.id === req.params.id && u.role === ROLES.TEACHER
  )
  if (idx === -1) {
    throw new NotFoundError('Teacher not found')
  }

  const [removed] = store.users.splice(idx, 1)
  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'TEACHER_DELETED',
    resource: `teacher:${removed.id}`,
    details: `Removed teacher ${removed.name} (${removed.employeeId})`,
  })

  return sendSuccess(res, { id: removed.id }, 'Teacher deleted successfully')
})

export const getTeacherDashboard = asyncHandler(async (req, res) => {
  const teacherId =
    !req.params.id || req.params.id === 'me' ? req.user.id : req.params.id
  if (req.user.role === ROLES.TEACHER && req.user.id !== teacherId) {
    throw new ForbiddenError('Cannot access another teacher dashboard')
  }

  const teacher = store.users.find(
    (u) => u.id === teacherId && u.role === ROLES.TEACHER
  )
  if (!teacher) {
    throw new NotFoundError('Teacher not found')
  }

  const classes = store.classes.filter((c) => c.teacherId === teacher.id)
  const classIds = new Set(classes.map((c) => c.id))
  const uniqueStudents = new Set(classes.flatMap((c) => c.studentIds))
  const records = store.attendanceRecords.filter((r) => classIds.has(r.classId))

  const presentCount = records.filter(
    (r) =>
      r.status === ATTENDANCE_STATUS.PRESENT || r.status === ATTENDANCE_STATUS.LATE
  ).length
  const avgAttendance =
    records.length > 0 ? Math.round((presentCount / records.length) * 100) : 0

  const enrolledStudents = [...uniqueStudents].map((sid) =>
    calculateStudentAttendanceStats(sid)
  )
  const atRiskStudents = enrolledStudents.filter((s) => s.atRisk).length

  const classDtos = classes.map(({ studentIds, ...cls }) => {
    const clsRecords = records.filter((r) => r.classId === cls.id)
    const clsAttended = clsRecords.filter(
      (r) =>
        r.status === ATTENDANCE_STATUS.PRESENT || r.status === ATTENDANCE_STATUS.LATE
    ).length
    return {
      ...cls,
      students: studentIds.length,
      totalSessions: clsRecords.length,
      avgAttendance:
        clsRecords.length > 0
          ? Math.round((clsAttended / clsRecords.length) * 100)
          : 0,
      lastSession: clsRecords[0]?.date || null,
    }
  })

  return sendSuccess(
    res,
    {
      teacher: sanitizeUser(teacher),
      summary: {
        totalClasses: classes.length,
        totalStudents: uniqueStudents.size,
        recordsLogged: records.length,
        avgAttendancePercent: avgAttendance,
        atRiskStudents,
      },
      classes: classDtos,
      recentRecords: records.slice(0, 10),
    },
    'Teacher dashboard retrieved'
  )
})

export const getTeacherClasses = asyncHandler(async (req, res) => {
  const teacherId =
    !req.params.id || req.params.id === 'me' ? req.user.id : req.params.id
  const teacher = store.users.find(
    (u) => u.id === teacherId && u.role === ROLES.TEACHER
  )
  if (!teacher) {
    throw new NotFoundError('Teacher not found')
  }

  const classes = store.classes
    .filter((c) => c.teacherId === teacherId)
    .map(({ studentIds, ...cls }) => {
      const clsRecords = store.attendanceRecords.filter((r) => r.classId === cls.id)
      const clsAttended = clsRecords.filter(
        (r) =>
          r.status === ATTENDANCE_STATUS.PRESENT || r.status === ATTENDANCE_STATUS.LATE
      ).length
      return {
        ...cls,
        students: studentIds.length,
        studentIds,
        totalSessions: clsRecords.length,
        avgAttendance:
          clsRecords.length > 0
            ? Math.round((clsAttended / clsRecords.length) * 100)
            : 0,
        lastSession: clsRecords[0]?.date || null,
      }
    })

  return sendSuccess(res, classes, 'Teacher classes retrieved')
})

export const createTeacherClass = asyncHandler(async (req, res) => {
  const teacherId =
    !req.params.id || req.params.id === 'me' ? req.user.id : req.params.id
  if (req.user.role === ROLES.TEACHER && req.user.id !== teacherId) {
    throw new ForbiddenError('Teachers can only create classes for themselves')
  }

  const teacher = store.users.find(
    (u) => u.id === teacherId && u.role === ROLES.TEACHER
  )
  if (!teacher) {
    throw new NotFoundError('Teacher not found')
  }

  const {
    name,
    code,
    section = 'A',
    department = teacher.department,
    time = '10:00 AM',
    room = 'Room 101',
    studentIds = [],
  } = req.body

  const newClass = {
    id: generateId('c'),
    name: name.trim(),
    code: code.trim().toUpperCase(),
    section,
    department,
    teacherId,
    time,
    room,
    studentIds,
  }

  store.classes.push(newClass)
  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'CLASS_CREATED',
    resource: `class:${newClass.id}`,
    details: `Created class ${newClass.code} (${newClass.name})`,
  })

  return sendCreated(
    res,
    { ...newClass, students: newClass.studentIds.length },
    'Class created successfully'
  )
})

export const getClassStudents = asyncHandler(async (req, res) => {
  const cls = store.classes.find((c) => c.id === req.params.classId)
  if (!cls) {
    throw new NotFoundError('Class not found')
  }

  if (req.user.role === ROLES.TEACHER && cls.teacherId !== req.user.id) {
    throw new ForbiddenError('You are not assigned to this class')
  }

  const students = cls.studentIds
    .map((sid) => store.users.find((u) => u.id === sid && u.role === ROLES.STUDENT))
    .filter(Boolean)
    .map((student) => ({
      ...sanitizeUser(student),
      stats: calculateStudentAttendanceStats(student.id),
    }))

  return sendSuccess(
    res,
    {
      class: {
        id: cls.id,
        name: cls.name,
        code: cls.code,
        section: cls.section,
        time: cls.time,
        room: cls.room,
      },
      students,
    },
    'Class students retrieved'
  )
})
