import { store, ROLES, ATTENDANCE_STATUS } from '../models/store.js'
import {
  calculateStudentAttendanceStats,
  getStudentSubjectBreakdown,
} from './attendanceService.js'

/**
 * Checks if a user prompt explicitly attempts to access data outside their role scope.
 * Returns `{ blocked: true, reason }` if restricted, else `{ blocked: false }`.
 */
export function checkRoleAccessForPrompt(user, prompt) {
  const text = String(prompt || '').toLowerCase()

  if (user.role === ROLES.STUDENT) {
    // Block asking about other named students or roll numbers not belonging to this student
    const otherStudents = store.users.filter(
      (u) => u.role === ROLES.STUDENT && u.id !== user.id
    )
    for (const other of otherStudents) {
      const otherName = other.name.toLowerCase()
      const otherRoll = (other.rollNo || '').toLowerCase()
      if (
        (otherName && text.includes(otherName)) ||
        (otherRoll && text.includes(otherRoll))
      ) {
        return {
          blocked: true,
          reason:
            'Access restricted: as a Student, you can only view your own attendance records and enrolled classes, not other students’ data.',
        }
      }
    }

    const studentForbiddenPatterns = [
      /\ball students\b/,
      /\bother students\b/,
      /\bclass roster\b/,
      /\baudit log(s)?\b/,
      /\bsystem settings\b/,
      /\badmin report(s)?\b/,
      /\binstitution(-|\s)?wide\b/,
      /\ball teachers\b/,
      /\bteacher list\b/,
      /\bdepartment(-|\s)?wide\b/,
    ]
    if (studentForbiddenPatterns.some((re) => re.test(text))) {
      return {
        blocked: true,
        reason:
          'Access restricted: Student accounts can only query their own attendance, enrolled subjects, and general SmartAttend help.',
      }
    }
  }

  if (user.role === ROLES.TEACHER) {
    const teacherForbiddenPatterns = [
      /\baudit log(s)?\b/,
      /\bsystem settings\b/,
      /\badmin settings\b/,
      /\bsecurity settings\b/,
      /\baws rekognition settings\b/,
      /\ball departments\b/,
      /\binstitution(-|\s)?wide\b/,
    ]
    if (teacherForbiddenPatterns.some((re) => re.test(text))) {
      return {
        blocked: true,
        reason:
          'Access restricted: Teacher accounts cannot access Admin system settings, security audit logs, or institution-wide administration data.',
      }
    }
  }

  return { blocked: false }
}

/**
 * Builds a strictly role-scoped live snapshot from the backend in-memory/database store.
 * Sensitive fields (passwordHash, secrets, tokens) are never included.
 */
export function buildRoleScopedContext(user) {
  const minRequired = store.settings.attendanceRules.minAttendancePercent

  if (user.role === ROLES.STUDENT) {
    const stats = calculateStudentAttendanceStats(user.id)
    const subjectBreakdown = getStudentSubjectBreakdown(user.id)
    const enrolledClasses = store.classes
      .filter((c) => c.studentIds.includes(user.id))
      .map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        section: c.section,
        time: c.time,
        room: c.room,
      }))
    const records = store.attendanceRecords
      .filter((r) => r.studentId === user.id)
      .slice(0, 30)
      .map((r) => ({
        date: r.date,
        time: r.time,
        subject: r.subject,
        courseCode: r.courseCode,
        status: r.status,
        method: r.method,
        confidence: r.confidence,
      }))

    return {
      viewer: {
        role: ROLES.STUDENT,
        name: user.name,
        rollNo: user.rollNo,
        department: user.department,
        year: user.year,
        section: user.section,
        faceRegistered: Boolean(user.faceRegistered),
      },
      rules: {
        minAttendancePercent: minRequired,
      },
      myAttendanceStats: stats,
      mySubjectBreakdown: subjectBreakdown,
      myEnrolledClasses: enrolledClasses,
      myRecentRecords: records,
    }
  }

  if (user.role === ROLES.TEACHER) {
    const myClasses = store.classes.filter((c) => c.teacherId === user.id)
    const classIds = new Set(myClasses.map((c) => c.id))
    const myRecords = store.attendanceRecords.filter((r) => classIds.has(r.classId))

    const enrolledStudentIds = new Set(myClasses.flatMap((c) => c.studentIds))
    const myStudents = store.users
      .filter((u) => u.role === ROLES.STUDENT && enrolledStudentIds.has(u.id))
      .map((s) => ({
        id: s.id,
        name: s.name,
        rollNo: s.rollNo,
        department: s.department,
        year: s.year,
        stats: calculateStudentAttendanceStats(s.id),
      }))

    const classSummaries = myClasses.map((c) => {
      const clsRecords = myRecords.filter((r) => r.classId === c.id)
      const present = clsRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length
      const late = clsRecords.filter((r) => r.status === ATTENDANCE_STATUS.LATE).length
      const absent = clsRecords.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length
      const rate =
        clsRecords.length > 0
          ? Math.round(((present + late) / clsRecords.length) * 100)
          : null

      return {
        id: c.id,
        name: c.name,
        code: c.code,
        section: c.section,
        time: c.time,
        room: c.room,
        enrolledCount: c.studentIds.length,
        recordedSessions: clsRecords.length,
        present,
        late,
        absent,
        attendanceRatePercent: rate,
      }
    })

    return {
      viewer: {
        role: ROLES.TEACHER,
        name: user.name,
        employeeId: user.employeeId,
        department: user.department,
        designation: user.designation,
      },
      rules: {
        minAttendancePercent: minRequired,
        allowManualOverride: store.settings.attendanceRules.allowManualOverride,
      },
      myClasses: classSummaries,
      myStudents,
      atRiskStudentsInMyClasses: myStudents.filter((s) => s.stats.atRisk),
      recentClassRecords: myRecords.slice(0, 40).map((r) => ({
        date: r.date,
        time: r.time,
        studentName: r.studentName,
        rollNo: r.rollNo,
        courseCode: r.courseCode,
        subject: r.subject,
        status: r.status,
        method: r.method,
        confidence: r.confidence,
      })),
    }
  }

  // Admin scope: full live institution overview (no credentials/secrets)
  const students = store.users.filter((u) => u.role === ROLES.STUDENT)
  const teachers = store.users.filter((u) => u.role === ROLES.TEACHER)
  const studentSummaries = students.map((s) => ({
    id: s.id,
    name: s.name,
    rollNo: s.rollNo,
    department: s.department,
    year: s.year,
    status: s.status,
    faceRegistered: Boolean(s.faceRegistered),
    stats: calculateStudentAttendanceStats(s.id),
  }))

  const departmentSummary = store.departments.map((d) => {
    const deptStudents = studentSummaries.filter((s) => s.department === d.name)
    const deptTeachers = teachers.filter((t) => t.department === d.name)
    const avgAttendance =
      deptStudents.length > 0
        ? Math.round(
            deptStudents.reduce((acc, s) => acc + s.stats.percentage, 0) /
              deptStudents.length
          )
        : null
    return {
      name: d.name,
      code: d.code,
      students: deptStudents.length,
      teachers: deptTeachers.length,
      avgAttendancePercent: avgAttendance,
    }
  })

  const totalPresent = store.attendanceRecords.filter(
    (r) => r.status === ATTENDANCE_STATUS.PRESENT
  ).length
  const totalLate = store.attendanceRecords.filter(
    (r) => r.status === ATTENDANCE_STATUS.LATE
  ).length
  const totalAbsent = store.attendanceRecords.filter(
    (r) => r.status === ATTENDANCE_STATUS.ABSENT
  ).length

  return {
    viewer: {
      role: ROLES.ADMIN,
      name: user.name,
      employeeId: user.employeeId,
      department: user.department,
    },
    institutionSummary: {
      totalStudents: students.length,
      totalTeachers: teachers.length,
      totalClasses: store.classes.length,
      totalAttendanceRecords: store.attendanceRecords.length,
      presentRecords: totalPresent,
      lateRecords: totalLate,
      absentRecords: totalAbsent,
      atRiskStudentsCount: studentSummaries.filter((s) => s.stats.atRisk).length,
      minAttendancePercent: minRequired,
    },
    departments: departmentSummary,
    students: studentSummaries,
    teachers: teachers.map((t) => ({
      name: t.name,
      employeeId: t.employeeId,
      department: t.department,
      designation: t.designation,
      status: t.status,
    })),
    classes: store.classes.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      section: c.section,
      department: c.department,
      enrolledCount: c.studentIds.length,
    })),
    activeAlerts: store.alerts.filter((a) => !a.resolved),
    recentAuditLogs: store.auditLogs.slice(0, 10),
  }
}
