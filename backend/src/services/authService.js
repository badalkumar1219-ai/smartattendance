import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import {
  store,
  sanitizeUser,
  appendAuditLog,
  persistDatabaseState,
  generateId,
  ROLES,
  APP_MODES,
  getAppMode,
  getModeVersion,
  runWithAppMode,
} from '../models/store.js'
import { validateStudentPhoto } from '../utils/imageValidator.js'
import {
  uploadFaceImageToS3,
  deleteObjectFromS3,
  indexStudentFaceInRekognition,
  deleteFacesFromRekognition,
} from './awsService.js'
import {
  UnauthorizedError,
  ConflictError,
  BadRequestError,
  NotFoundError,
  ForbiddenError,
} from '../utils/AppError.js'

function resolveRequestedMode(requestedMode) {
  if (!requestedMode) return getAppMode()
  const normalized = String(requestedMode).toLowerCase().trim()
  if (![APP_MODES.DEMO, APP_MODES.LIVE].includes(normalized)) {
    throw new BadRequestError("Mode must be 'demo' or 'live'", null, 'INVALID_MODE')
  }
  if (normalized !== getAppMode() && !env.allowModeSwitch) {
    throw new ForbiddenError(
      'Mode selection is disabled by server configuration (ALLOW_MODE_SWITCH=false).',
      'MODE_SWITCH_DISABLED'
    )
  }
  return normalized
}

export function signToken(user, mode = getAppMode()) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
      mode,
      modeVersion: getModeVersion(),
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  )
}

export function verifyToken(token) {
  if (!token) {
    throw new UnauthorizedError('Authentication token is missing')
  }
  if (store.revokedTokens.has(token)) {
    throw new UnauthorizedError('Session has been logged out', 'TOKEN_REVOKED')
  }
  try {
    return jwt.verify(token, env.jwtSecret)
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Authentication token has expired', 'TOKEN_EXPIRED')
    }
    throw new UnauthorizedError('Invalid authentication token', 'INVALID_TOKEN')
  }
}

export async function loginUser({ email, password, mode }) {
  const targetMode = resolveRequestedMode(mode)

  return runWithAppMode(targetMode, async () => {
    const normalizedEmail = email.trim().toLowerCase()
    const user = store.users.find((u) => u.email.toLowerCase() === normalizedEmail)

    if (!user) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS')
    }

    if (user.status === 'inactive') {
      throw new UnauthorizedError('Account is deactivated. Contact administrator.', 'ACCOUNT_INACTIVE')
    }

    const isValid = await bcrypt.compare(password, user.passwordHash)
    if (!isValid) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS')
    }

    const token = signToken(user, targetMode)
    appendAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'USER_LOGIN',
      resource: `user:${user.id}`,
      details: `${user.email} signed in (${targetMode} mode)`,
    })

    return {
      token,
      mode: targetMode,
      user: sanitizeUser(user),
    }
  })
}

/**
 * Shared user creation helper used by both public registration and admin student creation.
 */
export async function createUserAccount({
  name,
  fullName,
  email,
  collegeEmail,
  password = 'demo123',
  role = ROLES.STUDENT,
  department = 'Computer Science',
  rollNo,
  studentId,
  year = '1st Year',
  section = 'A',
  status = 'active',
  profilePhoto = null,
  employeeId,
  designation,
}) {
  const resolvedName = (fullName ?? name ?? '').trim()
  const resolvedEmail = (collegeEmail ?? email ?? '').trim().toLowerCase()
  const resolvedRollNo = (studentId ?? rollNo)?.trim()

  const existing = store.users.find((u) => u.email.toLowerCase() === resolvedEmail)
  if (existing) {
    throw new ConflictError('An account with this email already exists')
  }

  if (role === ROLES.STUDENT && resolvedRollNo) {
    const duplicateRoll = store.users.find(
      (u) => u.rollNo && u.rollNo.toLowerCase() === resolvedRollNo.toLowerCase()
    )
    if (duplicateRoll) {
      throw new ConflictError('A student with this Student ID already exists')
    }
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptSaltRounds)
  const initials = resolvedName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('')

  const idPrefix = role === ROLES.STUDENT ? 's' : role === ROLES.TEACHER ? 't' : 'a'
  const userId = `${idPrefix}-${Date.now().toString(36)}`
  const finalRollNo =
    role === ROLES.STUDENT
      ? resolvedRollNo || `STU${Math.floor(1000 + Math.random() * 9000)}`
      : null

  let validatedPhoto = null
  let imageSha256 = null
  let s3PhotoMeta = null
  let rekognitionMeta = null

  if (
    role === ROLES.STUDENT &&
    typeof profilePhoto === 'string' &&
    profilePhoto.trim().toLowerCase().startsWith('data:image/')
  ) {
    validatedPhoto = validateStudentPhoto(profilePhoto)
    imageSha256 = crypto
      .createHash('sha256')
      .update(validatedPhoto.buffer)
      .digest('hex')

    const duplicateImage = store.faceRecords.find((r) => r.imageSha256 === imageSha256)
    if (duplicateImage) {
      throw new ConflictError(
        'This exact image is already associated with an existing face registration.',
        'DUPLICATE_FACE_IMAGE'
      )
    }

    const ext = validatedPhoto.format === 'jpeg' ? 'jpg' : validatedPhoto.format
    try {
      s3PhotoMeta = await uploadFaceImageToS3({
        studentId: userId,
        imageBuffer: validatedPhoto.buffer,
        contentType: validatedPhoto.mimeType,
        extension: ext,
        checksumSha256: imageSha256,
      })

      if (s3PhotoMeta.provider === 'aws-s3') {
        rekognitionMeta = await indexStudentFaceInRekognition({
          studentId: userId,
          rollNo: finalRollNo,
          s3Bucket: s3PhotoMeta.bucket,
          s3Key: s3PhotoMeta.key,
        })

        if (rekognitionMeta.faceId) {
          const duplicateFace = store.faceRecords.find(
            (r) => r.rekognitionFaceId === rekognitionMeta.faceId
          )
          if (duplicateFace) {
            throw new ConflictError(
              'This face is already registered to another student.',
              'DUPLICATE_FACE_RECORD'
            )
          }
        }
      }
    } catch (err) {
      if (rekognitionMeta?.faceId) {
        await deleteFacesFromRekognition({
          collectionId: rekognitionMeta.collectionId,
          faceIds: [rekognitionMeta.faceId],
        })
      }
      if (s3PhotoMeta?.provider === 'aws-s3') {
        await deleteObjectFromS3({ bucket: s3PhotoMeta.bucket, key: s3PhotoMeta.key })
      }
      throw err
    }
  }

  const now = new Date().toISOString()
  const newUser = {
    id: userId,
    role,
    name: resolvedName,
    email: resolvedEmail,
    passwordHash,
    avatar: initials || 'U',
    department,
    status,
    profilePhoto: profilePhoto || null,
    createdAt: now,
  }

  if (role === ROLES.STUDENT) {
    newUser.rollNo = finalRollNo
    newUser.year = year || '1st Year'
    newUser.section = section || 'A'
    newUser.faceRegistered = Boolean(rekognitionMeta?.faceId)
    newUser.rekognitionFaceId = rekognitionMeta?.faceId || null
    newUser.s3ImageKey = s3PhotoMeta?.key || null
    newUser.s3Bucket = s3PhotoMeta?.bucket || null

    if (rekognitionMeta?.faceId && s3PhotoMeta && validatedPhoto) {
      store.faceRecords.unshift({
        id: generateId('face'),
        studentId: userId,
        rollNo: finalRollNo,
        studentName: resolvedName,
        source: 'profile_photo',
        imageSha256,
        localFilePath: null,
        s3Bucket: s3PhotoMeta.bucket,
        s3Key: s3PhotoMeta.key,
        storageProvider: s3PhotoMeta.provider,
        serverSideEncryption: s3PhotoMeta.serverSideEncryption,
        collectionId: rekognitionMeta.collectionId,
        externalImageId: rekognitionMeta.externalImageId,
        rekognitionFaceId: rekognitionMeta.faceId,
        indexingStatus: rekognitionMeta.indexingStatus,
        rekognitionProvider: rekognitionMeta.provider,
        quality: {
          format: validatedPhoto.format,
          mimeType: validatedPhoto.mimeType,
          width: validatedPhoto.width,
          height: validatedPhoto.height,
          aspectRatio: validatedPhoto.aspectRatio,
          sizeBytes: validatedPhoto.sizeBytes,
          brightness: null,
          sharpnessScore: null,
          validatedAt: now,
        },
        registeredBy: userId,
        registeredAt: now,
      })
    }
  } else {
    newUser.employeeId =
      employeeId?.trim() || `EMP${Math.floor(100 + Math.random() * 900)}`
    newUser.designation =
      designation || (role === ROLES.ADMIN ? 'Administrator' : 'Lecturer')
  }

  store.users.push(newUser)
  persistDatabaseState()
  return newUser
}

export async function registerUser(payload) {
  const targetMode = resolveRequestedMode(payload?.mode)

  return runWithAppMode(targetMode, async () => {
    const newUser = await createUserAccount(payload)

    const token = signToken(newUser, targetMode)
    appendAuditLog({
      actorId: newUser.id,
      actorRole: newUser.role,
      action: 'USER_REGISTERED',
      resource: `user:${newUser.id}`,
      details: `${newUser.email} registered as ${newUser.role} (${targetMode} mode)`,
    })

    return {
      token,
      mode: targetMode,
      user: sanitizeUser(newUser),
    }
  })
}

export function logoutToken(token, user) {
  if (token) {
    store.revokedTokens.add(token)
  }
  if (user) {
    appendAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'USER_LOGOUT',
      resource: `user:${user.id}`,
      details: `${user.email} signed out`,
    })
  }
}

export async function changeUserPassword(userId, { currentPassword, newPassword }) {
  const user = store.users.find((u) => u.id === userId)
  if (!user) {
    throw new NotFoundError('User not found')
  }
  const matches = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!matches) {
    throw new BadRequestError('Current password is incorrect')
  }
  user.passwordHash = await bcrypt.hash(newPassword, env.bcryptSaltRounds)
  appendAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: 'PASSWORD_CHANGED',
    resource: `user:${user.id}`,
    details: 'User changed account password',
  })
}
