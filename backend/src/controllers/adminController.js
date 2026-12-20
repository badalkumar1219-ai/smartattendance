import bcrypt from 'bcryptjs'
import { env } from '../config/env.js'
import { getAwsIntegrationStatus } from '../config/aws.js'
import {
  store,
  ROLES,
  APP_MODES,
  ATTENDANCE_STATUS,
  generateId,
  appendAuditLog,
  getAppMode,
  setAppMode,
} from '../models/store.js'
import { calculateStudentAttendanceStats } from '../services/attendanceService.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { sendSuccess, sendCreated } from '../utils/apiResponse.js'
import {
  NotFoundError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
} from '../utils/AppError.js'

function computeDepartmentStats() {
  return store.departments.map((dept) => {
    const deptStudents = store.users.filter(
      (u) => u.role === ROLES.STUDENT && u.department === dept.name
    )
    const deptTeachers = store.users.filter(
      (u) => u.role === ROLES.TEACHER && u.department === dept.name
    )

    let avgAttendance = 0
    const studentsWithRecords = deptStudents.filter(
      (s) => calculateStudentAttendanceStats(s.id).totalClasses > 0
    )
    if (studentsWithRecords.length > 0) {
      const sum = studentsWithRecords.reduce(
        (acc, s) => acc + calculateStudentAttendanceStats(s.id).percentage,
        0
      )
      avgAttendance = Math.round(sum / studentsWithRecords.length)
    }

    return {
      id: dept.id,
      name: dept.name,
      code: dept.code,
      students: deptStudents.length,
      teachers: deptTeachers.length,
      avgAttendance,
    }
  })
}

function buildWeeklySummaryFromRecords(records) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  const map = new Map(days.map((d) => [d, { day: d, present: 0, absent: 0, late: 0 }]))

  for (const rec of records) {
    const dt = new Date(`${rec.date}T00:00:00`)
    if (Number.isNaN(dt.getTime())) continue
    const dayName = dt.toLocaleDateString('en-US', { weekday: 'short' })
    if (!map.has(dayName)) continue
    const bucket = map.get(dayName)
    if (rec.status === ATTENDANCE_STATUS.PRESENT) bucket.present += 1
    else if (rec.status === ATTENDANCE_STATUS.LATE) bucket.late += 1
    else bucket.absent += 1
  }

  return Array.from(map.values())
}

function buildMonthlyTrendFromRecords(records) {
  const byMonth = new Map()
  for (const rec of records) {
    const dt = new Date(`${rec.date}T00:00:00`)
    if (Number.isNaN(dt.getTime())) continue
    const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
    if (!byMonth.has(label)) {
      byMonth.set(label, { month: label, attended: 0, total: 0, rate: 0 })
    }
    const entry = byMonth.get(label)
    entry.total += 1
    if (rec.status === ATTENDANCE_STATUS.PRESENT || rec.status === ATTENDANCE_STATUS.LATE) {
      entry.attended += 1
    }
    entry.rate = Math.round((entry.attended / entry.total) * 100)
  }
  return Array.from(byMonth.values()).map(({ month, rate }) => ({ month, rate }))
}

export const getAdminDashboard = asyncHandler(async (req, res) => {
  const students = store.users.filter((u) => u.role === ROLES.STUDENT)
  const teachers = store.users.filter((u) => u.role === ROLES.TEACHER)

  const studentStats = students.map((s) => calculateStudentAttendanceStats(s.id))
  const withRecords = studentStats.filter((st) => st.totalClasses > 0)
  const atRiskCount = withRecords.filter((st) => st.atRisk).length
  const overallAttendance =
    withRecords.length > 0
      ? Math.round(
          withRecords.reduce((acc, st) => acc + st.percentage, 0) / withRecords.length
        )
      : 0

  const present = store.attendanceRecords.filter(
    (r) => r.status === ATTENDANCE_STATUS.PRESENT
  ).length
  const late = store.attendanceRecords.filter(
    (r) => r.status === ATTENDANCE_STATUS.LATE
  ).length
  const absent = store.attendanceRecords.filter(
    (r) => r.status === ATTENDANCE_STATUS.ABSENT
  ).length

  return sendSuccess(
    res,
    {
      summary: {
        totalStudents: students.length,
        totalTeachers: teachers.length,
        totalClasses: store.classes.length,
        atRiskStudents: atRiskCount,
        overallAttendancePercent: overallAttendance,
        totalRecords: store.attendanceRecords.length,
      },
      distribution: { present, late, absent },
      weeklyAttendanceData: buildWeeklySummaryFromRecords(store.attendanceRecords),
      departments: computeDepartmentStats(),
      recentAlerts: store.alerts.slice(0, 10),
      awsStatus: getAwsIntegrationStatus(),
    },
    'Admin dashboard retrieved'
  )
})

export const getDepartments = asyncHandler(async (req, res) => {
  return sendSuccess(
    res,
    computeDepartmentStats(),
    'Departments retrieved successfully'
  )
})

export const getReports = asyncHandler(async (req, res) => {
  const totalRecords = store.attendanceRecords.length
  const present = store.attendanceRecords.filter(
    (r) => r.status === ATTENDANCE_STATUS.PRESENT
  ).length
  const late = store.attendanceRecords.filter(
    (r) => r.status === ATTENDANCE_STATUS.LATE
  ).length
  const absent = store.attendanceRecords.filter(
    (r) => r.status === ATTENDANCE_STATUS.ABSENT
  ).length

  return sendSuccess(
    res,
    {
      totals: { totalRecords, present, late, absent },
      monthlyTrendData: buildMonthlyTrendFromRecords(store.attendanceRecords),
      weeklyAttendanceData: buildWeeklySummaryFromRecords(store.attendanceRecords),
      departmentSummary: computeDepartmentStats(),
    },
    'Attendance analytics reports retrieved'
  )
})

export const getAlerts = asyncHandler(async (req, res) => {
  const { resolved } = req.query
  let alerts = store.alerts
  if (resolved !== undefined) {
    const flag = resolved === 'true'
    alerts = alerts.filter((a) => a.resolved === flag)
  }
  return sendSuccess(res, alerts, 'Alerts retrieved')
})

export const createAlert = asyncHandler(async (req, res) => {
  const { type = 'info', message, studentId = null, department = 'Administration' } =
    req.body
  const alert = {
    id: generateId('alt'),
    type,
    message,
    studentId,
    department,
    resolved: false,
    createdAt: new Date().toISOString(),
  }
  store.alerts.unshift(alert)
  return sendCreated(res, alert, 'Alert created')
})

export const resolveAlert = asyncHandler(async (req, res) => {
  const alert = store.alerts.find((a) => a.id === req.params.id)
  if (!alert) {
    throw new NotFoundError('Alert not found')
  }
  alert.resolved = true
  alert.resolvedAt = new Date().toISOString()
  alert.resolvedBy = req.user.id

  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'ALERT_RESOLVED',
    resource: `alert:${alert.id}`,
    details: alert.message,
  })

  return sendSuccess(res, alert, 'Alert marked as resolved')
})

export const getSettings = asyncHandler(async (req, res) => {
  return sendSuccess(
    res,
    {
      settings: store.settings,
      awsStatus: getAwsIntegrationStatus(),
    },
    'System settings retrieved'
  )
})

export const updateSettings = asyncHandler(async (req, res) => {
  const sections = ['awsRekognition', 'attendanceRules', 'notifications', 'security']
  for (const section of sections) {
    if (req.body[section] && typeof req.body[section] === 'object') {
      store.settings[section] = {
        ...store.settings[section],
        ...req.body[section],
      }
    }
  }

  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'SETTINGS_UPDATED',
    resource: 'settings',
    details: `Updated sections: ${sections.filter((s) => req.body[s]).join(', ') || 'none'}`,
  })

  return sendSuccess(res, store.settings, 'System settings updated successfully')
})

export const getAuditLogs = asyncHandler(async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number.parseInt(req.query.limit, 10) || 50))
  return sendSuccess(res, store.auditLogs.slice(0, limit), 'Audit logs retrieved')
})

export const switchAppMode = asyncHandler(async (req, res) => {
  if (!env.allowModeSwitch) {
    throw new ForbiddenError(
      'Runtime mode switching is disabled by server configuration (ALLOW_MODE_SWITCH=false).',
      'MODE_SWITCH_DISABLED'
    )
  }

  const { mode, confirmPassword } = req.body || {}
  const targetMode = String(mode || '').toLowerCase().trim()
  if (![APP_MODES.DEMO, APP_MODES.LIVE].includes(targetMode)) {
    throw new BadRequestError("Mode must be either 'demo' or 'live'", null, 'INVALID_MODE')
  }

  if (!confirmPassword || typeof confirmPassword !== 'string') {
    throw new BadRequestError(
      'Admin password confirmation is required to switch application mode.',
      null,
      'PASSWORD_CONFIRMATION_REQUIRED'
    )
  }

  // Verify against the admin user in the current active store
  const adminUser = store.users.find(
    (u) => u.id === req.user.id && u.role === ROLES.ADMIN
  )
  if (!adminUser) {
    throw new UnauthorizedError('Admin account not found')
  }

  const valid = await bcrypt.compare(confirmPassword, adminUser.passwordHash)
  if (!valid) {
    throw new UnauthorizedError(
      'Invalid administrator password. Mode was not changed.',
      'INVALID_CREDENTIALS'
    )
  }

  const previousMode = getAppMode()
  const activeMode = setAppMode(targetMode)

  appendAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'APP_MODE_SWITCHED',
    resource: 'system:mode',
    details: `Switched mode from ${previousMode} to ${activeMode}`,
  })

  return sendSuccess(
    res,
    {
      previousMode,
      mode: activeMode,
      isDemo: activeMode === APP_MODES.DEMO,
      isLive: activeMode === APP_MODES.LIVE,
      awsEnabled: env.aws.enabled && activeMode === APP_MODES.LIVE,
      allowRuntimeSwitch: env.allowModeSwitch,
    },
    `Application switched to ${activeMode.toUpperCase()} mode`
  )
})
