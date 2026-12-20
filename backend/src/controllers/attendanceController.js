import { store, ROLES, appendAuditLog, persistDatabaseState } from '../models/store.js'
import {
  markSingleAttendance,
  markBulkAttendance,
  markAttendanceAfterFaceRecognition,
  getTodayDateString,
} from '../services/attendanceService.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import {
  sendSuccess,
  sendCreated,
  sendPaginated,
} from '../utils/apiResponse.js'
import {
  NotFoundError,
  ForbiddenError,
  BadRequestError,
} from '../utils/AppError.js'

function filterRecords(query, user) {
  const {
    studentId,
    classId,
    date,
    status,
    method,
    subject,
    search,
  } = query

  let records = [...store.attendanceRecords]

  // Students can only view their own attendance records
  if (user.role === ROLES.STUDENT) {
    records = records.filter((r) => r.studentId === user.id)
  } else if (studentId) {
    records = records.filter((r) => r.studentId === studentId)
  }

  if (classId) {
    records = records.filter((r) => r.classId === classId)
  }
  if (date) {
    records = records.filter((r) => r.date === date)
  }
  if (status) {
    records = records.filter((r) => r.status === status)
  }
  if (method) {
    records = records.filter(
      (r) => r.method.toLowerCase() === String(method).toLowerCase()
    )
  }
  if (subject) {
    records = records.filter((r) =>
      r.subject.toLowerCase().includes(String(subject).toLowerCase())
    )
  }
  if (search) {
    const q = String(search).toLowerCase()
    records = records.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.rollNo.toLowerCase().includes(q) ||
        r.subject.toLowerCase().includes(q) ||
        r.courseCode.toLowerCase().includes(q)
    )
  }

  return records
}

export const getAttendanceRecords = asyncHandler(async (req, res) => {
  const { page = 1, limit = 25 } = req.query
  const filtered = filterRecords(req.query, req.user)

  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1)
  const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 25))
  const total = filtered.length
  const start = (pageNum - 1) * limitNum
  const paged = filtered.slice(start, start + limitNum)

  return sendPaginated(
    res,
    paged,
    { page: pageNum, limit: limitNum, total },
    'Attendance records retrieved'
  )
})

export const getTodayAttendance = asyncHandler(async (req, res) => {
  const today = getTodayDateString()
  const records = filterRecords({ ...req.query, date: today }, req.user)
  const markedToday =
    req.user.role === ROLES.STUDENT ? records.length > 0 : undefined

  return sendSuccess(
    res,
    {
      date: today,
      ...(markedToday !== undefined ? { markedToday } : {}),
      count: records.length,
      records,
    },
    "Today's attendance history retrieved"
  )
})

export const markFaceAttendance = asyncHandler(async (req, res) => {
  const {
    studentId,
    classId,
    date,
    session,
    imageDataUrl,
    imageBase64,
    qualityMetrics,
  } = req.body || {}

  const record = await markAttendanceAfterFaceRecognition({
    actor: req.user,
    studentId,
    classId,
    date,
    session,
    imageDataUrl: imageDataUrl || imageBase64,
    qualityMetrics,
  })

  return sendCreated(
    res,
    record,
    `Attendance marked successfully for ${record.studentName} (${record.rollNo}) at ${record.time}`
  )
})

export const getAttendanceById = asyncHandler(async (req, res) => {
  const record = store.attendanceRecords.find((r) => r.id === req.params.id)
  if (!record) {
    throw new NotFoundError('Attendance record not found')
  }
  if (req.user.role === ROLES.STUDENT && record.studentId !== req.user.id) {
    throw new ForbiddenError('Cannot view another student’s attendance record')
  }
  return sendSuccess(res, record, 'Attendance record retrieved')
})

export const markAttendance = asyncHandler(async (req, res) => {
  const { record, updated } = await markSingleAttendance({
    actor: req.user,
    ...req.body,
  })

  if (updated) {
    return sendSuccess(res, record, 'Attendance record updated')
  }
  return sendCreated(res, record, 'Attendance marked successfully')
})

export const markBulkClassAttendance = asyncHandler(async (req, res) => {
  const result = await markBulkAttendance({
    actor: req.user,
    ...req.body,
  })
  return sendSuccess(
    res,
    result,
    `Processed ${result.processedCount} attendance record(s)`
  )
})

export const updateAttendanceRecord = asyncHandler(async (req, res) => {
  const record = store.attendanceRecords.find((r) => r.id === req.params.id)
  if (!record) {
    throw new NotFoundError('Attendance record not found')
  }

  if (
    req.user.role === ROLES.TEACHER &&
    !store.settings.attendanceRules.allowManualOverride
  ) {
    throw new ForbiddenError('Manual attendance override is disabled by admin settings')
  }

  if (req.user.role === ROLES.TEACHER) {
    const cls = store.classes.find((c) => c.id === record.classId)
    if (cls && cls.teacherId !== req.user.id) {
      throw new ForbiddenError('You can only modify attendance for your own classes')
    }
  }

  const { status, time, method } = req.body
  if (status !== undefined) record.status = status
  if (time !== undefined) record.time = time
  if (method !== undefined) record.method = method
  record.markedBy = req.user.id
  record.updatedAt = new Date().toISOString()
  persistDatabaseState()

  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'ATTENDANCE_OVERRIDDEN',
    resource: `attendance:${record.id}`,
    details: `Set ${record.rollNo} (${record.courseCode}) status to ${record.status}`,
  })

  return sendSuccess(res, record, 'Attendance record updated')
})

export const deleteAttendanceRecord = asyncHandler(async (req, res) => {
  const idx = store.attendanceRecords.findIndex((r) => r.id === req.params.id)
  if (idx === -1) {
    throw new NotFoundError('Attendance record not found')
  }

  const [removed] = store.attendanceRecords.splice(idx, 1)
  persistDatabaseState()
  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'ATTENDANCE_DELETED',
    resource: `attendance:${removed.id}`,
    details: `Deleted attendance record for ${removed.rollNo} on ${removed.date}`,
  })

  return sendSuccess(res, { id: removed.id }, 'Attendance record deleted')
})

export const exportAttendance = asyncHandler(async (req, res) => {
  const { format = 'json' } = req.query
  const records = filterRecords(req.query, req.user)

  if (format === 'csv') {
    const header = [
      'id',
      'date',
      'time',
      'rollNo',
      'studentName',
      'courseCode',
      'subject',
      'section',
      'status',
      'method',
      'confidence',
    ].join(',')

    const escapeCsv = (val) => {
      const s = val === null || val === undefined ? '' : String(val)
      return s.includes(',') || s.includes('"')
        ? `"${s.replace(/"/g, '""')}"`
        : s
    }

    const rows = records.map((r) =>
      [
        r.id,
        r.date,
        r.time,
        r.rollNo,
        r.studentName,
        r.courseCode,
        r.subject,
        r.section,
        r.status,
        r.method,
        r.confidence ?? '',
      ]
        .map(escapeCsv)
        .join(',')
    )

    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="attendance-export.csv"')
    return res.status(200).send([header, ...rows].join('\n'))
  }

  if (format !== 'json') {
    throw new BadRequestError("Unsupported export format. Use 'json' or 'csv'")
  }

  return sendSuccess(res, { count: records.length, records }, 'Attendance exported')
})
