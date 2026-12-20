import {
  store,
  ROLES,
  ATTENDANCE_STATUS,
  ATTENDANCE_METHOD,
  generateId,
  appendAuditLog,
  persistDatabaseState,
} from '../models/store.js'
import {
  verifyFaceWithRekognition,
  publishAttendanceAlert,
} from './awsService.js'
import { validateFaceImage } from '../utils/imageValidator.js'
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/AppError.js'

export function getTodayDateString() {
  return new Date().toISOString().slice(0, 10)
}

export function calculateStudentAttendanceStats(studentId) {
  const records = store.attendanceRecords.filter((r) => r.studentId === studentId)
  const total = records.length
  const present = records.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length
  const late = records.filter((r) => r.status === ATTENDANCE_STATUS.LATE).length
  const absent = records.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length
  const attended = present + late
  const percentage = total > 0 ? Math.round((attended / total) * 100) : 0
  const minRequired = store.settings.attendanceRules.minAttendancePercent

  return {
    totalClasses: total,
    present,
    late,
    absent,
    percentage,
    atRisk: total > 0 && percentage < minRequired,
  }
}

export function getStudentSubjectBreakdown(studentId) {
  const records = store.attendanceRecords.filter((r) => r.studentId === studentId)
  const enrolledClasses = store.classes.filter((c) => c.studentIds.includes(studentId))

  const bySubject = new Map()
  for (const cls of enrolledClasses) {
    bySubject.set(cls.id, {
      classId: cls.id,
      subject: cls.name,
      courseCode: cls.code,
      present: 0,
      late: 0,
      absent: 0,
      total: 0,
      percent: 0,
    })
  }

  for (const rec of records) {
    if (!bySubject.has(rec.classId)) {
      bySubject.set(rec.classId, {
        classId: rec.classId,
        subject: rec.subject,
        courseCode: rec.courseCode,
        present: 0,
        late: 0,
        absent: 0,
        total: 0,
        percent: 0,
      })
    }
    const entry = bySubject.get(rec.classId)
    entry.total += 1
    if (rec.status === ATTENDANCE_STATUS.PRESENT) entry.present += 1
    else if (rec.status === ATTENDANCE_STATUS.LATE) entry.late += 1
    else entry.absent += 1
    entry.percent =
      entry.total > 0
        ? Math.round(((entry.present + entry.late) / entry.total) * 100)
        : 0
  }

  return Array.from(bySubject.values())
}

function formatCurrentTimeLabel() {
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

async function checkAndTriggerThresholdAlert(student, subject) {
  if (!store.settings.attendanceRules.notifyBelowThreshold) return
  const stats = calculateStudentAttendanceStats(student.id)
  if (!stats.atRisk) return

  student.status = 'at-risk'
  const exists = store.alerts.some(
    (a) => !a.resolved && a.studentId === student.id && a.type === 'warning'
  )
  if (!exists) {
    const message = `${student.name} attendance dropped to ${stats.percentage}% in ${subject}`
    store.alerts.unshift({
      id: generateId('alt'),
      type: 'warning',
      message,
      studentId: student.id,
      department: student.department,
      resolved: false,
      createdAt: new Date().toISOString(),
    })
    await publishAttendanceAlert({
      subject: 'Low Attendance Alert',
      message,
      metadata: { studentId: student.id, percentage: stats.percentage },
    })
  }
}

/**
 * Automatic attendance marking after successful face recognition.
 * - Validates captured image format/quality before recognition.
 * - Supports student self-verification and teacher/admin live face identification.
 * - Prevents duplicate attendance per student, class, date, and session.
 * - Never marks unknown or unmatched faces present.
 */
export async function markAttendanceAfterFaceRecognition({
  actor,
  studentId = null,
  classId = null,
  date = null,
  session = 'Morning (09:00)',
  imageDataUrl,
  qualityMetrics = {},
}) {
  const isStudentActor = actor.role === ROLES.STUDENT
  let student = null
  let verification = null

  if (isStudentActor || studentId) {
    const targetStudentId = isStudentActor ? actor.id : studentId
    student = store.users.find(
      (u) => u.id === targetStudentId && u.role === ROLES.STUDENT
    )
    if (!student) {
      throw new NotFoundError('Student not found')
    }
    if (!student.faceRegistered) {
      throw new ForbiddenError(
        'Face is not registered for this student. Unknown or unregistered faces cannot be marked present.',
        'UNKNOWN_FACE'
      )
    }

    // Validate image bytes & dimensions prior to running Rekognition
    validateFaceImage(imageDataUrl, qualityMetrics)

    verification = await verifyFaceWithRekognition({
      student,
      imageBase64: imageDataUrl,
    })
  } else {
    // Teacher/Admin live camera scan: identify the student from Rekognition ExternalImageId (USN)
    validateFaceImage(imageDataUrl, qualityMetrics)
    verification = await verifyFaceWithRekognition({
      student: null,
      imageBase64: imageDataUrl,
    })
  }

  // Unknown faces must never be marked present
  if (!verification || !verification.matched) {
    appendAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ATTENDANCE_FACE_REJECTED',
      resource: student ? `student:${student.id}` : 'face:unmatched',
      details: verification?.reason || 'Unknown face rejected',
    })
    throw new ForbiddenError(
      verification?.reason || 'Unknown face — face recognition failed. Attendance not marked.',
      'UNKNOWN_FACE'
    )
  }

  if (!student) {
    const matchedKey = String(verification.matchedExternalImageId || '').toLowerCase()
    student = store.users.find(
      (u) =>
        u.role === ROLES.STUDENT &&
        ((u.rollNo && u.rollNo.toLowerCase() === matchedKey) ||
          u.id.toLowerCase() === matchedKey)
    )
    if (!student) {
      throw new ForbiddenError(
        'Recognized face is not associated with a registered student USN. Attendance not marked.',
        'UNKNOWN_FACE'
      )
    }
  } else if (
    verification.matchedExternalImageId &&
    student.rollNo &&
    verification.matchedExternalImageId.toLowerCase() !== student.rollNo.toLowerCase()
  ) {
    throw new ForbiddenError(
      'Recognized face does not match the authenticated student ID. Attendance not marked.',
      'UNKNOWN_FACE'
    )
  }

  // Resolve class (provided or first enrolled class)
  const cls = classId
    ? store.classes.find((c) => c.id === classId)
    : store.classes.find((c) => c.studentIds.includes(student.id)) || store.classes[0]

  if (!cls) {
    throw new NotFoundError('Class not found for attendance marking')
  }

  if (actor.role === ROLES.TEACHER && cls.teacherId !== actor.id) {
    throw new ForbiddenError('You can only mark attendance for your assigned classes')
  }

  const targetDate = date || getTodayDateString()

  // Prevent duplicate attendance for the same student, class, date, and session
  const alreadyMarkedSession = store.attendanceRecords.find(
    (r) =>
      r.studentId === student.id &&
      r.classId === cls.id &&
      r.date === targetDate &&
      r.session === session
  )
  if (alreadyMarkedSession) {
    throw new ConflictError(
      `Attendance has already been marked for ${student.name} (${student.rollNo}) in ${cls.code} (${session}) on ${targetDate}.`,
      'DUPLICATE_DAILY_ATTENDANCE'
    )
  }

  const nowIso = new Date().toISOString()
  const timeLabel = formatCurrentTimeLabel()

  const record = {
    id: generateId('att'),
    studentId: student.id,
    rollNo: student.rollNo,
    studentName: student.name,
    classId: cls.id,
    subject: cls.name,
    courseCode: cls.code,
    section: cls.section,
    date: targetDate,
    time: timeLabel,
    session,
    status: ATTENDANCE_STATUS.PRESENT,
    method: ATTENDANCE_METHOD.FACE_RECOGNITION,
    confidence: verification.confidence ?? null,
    markedBy: actor.id,
    awsMetadata: {
      provider: verification.provider || 'aws-rekognition',
      collectionId: verification.collectionId,
      faceId: verification.faceId || null,
      matchedExternalImageId: verification.matchedExternalImageId || student.rollNo,
      boundingBox: verification.boundingBox || null,
      livenessVerified: Boolean(verification.livenessVerified),
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  }

  store.attendanceRecords.unshift(record)
  persistDatabaseState()
  await checkAndTriggerThresholdAlert(student, cls.code)

  appendAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ATTENDANCE_AUTO_MARKED',
    resource: `attendance:${record.id}`,
    details: `${student.rollNo} (${student.name}) marked present via Face Recognition (${session}) on ${targetDate} at ${timeLabel}`,
  })

  return record
}

export async function markSingleAttendance({
  actor,
  studentId,
  classId,
  date,
  session = 'Morning (09:00)',
  status,
  method = ATTENDANCE_METHOD.MANUAL,
  imageBase64 = null,
  time = null,
}) {
  const student = store.users.find(
    (u) => u.id === studentId && u.role === ROLES.STUDENT
  )
  if (!student) {
    throw new NotFoundError('Student not found')
  }

  const cls = store.classes.find((c) => c.id === classId)
  if (!cls) {
    throw new NotFoundError('Class not found')
  }

  if (actor.role === ROLES.STUDENT) {
    if (actor.id !== student.id) {
      throw new ForbiddenError('Students can only mark their own attendance')
    }
    if (method !== ATTENDANCE_METHOD.FACE_RECOGNITION) {
      throw new ForbiddenError('Students can only mark attendance via Face Recognition')
    }
  }

  const targetDate = date || getTodayDateString()

  if (method === ATTENDANCE_METHOD.FACE_RECOGNITION) {
    const duplicateSession = store.attendanceRecords.find(
      (r) =>
        r.studentId === student.id &&
        r.classId === cls.id &&
        r.date === targetDate &&
        r.session === session
    )
    if (duplicateSession) {
      throw new ConflictError(
        `Attendance has already been marked for ${student.name} (${student.rollNo}) in ${cls.code} (${session}) on ${targetDate}.`,
        'DUPLICATE_DAILY_ATTENDANCE'
      )
    }

    const verification = await verifyFaceWithRekognition({ student, imageBase64 })
    if (!verification || !verification.matched) {
      throw new ForbiddenError(
        verification?.reason || 'Unknown face — face verification failed.',
        'UNKNOWN_FACE'
      )
    }

    const now = new Date().toISOString()
    const record = {
      id: generateId('att'),
      studentId: student.id,
      rollNo: student.rollNo,
      studentName: student.name,
      classId: cls.id,
      subject: cls.name,
      courseCode: cls.code,
      section: cls.section,
      date: targetDate,
      time: time || formatCurrentTimeLabel(),
      session,
      status: status || ATTENDANCE_STATUS.PRESENT,
      method,
      confidence: verification.confidence ?? null,
      markedBy: actor.id,
      awsMetadata: {
        provider: verification.provider || 'aws-rekognition',
        collectionId: verification.collectionId,
        faceId: verification.faceId || null,
        livenessVerified: Boolean(verification.livenessVerified),
      },
      createdAt: now,
      updatedAt: now,
    }

    store.attendanceRecords.unshift(record)
    persistDatabaseState()
    await checkAndTriggerThresholdAlert(student, cls.code)
    return { record, updated: false }
  }

  const resolvedStatus = status || ATTENDANCE_STATUS.PRESENT
  const resolvedTime =
    resolvedStatus === ATTENDANCE_STATUS.ABSENT
      ? '—'
      : time || formatCurrentTimeLabel()

  const now = new Date().toISOString()

  const existing = store.attendanceRecords.find(
    (r) =>
      r.studentId === student.id &&
      r.classId === cls.id &&
      r.date === targetDate &&
      r.session === session
  )

  if (existing) {
    existing.status = resolvedStatus
    existing.method = method
    existing.time = resolvedTime
    existing.markedBy = actor.id
    existing.updatedAt = now
    persistDatabaseState()

    await checkAndTriggerThresholdAlert(student, cls.code)
    appendAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ATTENDANCE_UPDATED',
      resource: `attendance:${existing.id}`,
      details: `${student.rollNo} marked ${resolvedStatus} for ${cls.code} on ${targetDate}`,
    })
    return { record: existing, updated: true }
  }

  const record = {
    id: generateId('att'),
    studentId: student.id,
    rollNo: student.rollNo,
    studentName: student.name,
    classId: cls.id,
    subject: cls.name,
    courseCode: cls.code,
    section: cls.section,
    date: targetDate,
    time: resolvedTime,
    session,
    status: resolvedStatus,
    method,
    confidence: null,
    markedBy: actor.id,
    awsMetadata: null,
    createdAt: now,
    updatedAt: now,
  }

  store.attendanceRecords.unshift(record)
  persistDatabaseState()
  await checkAndTriggerThresholdAlert(student, cls.code)

  appendAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ATTENDANCE_MARKED',
    resource: `attendance:${record.id}`,
    details: `${student.rollNo} marked ${resolvedStatus} (${method}) for ${cls.code}`,
  })

  return { record, updated: false }
}

export async function markBulkAttendance({
  actor,
  classId,
  date,
  session = 'Morning (09:00)',
  records,
  aiScanAll = false,
}) {
  const cls = store.classes.find((c) => c.id === classId)
  if (!cls) {
    throw new NotFoundError('Class not found')
  }

  if (actor.role === ROLES.TEACHER && cls.teacherId !== actor.id) {
    throw new ForbiddenError('You can only mark attendance for your assigned classes')
  }

  const targetDate = date || getTodayDateString()
  const itemsToProcess =
    Array.isArray(records) && records.length > 0
      ? records
      : cls.studentIds.map((studentId) => ({
          studentId,
          status: ATTENDANCE_STATUS.PRESENT,
          method: aiScanAll
            ? ATTENDANCE_METHOD.FACE_RECOGNITION
            : ATTENDANCE_METHOD.MANUAL,
        }))

  const results = []
  const errors = []

  for (const item of itemsToProcess) {
    try {
      const { record, updated } = await markSingleAttendance({
        actor,
        studentId: item.studentId,
        classId: cls.id,
        date: targetDate,
        session,
        status: item.status,
        method:
          item.method ||
          (aiScanAll ? ATTENDANCE_METHOD.FACE_RECOGNITION : ATTENDANCE_METHOD.MANUAL),
        time: item.time,
      })
      results.push({ ...record, updated })
    } catch (err) {
      errors.push({
        studentId: item.studentId,
        message: err.message,
        code: err.code || 'MARK_FAILED',
      })
    }
  }

  return {
    classId: cls.id,
    date: targetDate,
    session,
    processedCount: results.length,
    errorCount: errors.length,
    records: results,
    errors,
  }
}
