// ─── Shared helpers ────────────────────────────────────────────────────────────
export const ROLES = { STUDENT: 'student', TEACHER: 'teacher', ADMIN: 'admin' }

export const DEPARTMENTS = [
  'Computer Science',
  'Electronics',
  'Mechanical Engg.',
  'Civil Engineering',
  'Business Admin',
]

export const ACADEMIC_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year']

const REGISTERED_STUDENTS_KEY = 'smart_attend_registered_students'

// ─── Demo credentials ──────────────────────────────────────────────────────────
export const DEMO_USERS = [
  { id: 'u1', role: ROLES.STUDENT,  name: 'Alex Johnson',     email: 'student@demo.com', password: 'demo123', avatar: 'AJ', rollNo: 'CS2021001', department: 'Computer Science', year: '3rd Year', section: 'A' },
  { id: 'u2', role: ROLES.TEACHER,  name: 'Dr. Sarah Mitchell', email: 'teacher@demo.com', password: 'demo123', avatar: 'SM', employeeId: 'EMP001', department: 'Computer Science', designation: 'Associate Professor' },
  { id: 'u3', role: ROLES.ADMIN,    name: 'Prof. James Carter', email: 'admin@demo.com',   password: 'demo123', avatar: 'JC', employeeId: 'ADM001', department: 'Administration' },
]

// ─── Attendance chart data ─────────────────────────────────────────────────────
export const weeklyAttendanceData = [
  { day: 'Mon', present: 42, absent: 8 },
  { day: 'Tue', present: 38, absent: 12 },
  { day: 'Wed', present: 45, absent: 5 },
  { day: 'Thu', present: 40, absent: 10 },
  { day: 'Fri', present: 36, absent: 14 },
]

export const monthlyTrendData = [
  { month: 'Jan', rate: 88 },
  { month: 'Feb', rate: 91 },
  { month: 'Mar', rate: 85 },
  { month: 'Apr', rate: 93 },
  { month: 'May', rate: 87 },
  { month: 'Jun', rate: 90 },
]

export const subjectAttendanceData = [
  { subject: 'Data Structures', present: 22, total: 24, percent: 92 },
  { subject: 'Operating Systems', present: 18, total: 24, percent: 75 },
  { subject: 'DBMS', present: 21, total: 24, percent: 88 },
  { subject: 'Computer Networks', present: 20, total: 24, percent: 83 },
  { subject: 'Machine Learning', present: 23, total: 24, percent: 96 },
]

// ─── Attendance history (live records fetched from backend API; no mock records)
export const attendanceHistory = []

// ─── Teacher class data ────────────────────────────────────────────────────────
export const teacherClasses = [
  { id: 'c1', name: 'Data Structures',   code: 'CS301', section: 'A', students: 50, time: '09:00 AM', room: 'Lab 101' },
  { id: 'c2', name: 'Algorithms',        code: 'CS302', section: 'B', students: 45, time: '11:00 AM', room: 'Room 203' },
  { id: 'c3', name: 'Machine Learning',  code: 'CS501', section: 'A', students: 38, time: '02:00 PM', room: 'Lab 202' },
]

export const classAttendanceRecords = [
  { id: 1, rollNo: 'CS2021001', name: 'Alex Johnson',    status: 'present', time: '09:02 AM', confidence: '98.4%' },
  { id: 2, rollNo: 'CS2021002', name: 'Priya Sharma',    status: 'present', time: '09:01 AM', confidence: '97.1%' },
  { id: 3, rollNo: 'CS2021003', name: 'Marcus Lee',      status: 'absent',  time: '—',        confidence: '—' },
  { id: 4, rollNo: 'CS2021004', name: 'Emma Wilson',     status: 'present', time: '09:04 AM', confidence: '99.2%' },
  { id: 5, rollNo: 'CS2021005', name: 'Raj Patel',       status: 'late',    time: '09:18 AM', confidence: '96.8%' },
  { id: 6, rollNo: 'CS2021006', name: 'Sofia Chen',      status: 'present', time: '08:59 AM', confidence: '98.9%' },
  { id: 7, rollNo: 'CS2021007', name: 'Daniel Brown',    status: 'absent',  time: '—',        confidence: '—' },
  { id: 8, rollNo: 'CS2021008', name: 'Aisha Rahman',    status: 'present', time: '09:03 AM', confidence: '97.5%' },
]

// ─── Admin data ────────────────────────────────────────────────────────────────
export const adminDepartments = [
  { id: 'd1', name: 'Computer Science',    students: 320, teachers: 18, avgAttendance: 88 },
  { id: 'd2', name: 'Electronics',         students: 280, teachers: 15, avgAttendance: 85 },
  { id: 'd3', name: 'Mechanical Engg.',    students: 260, teachers: 14, avgAttendance: 82 },
  { id: 'd4', name: 'Civil Engineering',   students: 240, teachers: 13, avgAttendance: 86 },
  { id: 'd5', name: 'Business Admin',      students: 300, teachers: 16, avgAttendance: 90 },
]

export const recentAlerts = [
  { id: 1, type: 'warning', message: 'Marcus Lee attendance below 75% in CS301',   time: '10 mins ago' },
  { id: 2, type: 'info',    message: 'New face registration request from EE dept',  time: '32 mins ago' },
  { id: 3, type: 'success', message: 'Attendance report for May exported',           time: '1 hour ago'  },
  { id: 4, type: 'warning', message: 'Daniel Brown absent for 3 consecutive days',  time: '2 hours ago' },
]

export const allStudents = [
  { id: 'u1',  rollNo: 'CS2021001', name: 'Alex Johnson',   email: 'student@demo.com',        department: 'Computer Science', year: '3rd', attendance: 92, status: 'active',  profilePhoto: null },
  { id: 'u2',  rollNo: 'CS2021002', name: 'Priya Sharma',   email: 'priya.sharma@uni.edu',    department: 'Computer Science', year: '3rd', attendance: 88, status: 'active',  profilePhoto: null },
  { id: 'u3',  rollNo: 'CS2021003', name: 'Marcus Lee',     email: 'marcus.lee@uni.edu',      department: 'Computer Science', year: '3rd', attendance: 71, status: 'at-risk', profilePhoto: null },
  { id: 'u4',  rollNo: 'CS2021004', name: 'Emma Wilson',    email: 'emma.wilson@uni.edu',     department: 'Computer Science', year: '2nd', attendance: 95, status: 'active',  profilePhoto: null },
  { id: 'u5',  rollNo: 'EE2022001', name: 'Raj Patel',      email: 'raj.patel@uni.edu',       department: 'Electronics',      year: '2nd', attendance: 79, status: 'active',  profilePhoto: null },
  { id: 'u6',  rollNo: 'EE2022002', name: 'Sofia Chen',     email: 'sofia.chen@uni.edu',      department: 'Electronics',      year: '2nd', attendance: 97, status: 'active',  profilePhoto: null },
  { id: 'u7',  rollNo: 'CS2021007', name: 'Daniel Brown',   email: 'daniel.brown@uni.edu',    department: 'Computer Science', year: '3rd', attendance: 68, status: 'at-risk', profilePhoto: null },
  { id: 'u8',  rollNo: 'CS2021008', name: 'Aisha Rahman',   email: 'aisha.rahman@uni.edu',    department: 'Computer Science', year: '3rd', attendance: 91, status: 'active',  profilePhoto: null },
]

function loadPersistedStudents() {
  try {
    const raw = localStorage.getItem(REGISTERED_STUDENTS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function persistStudent(student) {
  try {
    const existing = loadPersistedStudents()
    const idx = existing.findIndex(
      (s) =>
        s.id === student.id ||
        (s.rollNo && student.rollNo && s.rollNo.toLowerCase() === student.rollNo.toLowerCase())
    )
    if (idx >= 0) {
      existing[idx] = student
    } else {
      existing.unshift(student)
    }
    localStorage.setItem(REGISTERED_STUDENTS_KEY, JSON.stringify(existing))
  } catch {
    // Ignore storage errors
  }
}

function normalizeStudentForSampleData(student) {
  const name = student.name || student.fullName || 'Student'
  const rollNo = student.rollNo || student.studentId
  const email = student.email || student.collegeEmail
  const initials =
    student.avatar ||
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('')

  return {
    id: student.id || `s-${Date.now().toString(36)}`,
    role: ROLES.STUDENT,
    name,
    email,
    avatar: initials || 'ST',
    rollNo,
    department: student.department || 'Computer Science',
    year: student.year || '1st Year',
    section: student.section || 'A',
    attendance: student.attendance ?? 100,
    status: student.status || 'active',
    profilePhoto: student.profilePhoto || null,
    faceRegistered: Boolean(student.faceRegistered || student.profilePhoto),
  }
}

/**
 * Stores a newly registered student inside the existing `allStudents` and `DEMO_USERS`
 * sample data collections so dashboards, tables, and offline demo login stay in sync.
 */
export function addRegisteredStudentToSampleData(student, password) {
  const normalized = normalizeStudentForSampleData(student)

  const existingIdx = allStudents.findIndex(
    (s) =>
      s.id === normalized.id ||
      (s.rollNo && normalized.rollNo && s.rollNo.toLowerCase() === normalized.rollNo.toLowerCase())
  )
  if (existingIdx >= 0) {
    allStudents[existingIdx] = { ...allStudents[existingIdx], ...normalized }
  } else {
    allStudents.unshift(normalized)
  }

  if (normalized.email && password) {
    const demoIdx = DEMO_USERS.findIndex(
      (u) => u.email.toLowerCase() === normalized.email.toLowerCase()
    )
    const demoEntry = { ...normalized, password }
    if (demoIdx >= 0) {
      DEMO_USERS[demoIdx] = demoEntry
    } else {
      DEMO_USERS.push(demoEntry)
    }
  }

  persistStudent(normalized)
  return normalized
}

export function mergeBackendStudentsIntoSampleData(backendStudents = []) {
  const merged = [...allStudents]
  for (const raw of backendStudents) {
    const normalized = normalizeStudentForSampleData(raw)
    const idx = merged.findIndex(
      (s) =>
        s.id === normalized.id ||
        (s.rollNo && normalized.rollNo && s.rollNo.toLowerCase() === normalized.rollNo.toLowerCase())
    )
    if (idx >= 0) {
      merged[idx] = { ...merged[idx], ...normalized }
    } else {
      merged.unshift(normalized)
    }
  }
  return merged
}

// Hydrate any previously registered students from localStorage into in-memory sampleData on load
for (const saved of loadPersistedStudents()) {
  const idx = allStudents.findIndex(
    (s) =>
      s.id === saved.id ||
      (s.rollNo && saved.rollNo && s.rollNo.toLowerCase() === saved.rollNo.toLowerCase())
  )
  if (idx >= 0) {
    allStudents[idx] = { ...allStudents[idx], ...saved }
  } else {
    allStudents.unshift(saved)
  }
}
