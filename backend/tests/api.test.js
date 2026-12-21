import { describe, it, before, after, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import zlib from 'node:zlib'

process.env.NODE_ENV = 'test'

function createCrc32(buf) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i]
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(createCrc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

/**
 * Generates a valid binary PNG data URL with arbitrary dimensions and > 1KB payload.
 */
function createTestPngDataUrl(width = 320, height = 240, seedByte = 42) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // RGB color type
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const rowStride = 1 + width * 3
  const raw = Buffer.alloc(rowStride * height)
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowStride
    raw[rowStart] = 0 // filter type 0
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3
      raw[px] = (x + seedByte) % 256
      raw[px + 1] = (y + seedByte * 2) % 256
      raw[px + 2] = (x + y + seedByte) % 256
    }
  }

  const idat = zlib.deflateSync(raw)
  const png = Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
  return `data:image/png;base64,${png.toString('base64')}`
}

const { createApp } = await import('../src/app.js')
const { resetStore } = await import('../src/models/store.js')
const { setFaceRecognitionVerifier } = await import('../src/services/awsService.js')
const { awsConfig, getS3Client, getRekognitionClient } = await import('../src/config/aws.js')
const { S3Client, PutObjectCommand, DeleteObjectCommand } = await import('@aws-sdk/client-s3')
const { RekognitionClient, IndexFacesCommand, DeleteFacesCommand, SearchFacesByImageCommand } = await import('@aws-sdk/client-rekognition')

let server
let baseUrl

async function request(path, { method = 'GET', token, body, headers = {} } = {}) {
  const reqHeaders = { ...headers }
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`
  }
  if (body !== undefined && typeof body !== 'string') {
    reqHeaders['Content-Type'] = 'application/json'
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })

  const contentType = res.headers.get('content-type') || ''
  const data = contentType.includes('application/json')
    ? await res.json()
    : await res.text()

  return { status: res.status, headers: res.headers, data }
}

async function loginAs(email, password = 'demo123') {
  const res = await request('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  })
  assert.equal(res.status, 200)
  return res.data.data
}

describe('Smart Attendance System Backend API', () => {
  before(async () => {
    const app = createApp()
    server = http.createServer(app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address()
    baseUrl = `http://127.0.0.1:${addr.port}`
  })

  after(async () => {
    await new Promise((resolve) => server.close(resolve))
  })

  beforeEach(() => {
    setFaceRecognitionVerifier(null)
    resetStore()
  })

  describe('Health & Error Handling', () => {
    it('returns healthy status with AWS readiness info', async () => {
      const res = await request('/api/health')
      assert.equal(res.status, 200)
      assert.equal(res.data.success, true)
      assert.equal(res.data.data.status, 'ok')
      assert.equal(res.data.data.aws.mode, 'in-memory-simulation')
    })

    it('returns 404 for unknown routes', async () => {
      const res = await request('/api/does-not-exist')
      assert.equal(res.status, 404)
      assert.equal(res.data.success, false)
      assert.equal(res.data.error.code, 'ROUTE_NOT_FOUND')
    })

    it('returns 400 for malformed JSON body', async () => {
      const res = await request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"email": "broken-json',
      })
      assert.equal(res.status, 400)
      assert.equal(res.data.error.code, 'INVALID_JSON')
    })
  })

  describe('Authentication API', () => {
    it('logs in student, teacher, and admin demo accounts', async () => {
      const student = await loginAs('student@demo.com')
      assert.equal(student.user.role, 'student')
      assert.equal(student.user.passwordHash, undefined)

      const teacher = await loginAs('teacher@demo.com')
      assert.equal(teacher.user.role, 'teacher')

      const admin = await loginAs('admin@demo.com')
      assert.equal(admin.user.role, 'admin')
    })

    it('rejects invalid credentials with 401', async () => {
      const res = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'student@demo.com', password: 'wrongpassword' },
      })
      assert.equal(res.status, 401)
      assert.equal(res.data.error.code, 'INVALID_CREDENTIALS')
    })

    it('registers a new user and prevents duplicate email', async () => {
      const reg = await request('/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Neha Verma',
          email: 'neha@uni.edu',
          password: 'password123',
          role: 'student',
          rollNo: 'CS2024999',
        },
      })
      assert.equal(reg.status, 201)
      assert.ok(reg.data.data.token)
      assert.equal(reg.data.data.user.rollNo, 'CS2024999')

      const dup = await request('/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Neha Dup',
          email: 'neha@uni.edu',
          password: 'password123',
        },
      })
      assert.equal(dup.status, 409)
    })

    it('registers a student with fullName, studentId, collegeEmail, department, year, and profilePhoto', async () => {
      const samplePng = createTestPngDataUrl(320, 240, 15)

      const res = await request('/api/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Ananya Sharma',
          studentId: 'CS2024055',
          collegeEmail: 'ananya.sharma@uni.edu',
          department: 'Computer Science',
          year: '2nd Year',
          profilePhoto: samplePng,
          password: 'password123',
        },
      })
      assert.equal(res.status, 201)
      assert.equal(res.data.data.user.name, 'Ananya Sharma')
      assert.equal(res.data.data.user.rollNo, 'CS2024055')
      assert.equal(res.data.data.user.email, 'ananya.sharma@uni.edu')
      assert.equal(res.data.data.user.department, 'Computer Science')
      assert.equal(res.data.data.user.year, '2nd Year')
      assert.equal(res.data.data.user.profilePhoto, samplePng)
      assert.equal(res.data.data.user.faceRegistered, false)

      const invalidPhoto = await request('/api/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Bad Photo Student',
          studentId: 'CS2024056',
          collegeEmail: 'badphoto@uni.edu',
          department: 'Electronics',
          year: '1st Year',
          profilePhoto: 'not-an-image',
          password: 'password123',
        },
      })
      assert.equal(invalidPhoto.status, 400)
      assert.equal(invalidPhoto.data.error.code, 'VALIDATION_ERROR')
    })

    it('supports /me, change-password, and token revocation on logout', async () => {
      const { token } = await loginAs('student@demo.com')

      const me = await request('/api/auth/me', { token })
      assert.equal(me.status, 200)
      assert.equal(me.data.data.user.email, 'student@demo.com')

      const pwd = await request('/api/auth/change-password', {
        method: 'PATCH',
        token,
        body: { currentPassword: 'demo123', newPassword: 'newpass123' },
      })
      assert.equal(pwd.status, 200)

      await loginAs('student@demo.com', 'newpass123')

      const logout = await request('/api/auth/logout', { method: 'POST', token })
      assert.equal(logout.status, 200)

      const afterLogout = await request('/api/auth/me', { token })
      assert.equal(afterLogout.status, 401)
      assert.equal(afterLogout.data.error.code, 'TOKEN_REVOKED')
    })
  })

  describe('Students API & RBAC', () => {
    it('enforces role checks, validates face quality, stages for AWS S3/Rekognition, and prevents duplicates', async () => {
      const { token: studentToken } = await loginAs('student@demo.com')
      const { token: adminToken } = await loginAs('admin@demo.com')

      const forbiddenList = await request('/api/students', { token: studentToken })
      assert.equal(forbiddenList.status, 403)

      const dash = await request('/api/students/me/dashboard', { token: studentToken })
      assert.equal(dash.status, 200)
      assert.equal(dash.data.data.student.id, 'u1')
      assert.ok(Array.isArray(dash.data.data.subjectBreakdown))

      const initialStatus = await request('/api/students/me/face-status', {
        token: studentToken,
      })
      assert.equal(initialStatus.status, 200)
      assert.equal(initialStatus.data.data.registered, false)
      assert.equal(initialStatus.data.data.status, 'not_registered')

      // Reject low-resolution image (< 200x200)
      const lowResPng = createTestPngDataUrl(100, 100, 10)
      const rejectedLowRes = await request('/api/students/me/face-register', {
        method: 'POST',
        token: studentToken,
        body: {
          imageDataUrl: lowResPng,
          source: 'camera',
          qualityMetrics: { brightness: 120, sharpnessScore: 30 },
        },
      })
      assert.equal(rejectedLowRes.status, 400)
      assert.equal(rejectedLowRes.data.error.code, 'IMAGE_RESOLUTION_TOO_LOW')

      // Register valid 320x240 image associated with student u1 (CS2021001)
      const validPng = createTestPngDataUrl(320, 240, 77)
      const faceReg = await request('/api/students/me/face-register', {
        method: 'POST',
        token: studentToken,
        body: {
          imageDataUrl: validPng,
          source: 'camera',
          qualityMetrics: { brightness: 132, sharpnessScore: 45 },
        },
      })
      assert.equal(faceReg.status, 201)
      assert.equal(faceReg.data.data.student.faceRegistered, true)
      assert.equal(faceReg.data.data.faceRecord.studentId, 'u1')
      assert.equal(faceReg.data.data.faceRecord.rollNo, 'CS2021001')
      assert.equal(faceReg.data.data.faceRecord.storageProvider, 'staged-for-aws-s3')
      assert.equal(faceReg.data.data.faceRecord.indexingStatus, 'pending_aws_indexing')
      assert.equal(faceReg.data.data.faceRecord.quality.width, 320)
      assert.equal(faceReg.data.data.faceRecord.quality.height, 240)

      // Status reflects registration
      const afterStatus = await request('/api/students/me/face-status', {
        token: studentToken,
      })
      assert.equal(afterStatus.status, 200)
      assert.equal(afterStatus.data.data.registered, true)
      assert.equal(afterStatus.data.data.status, 'pending_aws_indexing')

      // Prevent duplicate registration for same student
      const dupStudent = await request('/api/students/me/face-register', {
        method: 'POST',
        token: studentToken,
        body: { imageDataUrl: createTestPngDataUrl(320, 240, 88), source: 'camera' },
      })
      assert.equal(dupStudent.status, 409)
      assert.equal(dupStudent.data.error.code, 'FACE_ALREADY_REGISTERED')

      // Prevent identical image from being registered to another unregistered student (s5)
      const dupImage = await request('/api/students/s5/face-register', {
        method: 'POST',
        token: adminToken,
        body: { imageDataUrl: validPng, source: 'upload' },
      })
      assert.equal(dupImage.status, 409)
      assert.equal(dupImage.data.error.code, 'DUPLICATE_FACE_IMAGE')

      // Admin reset clears registration
      const resetRes = await request('/api/students/u1/face-register', {
        method: 'DELETE',
        token: adminToken,
      })
      assert.equal(resetRes.status, 200)
      assert.equal(resetRes.data.data.reset, true)
    })

    it('allows admin to create, update, list, and delete a student', async () => {
      const { token: adminToken } = await loginAs('admin@demo.com')

      const created = await request('/api/students', {
        method: 'POST',
        token: adminToken,
        body: {
          name: 'Kiran Rao',
          email: 'kiran@uni.edu',
          rollNo: 'CS2024010',
          department: 'Computer Science',
          year: '2nd Year',
          section: 'B',
        },
      })
      assert.equal(created.status, 201)
      const studentId = created.data.data.id

      const updated = await request(`/api/students/${studentId}`, {
        method: 'PATCH',
        token: adminToken,
        body: { section: 'C', status: 'active' },
      })
      assert.equal(updated.status, 200)
      assert.equal(updated.data.data.section, 'C')

      const list = await request('/api/students?search=Kiran', { token: adminToken })
      assert.equal(list.status, 200)
      assert.equal(list.data.data.length, 1)

      const deleted = await request(`/api/students/${studentId}`, {
        method: 'DELETE',
        token: adminToken,
      })
      assert.equal(deleted.status, 200)
    })
  })

  describe('Teachers API', () => {
    it('supports teacher dashboard, classes, class roster, and admin CRUD', async () => {
      const { token: teacherToken } = await loginAs('teacher@demo.com')
      const { token: adminToken } = await loginAs('admin@demo.com')

      const dash = await request('/api/teachers/me/dashboard', { token: teacherToken })
      assert.equal(dash.status, 200)
      assert.equal(dash.data.data.summary.totalClasses, 3)

      const classes = await request('/api/teachers/me/classes', { token: teacherToken })
      assert.equal(classes.status, 200)
      assert.equal(classes.data.data.length, 3)

      const roster = await request('/api/teachers/classes/c1/students', {
        token: teacherToken,
      })
      assert.equal(roster.status, 200)
      assert.ok(roster.data.data.students.length > 0)

      const newClass = await request('/api/teachers/me/classes', {
        method: 'POST',
        token: teacherToken,
        body: {
          name: 'Cloud Computing',
          code: 'CS410',
          section: 'A',
          room: 'Lab 305',
          studentIds: ['u1', 's2'],
        },
      })
      assert.equal(newClass.status, 201)
      assert.equal(newClass.data.data.code, 'CS410')

      const newTeacher = await request('/api/teachers', {
        method: 'POST',
        token: adminToken,
        body: {
          name: 'Dr. Priya Nair',
          email: 'priya.nair@uni.edu',
          employeeId: 'EMP099',
          department: 'Computer Science',
        },
      })
      assert.equal(newTeacher.status, 201)
      assert.equal(newTeacher.data.data.employeeId, 'EMP099')
    })
  })

  describe('Admin API', () => {
    it('provides dashboard, departments, reports, alerts, settings, and audit logs', async () => {
      const { token: teacherToken } = await loginAs('teacher@demo.com')
      const { token: adminToken } = await loginAs('admin@demo.com')

      const denied = await request('/api/admin/dashboard', { token: teacherToken })
      assert.equal(denied.status, 403)

      const dash = await request('/api/admin/dashboard', { token: adminToken })
      assert.equal(dash.status, 200)
      assert.ok(dash.data.data.summary.totalStudents >= 8)

      const reports = await request('/api/admin/reports', { token: adminToken })
      assert.equal(reports.status, 200)
      assert.ok(Array.isArray(reports.data.data.monthlyTrendData))

      const settings = await request('/api/admin/settings', {
        method: 'PUT',
        token: adminToken,
        body: {
          attendanceRules: { minAttendancePercent: 80, allowManualOverride: true },
        },
      })
      assert.equal(settings.status, 200)
      assert.equal(settings.data.data.attendanceRules.minAttendancePercent, 80)

      const resolve = await request('/api/admin/alerts/alt-1/resolve', {
        method: 'PATCH',
        token: adminToken,
      })
      assert.equal(resolve.status, 200)
      assert.equal(resolve.data.data.resolved, true)

      const logs = await request('/api/admin/audit-logs', { token: adminToken })
      assert.equal(logs.status, 200)
      assert.ok(logs.data.data.length > 0)
    })
  })

  describe('Attendance API', () => {
    it('does not mock face matching when USE_AWS=false and blocks manual student marking', async () => {
      const { token: studentToken } = await loginAs('student@demo.com')

      const forbiddenManual = await request('/api/attendance', {
        method: 'POST',
        token: studentToken,
        body: {
          studentId: 'u1',
          classId: 'c1',
          date: '2024-05-25',
          method: 'Manual',
        },
      })
      assert.equal(forbiddenManual.status, 403)

      // Register face first so we reach the face matching step
      await request('/api/students/me/face-register', {
        method: 'POST',
        token: studentToken,
        body: { imageDataUrl: createTestPngDataUrl(320, 240, 99), source: 'camera' },
      })

      // Without USE_AWS=true, Face Recognition returns 503 instead of mocking a match
      const aiMark = await request('/api/attendance', {
        method: 'POST',
        token: studentToken,
        body: {
          studentId: 'u1',
          classId: 'c1',
          date: '2024-05-25',
          method: 'Face Recognition',
          imageBase64: 'c2Nhbm5lZC1mYWNl',
        },
      })
      assert.equal(aiMark.status, 503)
      assert.equal(aiMark.data.error.code, 'AWS_REKOGNITION_DISABLED')

      // Student listing only returns their own records (starts empty with no mock records)
      const list = await request('/api/attendance', { token: studentToken })
      assert.equal(list.status, 200)
      assert.equal(list.data.data.length, 0)
    })

    it('automatically marks attendance on verified face match, prevents same-day duplicates, and rejects unknown faces', async () => {
      const { token: studentToken } = await loginAs('student@demo.com')
      const validPng = createTestPngDataUrl(320, 240, 111)

      // Initially today's attendance history is empty (no mock records)
      const initialToday = await request('/api/attendance/today', { token: studentToken })
      assert.equal(initialToday.status, 200)
      assert.equal(initialToday.data.data.markedToday, false)
      assert.equal(initialToday.data.data.records.length, 0)

      // Register student face
      const reg = await request('/api/students/me/face-register', {
        method: 'POST',
        token: studentToken,
        body: { imageDataUrl: validPng, source: 'camera' },
      })
      assert.equal(reg.status, 201)

      // 1) Unknown face from Rekognition must never be marked present
      setFaceRecognitionVerifier(async () => ({
        matched: false,
        unknownFace: true,
        confidence: 0,
        reason: 'Unknown face — no match in collection',
        collectionId: 'attendance-collection',
        livenessVerified: false,
      }))

      const unknownAttempt = await request('/api/attendance/face-mark', {
        method: 'POST',
        token: studentToken,
        body: { classId: 'c1', imageDataUrl: validPng },
      })
      assert.equal(unknownAttempt.status, 403)
      assert.equal(unknownAttempt.data.error.code, 'UNKNOWN_FACE')

      const stillEmpty = await request('/api/attendance/today', { token: studentToken })
      assert.equal(stillEmpty.data.data.records.length, 0)

      // 2) Mismatched ExternalImageId must also never mark attendance
      setFaceRecognitionVerifier(async () => ({
        matched: true,
        unknownFace: false,
        confidence: 98.7,
        collectionId: 'attendance-collection',
        faceId: 'face-other',
        matchedExternalImageId: 'CS2021002',
        livenessVerified: true,
      }))

      const mismatchAttempt = await request('/api/attendance/face-mark', {
        method: 'POST',
        token: studentToken,
        body: { classId: 'c1', imageDataUrl: validPng },
      })
      assert.equal(mismatchAttempt.status, 403)
      assert.equal(mismatchAttempt.data.error.code, 'UNKNOWN_FACE')

      // 3) Verified face match automatically marks attendance with student ID, name, date, time, status
      setFaceRecognitionVerifier(async () => ({
        provider: 'aws-rekognition',
        matched: true,
        unknownFace: false,
        confidence: 99.1,
        collectionId: 'attendance-collection',
        faceId: 'face-cs2021001',
        matchedExternalImageId: 'CS2021001',
        livenessVerified: true,
      }))

      const marked = await request('/api/attendance/face-mark', {
        method: 'POST',
        token: studentToken,
        body: { classId: 'c1', imageDataUrl: validPng },
      })
      assert.equal(marked.status, 201)
      assert.equal(marked.data.data.studentId, 'u1')
      assert.equal(marked.data.data.rollNo, 'CS2021001')
      assert.equal(marked.data.data.studentName, 'Alex Johnson')
      assert.equal(marked.data.data.status, 'present')
      assert.ok(marked.data.data.date)
      assert.ok(marked.data.data.time)

      // Today's attendance history now reflects the saved record
      const afterToday = await request('/api/attendance/today', { token: studentToken })
      assert.equal(afterToday.status, 200)
      assert.equal(afterToday.data.data.markedToday, true)
      assert.equal(afterToday.data.data.records.length, 1)

      // 4) Duplicate attendance for the same student on the same day is blocked
      const duplicateAttempt = await request('/api/attendance/face-mark', {
        method: 'POST',
        token: studentToken,
        body: { classId: 'c1', imageDataUrl: validPng },
      })
      assert.equal(duplicateAttempt.status, 409)
      assert.equal(duplicateAttempt.data.error.code, 'DUPLICATE_DAILY_ATTENDANCE')
    })

    it('supports teacher bulk attendance, manual override, CSV export, and validation', async () => {
      const { token: teacherToken } = await loginAs('teacher@demo.com')
      const { token: adminToken } = await loginAs('admin@demo.com')

      const badValidation = await request('/api/attendance', {
        method: 'POST',
        token: teacherToken,
        body: { studentId: '', classId: 'c1', status: 'excused' },
      })
      assert.equal(badValidation.status, 400)
      assert.equal(badValidation.data.error.code, 'VALIDATION_ERROR')

      const bulk = await request('/api/attendance/bulk', {
        method: 'POST',
        token: teacherToken,
        body: {
          classId: 'c1',
          date: '2024-05-26',
          session: 'Morning (09:00)',
          records: [
            { studentId: 'u1', status: 'present', method: 'Manual' },
            { studentId: 's3', status: 'absent', method: 'Manual' },
          ],
        },
      })
      assert.equal(bulk.status, 200)
      assert.equal(bulk.data.data.processedCount, 2)

      const targetId = bulk.data.data.records[1].id
      const override = await request(`/api/attendance/${targetId}`, {
        method: 'PATCH',
        token: teacherToken,
        body: { status: 'late', time: '09:15 AM' },
      })
      assert.equal(override.status, 200)
      assert.equal(override.data.data.status, 'late')

      const csv = await request('/api/attendance/export?format=csv', {
        token: teacherToken,
      })
      assert.equal(csv.status, 200)
      assert.ok(csv.headers.get('content-type').includes('text/csv'))
      assert.ok(csv.data.includes('rollNo,studentName'))

      const deleted = await request(`/api/attendance/${targetId}`, {
        method: 'DELETE',
        token: adminToken,
      })
      assert.equal(deleted.status, 200)
    })
  })

  describe('AI Chatbot API & Role Restrictions', () => {
    it('requires authentication and validates empty chat messages', async () => {
      const unauth = await request('/api/chat', {
        method: 'POST',
        body: { message: 'What is my attendance?' },
      })
      assert.equal(unauth.status, 401)

      const { token } = await loginAs('student@demo.com')
      const empty = await request('/api/chat', {
        method: 'POST',
        token,
        body: { message: '   ' },
      })
      assert.equal(empty.status, 400)
      assert.equal(empty.data.error.code, 'VALIDATION_ERROR')
    })

    it('returns live student attendance data and blocks cross-student or admin queries', async () => {
      const { token } = await loginAs('student@demo.com')

      const own = await request('/api/chat', {
        method: 'POST',
        token,
        body: { message: 'What is my overall attendance?' },
      })
      assert.equal(own.status, 200)
      assert.equal(own.data.data.assistantMessage.restricted, false)
      assert.ok(own.data.data.assistantMessage.content.includes('CS2021001'))
      assert.ok(own.data.data.assistantMessage.content.includes('75%'))

      const blockedOtherStudent = await request('/api/chat', {
        method: 'POST',
        token,
        body: { message: 'Show me Priya Sharma attendance' },
      })
      assert.equal(blockedOtherStudent.status, 200)
      assert.equal(blockedOtherStudent.data.data.assistantMessage.restricted, true)

      const blockedAdmin = await request('/api/chat', {
        method: 'POST',
        token,
        body: { message: 'Show all audit logs' },
      })
      assert.equal(blockedAdmin.status, 200)
      assert.equal(blockedAdmin.data.data.assistantMessage.restricted, true)
    })

    it('returns teacher class summaries, blocks admin settings, and allows admin full reports', async () => {
      const { token: teacherToken } = await loginAs('teacher@demo.com')
      const { token: adminToken } = await loginAs('admin@demo.com')

      const teacherRes = await request('/api/chat', {
        method: 'POST',
        token: teacherToken,
        body: { message: 'Summarize my classes attendance' },
      })
      assert.equal(teacherRes.status, 200)
      assert.equal(teacherRes.data.data.assistantMessage.restricted, false)
      assert.ok(teacherRes.data.data.assistantMessage.content.includes('CS301'))

      const teacherBlocked = await request('/api/chat', {
        method: 'POST',
        token: teacherToken,
        body: { message: 'Show system settings and audit logs' },
      })
      assert.equal(teacherBlocked.status, 200)
      assert.equal(teacherBlocked.data.data.assistantMessage.restricted, true)

      const adminRes = await request('/api/chat', {
        method: 'POST',
        token: adminToken,
        body: { message: 'Give me the department report' },
      })
      assert.equal(adminRes.status, 200)
      assert.equal(adminRes.data.data.assistantMessage.restricted, false)
      assert.ok(adminRes.data.data.assistantMessage.content.includes('Computer Science'))

      const history = await request('/api/chat/history', { token: adminToken })
      assert.equal(history.status, 200)
      assert.equal(history.data.data.messages.length, 2)

      const cleared = await request('/api/chat/history', {
        method: 'DELETE',
        token: adminToken,
      })
      assert.equal(cleared.status, 200)
      assert.equal(cleared.data.data.messages.length, 0)
    })
  })

  describe('Demo Mode vs Live Mode Isolation & Security', () => {
    it('defaults to Live Mode, enforces Admin password confirmation to switch, and strictly isolates data & sessions', async () => {
      const modeRes = await request('/api/config/mode')
      assert.equal(modeRes.status, 200)
      assert.equal(modeRes.data.data.mode, 'live')
      assert.equal(modeRes.data.data.isLive, true)
      assert.equal(modeRes.headers.get('x-app-mode'), 'live')

      const { token: studentLiveToken } = await loginAs('student@demo.com')
      const { token: adminLiveToken } = await loginAs('admin@demo.com')

      // Live mode starts with zero mock attendance records
      const liveAttendance = await request('/api/attendance', { token: studentLiveToken })
      assert.equal(liveAttendance.status, 200)
      assert.equal(liveAttendance.data.data.length, 0)

      // Student cannot switch mode
      const studentSwitch = await request('/api/admin/mode', {
        method: 'PATCH',
        token: studentLiveToken,
        body: { mode: 'demo', confirmPassword: 'demo123' },
      })
      assert.equal(studentSwitch.status, 403)

      // Admin with wrong password cannot switch mode
      const badPwSwitch = await request('/api/admin/mode', {
        method: 'PATCH',
        token: adminLiveToken,
        body: { mode: 'demo', confirmPassword: 'wrong-password' },
      })
      assert.equal(badPwSwitch.status, 401)

      // Admin with valid password switches to Demo Mode
      const okSwitch = await request('/api/admin/mode', {
        method: 'PATCH',
        token: adminLiveToken,
        body: { mode: 'demo', confirmPassword: 'demo123' },
      })
      assert.equal(okSwitch.status, 200)
      assert.equal(okSwitch.data.data.mode, 'demo')

      // Live token cannot be used while server is in Demo Mode
      const crossModeAttempt = await request('/api/auth/me', { token: studentLiveToken })
      assert.equal(crossModeAttempt.status, 401)
      assert.equal(crossModeAttempt.data.error.code, 'TOKEN_MODE_MISMATCH')

      // Sign in fresh inside Demo Mode -> clearly labelled sample presentation records are present
      const { token: studentDemoToken } = await loginAs('student@demo.com')
      const { token: teacherDemoToken } = await loginAs('teacher@demo.com')
      const { token: adminDemoToken } = await loginAs('admin@demo.com')

      const demoAttendance = await request('/api/attendance', { token: studentDemoToken })
      assert.equal(demoAttendance.status, 200)
      assert.ok(demoAttendance.data.data.length > 0)
      assert.ok(demoAttendance.data.data.every((r) => r.isDemo === true))

      // Mutate attendance in Demo Mode and ensure it does not leak into Live Mode
      const demoBulk = await request('/api/attendance/bulk', {
        method: 'POST',
        token: teacherDemoToken,
        body: {
          classId: 'c1',
          date: '2026-12-12',
          session: 'Afternoon (02:00)',
          records: [{ studentId: 'u1', status: 'present', method: 'Manual' }],
        },
      })
      assert.equal(demoBulk.status, 200)

      // Switch back to Live Mode
      const backToLive = await request('/api/admin/mode', {
        method: 'PATCH',
        token: adminDemoToken,
        body: { mode: 'live', confirmPassword: 'demo123' },
      })
      assert.equal(backToLive.status, 200)
      assert.equal(backToLive.data.data.mode, 'live')

      // Live Mode still has zero demo records
      const { token: freshLiveStudentToken } = await loginAs('student@demo.com')
      const liveAfterDemo = await request('/api/attendance', {
        token: freshLiveStudentToken,
      })
      assert.equal(liveAfterDemo.status, 200)
      assert.equal(liveAfterDemo.data.data.length, 0)
    })

    it('supports isolated Demo Mode and Real-Time login choices from the front screen without mixing data', async () => {
      const demoLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'student@demo.com', password: 'demo123', mode: 'demo' },
      })
      assert.equal(demoLogin.status, 200)
      assert.equal(demoLogin.data.data.mode, 'demo')

      const liveLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'student@demo.com', password: 'demo123', mode: 'live' },
      })
      assert.equal(liveLogin.status, 200)
      assert.equal(liveLogin.data.data.mode, 'live')

      const demoAtt = await request('/api/attendance', { token: demoLogin.data.data.token })
      assert.equal(demoAtt.status, 200)
      assert.equal(demoAtt.headers.get('x-app-mode'), 'demo')
      assert.ok(demoAtt.data.data.length > 0)
      assert.ok(demoAtt.data.data.every((r) => r.isDemo === true))

      const liveAtt = await request('/api/attendance', { token: liveLogin.data.data.token })
      assert.equal(liveAtt.status, 200)
      assert.equal(liveAtt.headers.get('x-app-mode'), 'live')
      assert.equal(liveAtt.data.data.length, 0)
    })
  })

  describe('AWS Configuration & SDK Clients', () => {
    it('configures region, S3 bucket, Rekognition collection, and EC2 IAM role default chain without static keys', async () => {
      assert.equal(awsConfig.region, 'ap-south-1')
      assert.equal(awsConfig.s3.bucket, 'smart-attendance-students')
      assert.equal(awsConfig.rekognition.collectionId, 'smart-attendance-students')
      assert.equal(awsConfig.authMode, 'ec2-iam-role-default-chain')

      const s3 = getS3Client()
      const rekognition = getRekognitionClient()

      assert.ok(s3 instanceof S3Client)
      assert.ok(rekognition instanceof RekognitionClient)
      assert.equal(await s3.config.region(), 'ap-south-1')
      assert.equal(await rekognition.config.region(), 'ap-south-1')

      const health = await request('/api/health')
      assert.equal(health.status, 200)
      assert.equal(health.data.data.aws.region, 'ap-south-1')
      assert.equal(health.data.data.aws.authMode, 'ec2-iam-role-default-chain')
      assert.equal(health.data.data.aws.services.s3.bucket, 'smart-attendance-students')
      assert.equal(
        health.data.data.aws.services.rekognition.collectionId,
        'smart-attendance-students'
      )
    })

    it('validates photo type and size, uploads registration & face photos to private S3, indexes faces in Rekognition, prevents duplicates, and handles errors securely', async () => {
      const validPng = createTestPngDataUrl(320, 240, 55)
      const s3 = getS3Client()
      const rekognition = getRekognitionClient()
      const prevEnabled = awsConfig.enabled
      const s3Calls = []
      const rekCalls = []
      let faceCounter = 100

      awsConfig.enabled = true
      const s3SendMock = mock.method(s3, 'send', async (command) => {
        s3Calls.push(command)
        return { ETag: '"mock-etag"' }
      })
      const rekSendMock = mock.method(rekognition, 'send', async (command) => {
        rekCalls.push(command)
        if (command instanceof IndexFacesCommand) {
          faceCounter += 1
          return { FaceRecords: [{ Face: { FaceId: `rek-face-${faceCounter}` } }] }
        }
        return {}
      })

      try {
        // 1) Reject spoofed MIME header (PNG bytes declared as image/jpeg)
        const spoofed = validPng.replace('data:image/png;base64,', 'data:image/jpeg;base64,')
        const spoofRes = await request('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: 'Spoof Test',
            studentId: 'CS2026901',
            collegeEmail: 'spoof@uni.edu',
            profilePhoto: spoofed,
            password: 'password123',
          },
        })
        assert.equal(spoofRes.status, 400)
        assert.equal(spoofRes.data.error.code, 'IMAGE_MIME_MISMATCH')
        assert.equal(s3Calls.length, 0)
        assert.equal(rekCalls.length, 0)

        // 2) Reject undersized photo (< 1KB)
        const tinyPng = createTestPngDataUrl(10, 10, 1)
        const tinyRes = await request('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: 'Tiny Photo',
            studentId: 'CS2026902',
            collegeEmail: 'tiny@uni.edu',
            profilePhoto: tinyPng,
            password: 'password123',
          },
        })
        assert.equal(tinyRes.status, 400)
        assert.equal(tinyRes.data.error.code, 'IMAGE_QUALITY_FAILED')
        assert.equal(s3Calls.length, 0)
        assert.equal(rekCalls.length, 0)

        // 3) Student registration with profilePhoto uploads to private S3 AND indexes face in Rekognition
        const regRes = await request('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: 'Riya Kapoor',
            studentId: 'CS2026001',
            collegeEmail: 'riya.kapoor@uni.edu',
            department: 'Computer Science',
            year: '2nd Year',
            profilePhoto: validPng,
            password: 'password123',
          },
        })
        assert.equal(regRes.status, 201)
        assert.equal(regRes.data.data.user.rollNo, 'CS2026001')
        assert.equal(regRes.data.data.user.s3Bucket, 'smart-attendance-students')
        assert.ok(regRes.data.data.user.s3ImageKey.startsWith('faces/'))
        assert.equal(regRes.data.data.user.faceRegistered, true)
        assert.equal(regRes.data.data.user.rekognitionFaceId, 'rek-face-101')

        assert.equal(s3Calls.length, 1)
        assert.ok(s3Calls[0] instanceof PutObjectCommand)
        assert.equal(s3Calls[0].input.Bucket, 'smart-attendance-students')
        assert.equal(s3Calls[0].input.Key, regRes.data.data.user.s3ImageKey)
        assert.equal(s3Calls[0].input.ContentType, 'image/png')
        assert.equal(s3Calls[0].input.ServerSideEncryption, 'AES256')
        assert.ok(Buffer.isBuffer(s3Calls[0].input.Body))

        assert.equal(rekCalls.length, 1)
        assert.ok(rekCalls[0] instanceof IndexFacesCommand)
        assert.equal(rekCalls[0].input.CollectionId, 'smart-attendance-students')
        assert.equal(rekCalls[0].input.ExternalImageId, 'CS2026001')
        assert.equal(rekCalls[0].input.MaxFaces, 1)
        assert.equal(rekCalls[0].input.Image.S3Object.Bucket, 'smart-attendance-students')
        assert.equal(rekCalls[0].input.Image.S3Object.Name, regRes.data.data.user.s3ImageKey)

        // Face status reflects indexed Rekognition FaceId and USN
        const riyaStatus = await request('/api/students/me/face-status', {
          token: regRes.data.data.token,
        })
        assert.equal(riyaStatus.status, 200)
        assert.equal(riyaStatus.data.data.registered, true)
        assert.equal(riyaStatus.data.data.status, 'indexed')
        assert.equal(riyaStatus.data.data.rollNo, 'CS2026001')
        assert.equal(riyaStatus.data.data.faceRecord.rekognitionFaceId, 'rek-face-101')

        // Duplicate face registration for same student is blocked
        const dupSelfFace = await request('/api/students/me/face-register', {
          method: 'POST',
          token: regRes.data.data.token,
          body: { imageDataUrl: createTestPngDataUrl(320, 240, 77), source: 'camera' },
        })
        assert.equal(dupSelfFace.status, 409)
        assert.equal(dupSelfFace.data.error.code, 'FACE_ALREADY_REGISTERED')

        // 4) Student registered without photo can register face via /api/students/me/face-register
        const { token: studentToken } = await loginAs('student@demo.com')
        const facePng = createTestPngDataUrl(320, 240, 77)
        const faceReg = await request('/api/students/me/face-register', {
          method: 'POST',
          token: studentToken,
          body: { imageDataUrl: facePng, source: 'camera' },
        })
        assert.equal(faceReg.status, 201)
        assert.equal(faceReg.data.data.faceRecord.storageProvider, 'aws-s3')
        assert.equal(faceReg.data.data.faceRecord.s3Bucket, 'smart-attendance-students')
        assert.ok(faceReg.data.data.faceRecord.s3Key.startsWith('faces/'))
        assert.equal(faceReg.data.data.faceRecord.collectionId, 'smart-attendance-students')
        assert.equal(faceReg.data.data.faceRecord.externalImageId, 'CS2021001')
        assert.equal(faceReg.data.data.faceRecord.rekognitionFaceId, 'rek-face-102')
        assert.equal(faceReg.data.data.faceRecord.indexingStatus, 'indexed')
        assert.equal(faceReg.data.data.student.s3ImageKey, faceReg.data.data.faceRecord.s3Key)
        assert.equal(faceReg.data.data.student.rekognitionFaceId, 'rek-face-102')

        // 5) Duplicate image across another student is blocked
        const dupImageReg = await request('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: 'Duplicate Image Student',
            studentId: 'CS2026002',
            collegeEmail: 'dup.image@uni.edu',
            profilePhoto: validPng,
            password: 'password123',
          },
        })
        assert.equal(dupImageReg.status, 409)
        assert.equal(dupImageReg.data.error.code, 'DUPLICATE_FACE_IMAGE')

        // 6) Demo mode registration never touches S3 or Rekognition
        const s3CountBeforeDemo = s3Calls.length
        const rekCountBeforeDemo = rekCalls.length
        const demoReg = await request('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: 'Demo Student',
            studentId: 'CS2026999',
            collegeEmail: 'demo.s3@uni.edu',
            profilePhoto: validPng,
            password: 'password123',
            mode: 'demo',
          },
        })
        assert.equal(demoReg.status, 201)
        assert.equal(s3Calls.length, s3CountBeforeDemo)
        assert.equal(rekCalls.length, rekCountBeforeDemo)

        // 7) No face detected by Rekognition returns 400 and cleans up uploaded S3 object
        rekSendMock.mock.mockImplementationOnce(async () => ({
          FaceRecords: [],
          UnindexedFaces: [{ Reasons: ['LOW_BRIGHTNESS'] }],
        }))
        const noFaceRes = await request('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: 'Blurry Student',
            studentId: 'CS2026904',
            collegeEmail: 'blurry@uni.edu',
            profilePhoto: createTestPngDataUrl(320, 240, 89),
            password: 'password123',
          },
        })
        assert.equal(noFaceRes.status, 400)
        assert.equal(noFaceRes.data.error.code, 'NO_FACE_DETECTED')
        assert.ok(s3Calls[s3Calls.length - 1] instanceof DeleteObjectCommand)

        // 8) S3 error handling returns sanitized errors without leaking AWS internals or creating orphan user
        s3SendMock.mock.mockImplementationOnce(async () => {
          const err = new Error('AccessDenied: arn:aws:iam::123456789012:role/secret-role')
          err.name = 'AccessDenied'
          err.$metadata = { httpStatusCode: 403 }
          throw err
        })

        const failRes = await request('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: 'Fail Upload',
            studentId: 'CS2026903',
            collegeEmail: 'fail.upload@uni.edu',
            profilePhoto: createTestPngDataUrl(320, 240, 91),
            password: 'password123',
          },
        })
        assert.equal(failRes.status, 503)
        assert.equal(failRes.data.error.code, 'AWS_ACCESS_DENIED')
        assert.ok(!failRes.data.error.message.includes('123456789012'))
        assert.ok(!failRes.data.error.message.includes('AccessDenied'))

        s3SendMock.mock.mockImplementationOnce(async () => {
          const err = new Error('Socket timeout to internal endpoint')
          err.name = 'TimeoutError'
          throw err
        })
        const failNetRes = await request('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: 'Fail Net Upload',
            studentId: 'CS2026905',
            collegeEmail: 'fail.net@uni.edu',
            profilePhoto: createTestPngDataUrl(320, 240, 93),
            password: 'password123',
          },
        })
        assert.equal(failNetRes.status, 502)
        assert.equal(failNetRes.data.error.code, 'AWS_S3_UPLOAD_FAILED')
        assert.ok(!failNetRes.data.error.message.includes('Socket timeout'))

        // Verify failed registration did not persist orphan account
        const retryLogin = await request('/api/auth/login', {
          method: 'POST',
          body: { email: 'fail.upload@uni.edu', password: 'password123' },
        })
        assert.equal(retryLogin.status, 401)

        // 9) Admin reset deletes face from Rekognition and S3
        const { token: adminToken } = await loginAs('admin@demo.com')
        const resetRes = await request('/api/students/u1/face-register', {
          method: 'DELETE',
          token: adminToken,
        })
        assert.equal(resetRes.status, 200)
        assert.ok(rekCalls[rekCalls.length - 1] instanceof DeleteFacesCommand)
        assert.ok(s3Calls[s3Calls.length - 1] instanceof DeleteObjectCommand)
      } finally {
        awsConfig.enabled = prevEnabled
        s3SendMock.mock.restore()
        rekSendMock.mock.restore()
      }
    })

    it('performs SearchFacesByImage face matching with bounding box, teacher scan identification, per-session duplicate prevention, and /health check', async () => {
      const healthRoot = await request('/health')
      assert.equal(healthRoot.status, 200)
      assert.equal(healthRoot.data.status, 'ok')

      // Verify CORS allows configured localhost origin and blocks untrusted origin
      const allowedCors = await request('/health', {
        headers: { Origin: 'http://localhost:5173' },
      })
      assert.equal(allowedCors.headers.get('access-control-allow-origin'), 'http://localhost:5173')
      const blockedCors = await request('/health', {
        headers: { Origin: 'https://evil-site.example.com' },
      })
      assert.equal(blockedCors.headers.get('access-control-allow-origin'), null)

      const validPng = createTestPngDataUrl(320, 240, 61)
      const rekognition = getRekognitionClient()
      const prevEnabled = awsConfig.enabled
      const searchCalls = []

      awsConfig.enabled = true
      const rekSendMock = mock.method(rekognition, 'send', async (command) => {
        searchCalls.push(command)
        if (command instanceof SearchFacesByImageCommand) {
          return {
            SearchedFaceBoundingBox: { Left: 0.25, Top: 0.2, Width: 0.35, Height: 0.45 },
            FaceMatches: [
              {
                Similarity: 98.4,
                Face: {
                  FaceId: 'face-cs2021002-002',
                  ExternalImageId: 'CS2021002',
                },
              },
            ],
          }
        }
        return {}
      })

      try {
        const { token: teacherToken } = await loginAs('teacher@demo.com')

        // 1) Teacher live face scan identifies student by USN (ExternalImageId) & returns boundingBox
        const morningMark = await request('/api/attendance/face-mark', {
          method: 'POST',
          token: teacherToken,
          body: {
            classId: 'c1',
            session: 'Morning (09:00)',
            imageDataUrl: validPng,
          },
        })
        assert.equal(morningMark.status, 201)
        assert.equal(morningMark.data.data.rollNo, 'CS2021002')
        assert.equal(morningMark.data.data.studentName, 'Priya Sharma')
        assert.equal(morningMark.data.data.session, 'Morning (09:00)')
        assert.equal(morningMark.data.data.confidence, 98.4)
        assert.deepEqual(morningMark.data.data.awsMetadata.boundingBox, {
          Left: 0.25,
          Top: 0.2,
          Width: 0.35,
          Height: 0.45,
        })
        assert.equal(searchCalls.length, 1)
        assert.ok(searchCalls[0] instanceof SearchFacesByImageCommand)
        assert.equal(searchCalls[0].input.CollectionId, 'smart-attendance-students')

        // 2) Duplicate attendance in the same session is blocked with 409
        const dupMorning = await request('/api/attendance/face-mark', {
          method: 'POST',
          token: teacherToken,
          body: {
            classId: 'c1',
            session: 'Morning (09:00)',
            imageDataUrl: validPng,
          },
        })
        assert.equal(dupMorning.status, 409)
        assert.equal(dupMorning.data.error.code, 'DUPLICATE_DAILY_ATTENDANCE')

        // 3) Same student can mark a different session on the same day
        const afternoonMark = await request('/api/attendance/face-mark', {
          method: 'POST',
          token: teacherToken,
          body: {
            classId: 'c1',
            session: 'Afternoon (02:00)',
            imageDataUrl: validPng,
          },
        })
        assert.equal(afternoonMark.status, 201)
        assert.equal(afternoonMark.data.data.session, 'Afternoon (02:00)')
      } finally {
        awsConfig.enabled = prevEnabled
        rekSendMock.mock.restore()
      }
    })
  })
})
