import { ROLES, ATTENDANCE_STATUS, ATTENDANCE_METHOD } from '../models/store.js'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0
const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i

function validateProfilePhotoField(photo, errors) {
  if (photo === undefined || photo === null || photo === '') return
  if (typeof photo !== 'string') {
    errors.push({ field: 'profilePhoto', message: 'Profile photo must be a valid image string' })
    return
  }
  const isValidDataUrl = IMAGE_DATA_URL_RE.test(photo)
  const isValidHttpUrl = /^https?:\/\/.+/i.test(photo)
  if (!isValidDataUrl && !isValidHttpUrl) {
    errors.push({
      field: 'profilePhoto',
      message: 'Profile photo must be a valid PNG, JPG, or WebP image',
    })
    return
  }
  // ~2.8MB base64 limit (~2MB binary image)
  if (photo.length > 3 * 1024 * 1024) {
    errors.push({
      field: 'profilePhoto',
      message: 'Profile photo must be smaller than 2MB',
    })
  }
}

export function validateLogin(body) {
  const errors = []
  if (!isNonEmptyString(body.email) || !EMAIL_RE.test(body.email.trim())) {
    errors.push({ field: 'email', message: 'A valid email address is required' })
  }
  if (!isNonEmptyString(body.password)) {
    errors.push({ field: 'password', message: 'Password is required' })
  }
  return errors
}

export function validateRegister(body) {
  const errors = []
  const resolvedName = body.fullName ?? body.name
  const resolvedEmail = body.collegeEmail ?? body.email
  const resolvedRollNo = body.studentId ?? body.rollNo
  const resolvedRole = body.role || ROLES.STUDENT

  if (!isNonEmptyString(resolvedName) || resolvedName.trim().length < 2) {
    errors.push({ field: 'fullName', message: 'Full name must be at least 2 characters' })
  }
  if (!isNonEmptyString(resolvedEmail) || !EMAIL_RE.test(resolvedEmail.trim())) {
    errors.push({ field: 'collegeEmail', message: 'A valid college email address is required' })
  }
  if (!isNonEmptyString(body.password) || body.password.length < 6) {
    errors.push({ field: 'password', message: 'Password must be at least 6 characters' })
  }
  if (body.role && !Object.values(ROLES).includes(body.role)) {
    errors.push({
      field: 'role',
      message: `Role must be one of: ${Object.values(ROLES).join(', ')}`,
    })
  }
  if (resolvedRole === ROLES.STUDENT && resolvedRollNo !== undefined && !isNonEmptyString(resolvedRollNo)) {
    errors.push({ field: 'studentId', message: 'Student ID cannot be empty' })
  }
  validateProfilePhotoField(body.profilePhoto, errors)
  return errors
}

export function validateChangePassword(body) {
  const errors = []
  if (!isNonEmptyString(body.currentPassword)) {
    errors.push({ field: 'currentPassword', message: 'Current password is required' })
  }
  if (!isNonEmptyString(body.newPassword) || body.newPassword.length < 6) {
    errors.push({
      field: 'newPassword',
      message: 'New password must be at least 6 characters',
    })
  }
  return errors
}

export function validateCreateStudent(body) {
  const errors = []
  const resolvedName = body.fullName ?? body.name
  const resolvedEmail = body.collegeEmail ?? body.email
  const resolvedRollNo = body.studentId ?? body.rollNo

  if (!isNonEmptyString(resolvedName) || resolvedName.trim().length < 2) {
    errors.push({ field: 'fullName', message: 'Full name is required' })
  }
  if (!isNonEmptyString(resolvedEmail) || !EMAIL_RE.test(resolvedEmail.trim())) {
    errors.push({ field: 'collegeEmail', message: 'A valid college email address is required' })
  }
  if (resolvedRollNo !== undefined && !isNonEmptyString(resolvedRollNo)) {
    errors.push({ field: 'studentId', message: 'Student ID cannot be empty' })
  }
  if (body.password && body.password.length < 6) {
    errors.push({ field: 'password', message: 'Password must be at least 6 characters' })
  }
  if (body.status && !['active', 'at-risk', 'inactive'].includes(body.status)) {
    errors.push({
      field: 'status',
      message: 'Status must be active, at-risk, or inactive',
    })
  }
  validateProfilePhotoField(body.profilePhoto, errors)
  return errors
}

export function validateUpdateStudent(body) {
  const errors = []
  if (body.email !== undefined && (!isNonEmptyString(body.email) || !EMAIL_RE.test(body.email))) {
    errors.push({ field: 'email', message: 'Email must be valid' })
  }
  if (body.name !== undefined && !isNonEmptyString(body.name)) {
    errors.push({ field: 'name', message: 'Name cannot be empty' })
  }
  if (body.status !== undefined && !['active', 'at-risk', 'inactive'].includes(body.status)) {
    errors.push({
      field: 'status',
      message: 'Status must be active, at-risk, or inactive',
    })
  }
  return errors
}

export function validateCreateTeacher(body) {
  const errors = []
  if (!isNonEmptyString(body.name) || body.name.trim().length < 2) {
    errors.push({ field: 'name', message: 'Teacher name is required' })
  }
  if (!isNonEmptyString(body.email) || !EMAIL_RE.test(body.email.trim())) {
    errors.push({ field: 'email', message: 'A valid email address is required' })
  }
  if (body.password && body.password.length < 6) {
    errors.push({ field: 'password', message: 'Password must be at least 6 characters' })
  }
  if (body.status && !['active', 'on-leave', 'inactive'].includes(body.status)) {
    errors.push({
      field: 'status',
      message: 'Status must be active, on-leave, or inactive',
    })
  }
  return errors
}

export function validateUpdateTeacher(body) {
  const errors = []
  if (body.email !== undefined && (!isNonEmptyString(body.email) || !EMAIL_RE.test(body.email))) {
    errors.push({ field: 'email', message: 'Email must be valid' })
  }
  if (body.name !== undefined && !isNonEmptyString(body.name)) {
    errors.push({ field: 'name', message: 'Name cannot be empty' })
  }
  if (body.status !== undefined && !['active', 'on-leave', 'inactive'].includes(body.status)) {
    errors.push({
      field: 'status',
      message: 'Status must be active, on-leave, or inactive',
    })
  }
  return errors
}

export function validateCreateClass(body) {
  const errors = []
  if (!isNonEmptyString(body.name)) {
    errors.push({ field: 'name', message: 'Class name is required' })
  }
  if (!isNonEmptyString(body.code)) {
    errors.push({ field: 'code', message: 'Course code is required' })
  }
  if (body.studentIds !== undefined && !Array.isArray(body.studentIds)) {
    errors.push({ field: 'studentIds', message: 'studentIds must be an array' })
  }
  return errors
}

export function validateMarkAttendance(body) {
  const errors = []
  if (!isNonEmptyString(body.studentId)) {
    errors.push({ field: 'studentId', message: 'studentId is required' })
  }
  if (!isNonEmptyString(body.classId)) {
    errors.push({ field: 'classId', message: 'classId is required' })
  }
  if (body.date !== undefined && !DATE_RE.test(String(body.date))) {
    errors.push({ field: 'date', message: 'date must be in YYYY-MM-DD format' })
  }
  if (
    body.status !== undefined &&
    !Object.values(ATTENDANCE_STATUS).includes(body.status)
  ) {
    errors.push({
      field: 'status',
      message: `status must be one of: ${Object.values(ATTENDANCE_STATUS).join(', ')}`,
    })
  }
  if (
    body.method !== undefined &&
    !Object.values(ATTENDANCE_METHOD).includes(body.method)
  ) {
    errors.push({
      field: 'method',
      message: `method must be one of: ${Object.values(ATTENDANCE_METHOD).join(', ')}`,
    })
  }
  return errors
}

export function validateBulkAttendance(body) {
  const errors = []
  if (!isNonEmptyString(body.classId)) {
    errors.push({ field: 'classId', message: 'classId is required' })
  }
  if (body.date !== undefined && !DATE_RE.test(String(body.date))) {
    errors.push({ field: 'date', message: 'date must be in YYYY-MM-DD format' })
  }
  if (body.records !== undefined) {
    if (!Array.isArray(body.records)) {
      errors.push({ field: 'records', message: 'records must be an array' })
    } else {
      body.records.forEach((rec, idx) => {
        if (!rec || !isNonEmptyString(rec.studentId)) {
          errors.push({
            field: `records[${idx}].studentId`,
            message: 'Each record must include studentId',
          })
        }
        if (
          rec?.status !== undefined &&
          !Object.values(ATTENDANCE_STATUS).includes(rec.status)
        ) {
          errors.push({
            field: `records[${idx}].status`,
            message: `status must be one of: ${Object.values(ATTENDANCE_STATUS).join(', ')}`,
          })
        }
      })
    }
  }
  return errors
}

export function validateUpdateAttendance(body) {
  const errors = []
  if (
    body.status !== undefined &&
    !Object.values(ATTENDANCE_STATUS).includes(body.status)
  ) {
    errors.push({
      field: 'status',
      message: `status must be one of: ${Object.values(ATTENDANCE_STATUS).join(', ')}`,
    })
  }
  if (
    body.method !== undefined &&
    !Object.values(ATTENDANCE_METHOD).includes(body.method)
  ) {
    errors.push({
      field: 'method',
      message: `method must be one of: ${Object.values(ATTENDANCE_METHOD).join(', ')}`,
    })
  }
  if (
    body.status === undefined &&
    body.time === undefined &&
    body.method === undefined
  ) {
    errors.push({
      field: 'body',
      message: 'Provide at least one field to update (status, time, or method)',
    })
  }
  return errors
}

export function validateUpdateSettings(body) {
  const errors = []
  if (body.attendanceRules?.minAttendancePercent !== undefined) {
    const val = Number(body.attendanceRules.minAttendancePercent)
    if (Number.isNaN(val) || val < 0 || val > 100) {
      errors.push({
        field: 'attendanceRules.minAttendancePercent',
        message: 'Minimum attendance percent must be between 0 and 100',
      })
    }
  }
  if (body.awsRekognition?.confidenceThreshold !== undefined) {
    const val = Number(body.awsRekognition.confidenceThreshold)
    if (Number.isNaN(val) || val < 50 || val > 100) {
      errors.push({
        field: 'awsRekognition.confidenceThreshold',
        message: 'Confidence threshold must be between 50 and 100',
      })
    }
  }
  return errors
}

export function validateFaceMarkAttendance(body) {
  const errors = []
  const img = body.imageDataUrl ?? body.imageBase64
  if (!isNonEmptyString(img)) {
    errors.push({
      field: 'imageDataUrl',
      message: 'A captured face image is required for face recognition attendance',
    })
  }
  if (body.date !== undefined && !DATE_RE.test(String(body.date))) {
    errors.push({ field: 'date', message: 'date must be in YYYY-MM-DD format' })
  }
  return errors
}

export function validateChatMessage(body) {
  const errors = []
  if (!isNonEmptyString(body.message)) {
    errors.push({ field: 'message', message: 'Chat message cannot be empty' })
  } else if (body.message.trim().length > 1500) {
    errors.push({
      field: 'message',
      message: 'Chat message cannot exceed 1500 characters',
    })
  }
  return errors
}
