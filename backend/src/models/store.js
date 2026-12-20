import crypto from 'crypto'
import { AsyncLocalStorage } from 'node:async_hooks'
import { env } from '../config/env.js'
import {
  loadPersistedDatabase,
  savePersistedDatabase,
} from './database.js'

export const APP_MODES = Object.freeze({
  DEMO: 'demo',
  LIVE: 'live',
})

export const ROLES = Object.freeze({
  STUDENT: 'student',
  TEACHER: 'teacher',
  ADMIN: 'admin',
})

export const ATTENDANCE_STATUS = Object.freeze({
  PRESENT: 'present',
  ABSENT: 'absent',
  LATE: 'late',
})

export const ATTENDANCE_METHOD = Object.freeze({
  FACE_RECOGNITION: 'Face Recognition',
  MANUAL: 'Manual',
})

// Pre-computed bcrypt hash for "demo123" (cost 10) so seed creation is fast and deterministic.
// Verified compatible with bcryptjs compare("demo123", DEMO_PASSWORD_HASH).
const DEMO_PASSWORD_HASH =
  '$2a$10$xVbOJPdxr9GC1ivTtUXVVOv4spsJbmHHuXmOfnTQrBVc.8kiYTsti'

function createDemoAttendanceRecords(now) {
  const today = now.slice(0, 10)
  return [
    {
      id: 'demo-att-1',
      isDemo: true,
      studentId: 'u1',
      rollNo: 'CS2021001',
      studentName: 'Alex Johnson',
      classId: 'c1',
      subject: 'Data Structures [DEMO]',
      courseCode: 'CS301',
      section: 'A',
      date: today,
      time: '09:02 AM',
      session: 'Morning (09:00)',
      status: ATTENDANCE_STATUS.PRESENT,
      method: ATTENDANCE_METHOD.FACE_RECOGNITION,
      confidence: null,
      markedBy: 'u2',
      awsMetadata: { provider: 'demo-presentation-data' },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-att-2',
      isDemo: true,
      studentId: 's2',
      rollNo: 'CS2021002',
      studentName: 'Priya Sharma',
      classId: 'c1',
      subject: 'Data Structures [DEMO]',
      courseCode: 'CS301',
      section: 'A',
      date: today,
      time: '09:01 AM',
      session: 'Morning (09:00)',
      status: ATTENDANCE_STATUS.PRESENT,
      method: ATTENDANCE_METHOD.FACE_RECOGNITION,
      confidence: null,
      markedBy: 'u2',
      awsMetadata: { provider: 'demo-presentation-data' },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-att-3',
      isDemo: true,
      studentId: 's3',
      rollNo: 'CS2021003',
      studentName: 'Marcus Lee',
      classId: 'c1',
      subject: 'Data Structures [DEMO]',
      courseCode: 'CS301',
      section: 'A',
      date: today,
      time: '—',
      session: 'Morning (09:00)',
      status: ATTENDANCE_STATUS.ABSENT,
      method: ATTENDANCE_METHOD.MANUAL,
      confidence: null,
      markedBy: 'u2',
      awsMetadata: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-att-4',
      isDemo: true,
      studentId: 's4',
      rollNo: 'CS2021004',
      studentName: 'Emma Wilson',
      classId: 'c1',
      subject: 'Data Structures [DEMO]',
      courseCode: 'CS301',
      section: 'A',
      date: today,
      time: '09:04 AM',
      session: 'Morning (09:00)',
      status: ATTENDANCE_STATUS.PRESENT,
      method: ATTENDANCE_METHOD.FACE_RECOGNITION,
      confidence: null,
      markedBy: 'u2',
      awsMetadata: { provider: 'demo-presentation-data' },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-att-5',
      isDemo: true,
      studentId: 'u1',
      rollNo: 'CS2021001',
      studentName: 'Alex Johnson',
      classId: 'c4',
      subject: 'Operating Systems [DEMO]',
      courseCode: 'CS304',
      section: 'A',
      date: '2026-12-11',
      time: '11:00 AM',
      session: 'Morning (09:00)',
      status: ATTENDANCE_STATUS.PRESENT,
      method: ATTENDANCE_METHOD.FACE_RECOGNITION,
      confidence: null,
      markedBy: 't3',
      awsMetadata: { provider: 'demo-presentation-data' },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-att-6',
      isDemo: true,
      studentId: 'u1',
      rollNo: 'CS2021001',
      studentName: 'Alex Johnson',
      classId: 'c3',
      subject: 'Machine Learning [DEMO]',
      courseCode: 'CS501',
      section: 'A',
      date: '2026-12-10',
      time: '02:05 PM',
      session: 'Afternoon (02:00)',
      status: ATTENDANCE_STATUS.LATE,
      method: ATTENDANCE_METHOD.MANUAL,
      confidence: null,
      markedBy: 'u2',
      awsMetadata: null,
      createdAt: now,
      updatedAt: now,
    },
  ]
}

function createInitialData({ mode = APP_MODES.LIVE } = {}) {
  const now = new Date().toISOString()
  const isDemo = mode === APP_MODES.DEMO

  const users = [
    // Primary demo users (aligned with frontend DEMO_USERS)
    {
      id: 'u1',
      role: ROLES.STUDENT,
      name: 'Alex Johnson',
      email: 'student@demo.com',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'AJ',
      rollNo: 'CS2021001',
      department: 'Computer Science',
      year: '3rd Year',
      section: 'A',
      status: 'active',
      faceRegistered: false,
      rekognitionFaceId: null,
      s3ImageKey: null,
      createdAt: now,
    },
    {
      id: 'u2',
      role: ROLES.TEACHER,
      name: 'Dr. Sarah Mitchell',
      email: 'teacher@demo.com',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'SM',
      employeeId: 'EMP001',
      department: 'Computer Science',
      designation: 'Associate Professor',
      status: 'active',
      createdAt: now,
    },
    {
      id: 'u3',
      role: ROLES.ADMIN,
      name: 'Prof. James Carter',
      email: 'admin@demo.com',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'JC',
      employeeId: 'ADM001',
      department: 'Administration',
      designation: 'System Administrator',
      status: 'active',
      createdAt: now,
    },

    // Additional Students
    {
      id: 's2',
      role: ROLES.STUDENT,
      name: 'Priya Sharma',
      email: 'priya.sharma@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'PS',
      rollNo: 'CS2021002',
      department: 'Computer Science',
      year: '3rd Year',
      section: 'A',
      status: 'active',
      faceRegistered: true,
      rekognitionFaceId: 'face-cs2021002-002',
      s3ImageKey: 'faces/s2/profile.jpg',
      createdAt: now,
    },
    {
      id: 's3',
      role: ROLES.STUDENT,
      name: 'Marcus Lee',
      email: 'marcus.lee@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'ML',
      rollNo: 'CS2021003',
      department: 'Computer Science',
      year: '3rd Year',
      section: 'A',
      status: 'at-risk',
      faceRegistered: true,
      rekognitionFaceId: 'face-cs2021003-003',
      s3ImageKey: 'faces/s3/profile.jpg',
      createdAt: now,
    },
    {
      id: 's4',
      role: ROLES.STUDENT,
      name: 'Emma Wilson',
      email: 'emma.wilson@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'EW',
      rollNo: 'CS2021004',
      department: 'Computer Science',
      year: '2nd Year',
      section: 'A',
      status: 'active',
      faceRegistered: true,
      rekognitionFaceId: 'face-cs2021004-004',
      s3ImageKey: 'faces/s4/profile.jpg',
      createdAt: now,
    },
    {
      id: 's5',
      role: ROLES.STUDENT,
      name: 'Raj Patel',
      email: 'raj.patel@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'RP',
      rollNo: 'EE2022001',
      department: 'Electronics',
      year: '2nd Year',
      section: 'B',
      status: 'active',
      faceRegistered: false,
      rekognitionFaceId: null,
      s3ImageKey: null,
      createdAt: now,
    },
    {
      id: 's6',
      role: ROLES.STUDENT,
      name: 'Sofia Chen',
      email: 'sofia.chen@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'SC',
      rollNo: 'EE2022002',
      department: 'Electronics',
      year: '2nd Year',
      section: 'B',
      status: 'active',
      faceRegistered: true,
      rekognitionFaceId: 'face-ee2022002-006',
      s3ImageKey: 'faces/s6/profile.jpg',
      createdAt: now,
    },
    {
      id: 's7',
      role: ROLES.STUDENT,
      name: 'Daniel Brown',
      email: 'daniel.brown@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'DB',
      rollNo: 'CS2021007',
      department: 'Computer Science',
      year: '3rd Year',
      section: 'A',
      status: 'at-risk',
      faceRegistered: true,
      rekognitionFaceId: 'face-cs2021007-007',
      s3ImageKey: 'faces/s7/profile.jpg',
      createdAt: now,
    },
    {
      id: 's8',
      role: ROLES.STUDENT,
      name: 'Aisha Rahman',
      email: 'aisha.rahman@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'AR',
      rollNo: 'CS2021008',
      department: 'Computer Science',
      year: '3rd Year',
      section: 'A',
      status: 'active',
      faceRegistered: true,
      rekognitionFaceId: 'face-cs2021008-008',
      s3ImageKey: 'faces/s8/profile.jpg',
      createdAt: now,
    },

    // Additional Teachers
    {
      id: 't2',
      role: ROLES.TEACHER,
      name: 'Prof. Alan Torres',
      email: 'alan.t@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'AT',
      employeeId: 'EMP002',
      department: 'Electronics',
      designation: 'Professor',
      status: 'active',
      createdAt: now,
    },
    {
      id: 't3',
      role: ROLES.TEACHER,
      name: 'Dr. Meena Kapoor',
      email: 'meena.k@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'MK',
      employeeId: 'EMP003',
      department: 'Computer Science',
      designation: 'Assistant Professor',
      status: 'active',
      createdAt: now,
    },
    {
      id: 't4',
      role: ROLES.TEACHER,
      name: 'Mr. Ravi Shankar',
      email: 'ravi.s@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'RS',
      employeeId: 'EMP004',
      department: 'Mechanical Engg.',
      designation: 'Lecturer',
      status: 'active',
      createdAt: now,
    },
    {
      id: 't5',
      role: ROLES.TEACHER,
      name: 'Dr. Linda Brooks',
      email: 'linda.b@uni.edu',
      passwordHash: DEMO_PASSWORD_HASH,
      avatar: 'LB',
      employeeId: 'EMP005',
      department: 'Business Admin',
      designation: 'Associate Professor',
      status: 'on-leave',
      createdAt: now,
    },
  ]

  const classes = [
    {
      id: 'c1',
      name: 'Data Structures',
      code: 'CS301',
      section: 'A',
      department: 'Computer Science',
      teacherId: 'u2',
      time: '09:00 AM',
      room: 'Lab 101',
      studentIds: ['u1', 's2', 's3', 's4', 's7', 's8'],
    },
    {
      id: 'c2',
      name: 'Algorithms',
      code: 'CS302',
      section: 'B',
      department: 'Computer Science',
      teacherId: 'u2',
      time: '11:00 AM',
      room: 'Room 203',
      studentIds: ['u1', 's2', 's5', 's6'],
    },
    {
      id: 'c3',
      name: 'Machine Learning',
      code: 'CS501',
      section: 'A',
      department: 'Computer Science',
      teacherId: 'u2',
      time: '02:00 PM',
      room: 'Lab 202',
      studentIds: ['u1', 's2', 's3', 's4', 's8'],
    },
    {
      id: 'c4',
      name: 'Operating Systems',
      code: 'CS304',
      section: 'A',
      department: 'Computer Science',
      teacherId: 't3',
      time: '11:00 AM',
      room: 'Room 105',
      studentIds: ['u1', 's2', 's3', 's7', 's8'],
    },
    {
      id: 'c5',
      name: 'Digital Signal Processing',
      code: 'EE301',
      section: 'B',
      department: 'Electronics',
      teacherId: 't2',
      time: '10:00 AM',
      room: 'EE Lab 2',
      studentIds: ['s5', 's6'],
    },
  ]

  // Live Mode starts with zero mock attendance records; Demo Mode uses clearly labelled presentation samples
  const attendanceRecords = isDemo ? createDemoAttendanceRecords(now) : []

  const departments = [
    { id: 'd1', name: 'Computer Science', code: 'CS' },
    { id: 'd2', name: 'Electronics', code: 'EE' },
    { id: 'd3', name: 'Mechanical Engg.', code: 'ME' },
    { id: 'd4', name: 'Civil Engineering', code: 'CE' },
    { id: 'd5', name: 'Business Admin', code: 'BA' },
  ]

  const alerts = isDemo
    ? [
        {
          id: 'alt-1',
          isDemo: true,
          type: 'warning',
          message: '[DEMO] Marcus Lee attendance below 75% in CS301',
          studentId: 's3',
          department: 'Computer Science',
          resolved: false,
          createdAt: now,
        },
        {
          id: 'alt-2',
          isDemo: true,
          type: 'info',
          message: '[DEMO] New face registration request from EE dept',
          studentId: 's5',
          department: 'Electronics',
          resolved: false,
          createdAt: now,
        },
        {
          id: 'alt-3',
          isDemo: true,
          type: 'success',
          message: '[DEMO] Presentation report ready for export',
          studentId: null,
          department: 'Administration',
          resolved: true,
          createdAt: now,
        },
      ]
    : [
        {
          id: 'alt-1',
          type: 'info',
          message: 'System initialized in Live Mode — monitoring real attendance thresholds',
          studentId: null,
          department: 'Administration',
          resolved: false,
          createdAt: now,
        },
      ]

  const settings = {
    awsRekognition: {
      region: env.aws.region,
      s3Bucket: env.aws.s3Bucket,
      collectionId: env.aws.rekognitionCollectionId,
      confidenceThreshold: env.aws.rekognitionConfidenceThreshold,
      livenessDetection: true,
    },
    attendanceRules: {
      minAttendancePercent: env.minAttendanceThreshold,
      lateGraceMinutes: env.lateGraceMinutes,
      allowManualOverride: true,
      notifyBelowThreshold: true,
      weekendExclusion: true,
    },
    notifications: {
      emailNotifications: true,
      smsAlerts: false,
      weeklyDigest: true,
      alertEmail: 'admin@university.edu',
    },
    security: {
      twoFactorAuth: false,
      sessionTimeoutMinutes: 30,
      auditLogging: true,
      maxLoginAttempts: 5,
    },
  }

  const auditLogs = [
    {
      id: 'log-1',
      actorId: 'u3',
      actorRole: ROLES.ADMIN,
      action: 'SYSTEM_INITIALIZED',
      resource: 'system',
      details: 'Smart Attendance System in-memory store initialized',
      timestamp: now,
    },
  ]

  const faceRecords = users
    .filter((u) => u.role === ROLES.STUDENT && u.faceRegistered)
    .map((u) => ({
      id: `face-${u.id}`,
      studentId: u.id,
      rollNo: u.rollNo,
      studentName: u.name,
      source: 'seeded',
      imageSha256: `seeded-${u.id}`,
      localFilePath: null,
      s3Bucket: env.aws.s3Bucket,
      s3Key: u.s3ImageKey || `faces/${u.id}/profile.jpg`,
      storageProvider: 'staged-for-aws-s3',
      serverSideEncryption: 'AES256',
      collectionId: env.aws.rekognitionCollectionId,
      externalImageId: u.rollNo,
      rekognitionFaceId: null,
      indexingStatus: 'pending_aws_indexing',
      rekognitionProvider: 'staged-for-aws-rekognition',
      quality: {
        format: 'jpeg',
        mimeType: 'image/jpeg',
        width: 640,
        height: 480,
        aspectRatio: 1.33,
        sizeBytes: 48200,
        brightness: 128,
        sharpnessScore: 42,
        validatedAt: now,
      },
      registeredBy: 'system',
      registeredAt: now,
    }))

  return {
    users,
    classes,
    attendanceRecords,
    faceRecords,
    departments,
    alerts,
    settings,
    auditLogs,
    revokedTokens: new Set(),
    chatHistory: new Map(),
  }
}

const modeContextStorage = new AsyncLocalStorage()
let currentAppMode = env.appMode
let modeVersion = 1
let liveStore = createInitialData({ mode: APP_MODES.LIVE })
let demoStore = createInitialData({ mode: APP_MODES.DEMO })

function hydrateLiveStore() {
  const persisted = loadPersistedDatabase()
  if (!persisted) return
  liveStore.attendanceRecords = persisted.attendanceRecords
  if (Array.isArray(persisted.users) && persisted.users.length > 0) {
    for (const persistedUser of persisted.users) {
      const existingUser = liveStore.users.find((u) => u.id === persistedUser.id)
      if (existingUser) {
        existingUser.faceRegistered = Boolean(persistedUser.faceRegistered)
        existingUser.s3ImageKey = persistedUser.s3ImageKey || existingUser.s3ImageKey || null
        existingUser.s3Bucket = persistedUser.s3Bucket || existingUser.s3Bucket || null
        existingUser.rekognitionFaceId =
          persistedUser.rekognitionFaceId || existingUser.rekognitionFaceId || null
      } else {
        liveStore.users.push(persistedUser)
      }
    }
  }
  if (persisted.faceRecords.length > 0) {
    const existingIds = new Set(liveStore.faceRecords.map((r) => r.studentId))
    for (const rec of persisted.faceRecords) {
      if (!existingIds.has(rec.studentId)) {
        liveStore.faceRecords.push(rec)
      }
      const user = liveStore.users.find((u) => u.id === rec.studentId)
      if (user) {
        user.faceRegistered = true
        user.s3ImageKey = rec.s3Key
        user.s3Bucket = rec.s3Bucket || user.s3Bucket || null
        user.rekognitionFaceId = rec.rekognitionFaceId
      }
    }
  }
}

hydrateLiveStore()

export function getAppMode() {
  const scoped = modeContextStorage.getStore()
  return scoped?.mode || currentAppMode
}

export function getGlobalAppMode() {
  return currentAppMode
}

export function getModeVersion() {
  return modeVersion
}

export function runWithAppMode(mode, fn) {
  const normalized = mode === APP_MODES.DEMO ? APP_MODES.DEMO : APP_MODES.LIVE
  return modeContextStorage.run({ mode: normalized }, fn)
}

export function isDemoMode() {
  return getAppMode() === APP_MODES.DEMO
}

export function isLiveMode() {
  return getAppMode() === APP_MODES.LIVE
}

export function setAppMode(nextMode) {
  const normalized = nextMode === APP_MODES.DEMO ? APP_MODES.DEMO : APP_MODES.LIVE
  currentAppMode = normalized
  modeVersion += 1
  return currentAppMode
}

export function getActiveStore() {
  return getAppMode() === APP_MODES.DEMO ? demoStore : liveStore
}

/**
 * Proxy delegating all store operations strictly to the active mode's store
 * (`demoStore` in Demo Mode, `liveStore` in Live Mode) so data never mixes.
 */
export const store = new Proxy(
  {},
  {
    get(_target, prop) {
      return Reflect.get(getActiveStore(), prop)
    },
    set(_target, prop, value) {
      return Reflect.set(getActiveStore(), prop, value)
    },
    ownKeys() {
      return Reflect.ownKeys(getActiveStore())
    },
    getOwnPropertyDescriptor(_target, prop) {
      return Object.getOwnPropertyDescriptor(getActiveStore(), prop)
    },
  }
)

export function persistDatabaseState() {
  // Never write demo presentation data into the live persistent database
  if (getAppMode() !== APP_MODES.LIVE) return
  savePersistedDatabase({
    attendanceRecords: liveStore.attendanceRecords,
    faceRecords: liveStore.faceRecords,
    users: liveStore.users,
  })
}

export function resetStore() {
  currentAppMode = env.appMode
  modeVersion = 1
  liveStore = createInitialData({ mode: APP_MODES.LIVE })
  demoStore = createInitialData({ mode: APP_MODES.DEMO })
}

export function generateId(prefix = 'id') {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

export function sanitizeUser(user) {
  if (!user) return null
  const { passwordHash, ...safe } = user
  return safe
}

export function appendAuditLog({ actorId, actorRole, action, resource, details }) {
  if (!store.settings.security.auditLogging) return null
  const entry = {
    id: generateId('log'),
    actorId: actorId || 'system',
    actorRole: actorRole || 'system',
    action,
    resource,
    details,
    timestamp: new Date().toISOString(),
  }
  store.auditLogs.unshift(entry)
  if (store.auditLogs.length > 500) {
    store.auditLogs.length = 500
  }
  return entry
}
