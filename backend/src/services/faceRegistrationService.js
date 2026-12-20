import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { store, ROLES, generateId, appendAuditLog, persistDatabaseState, isDemoMode } from '../models/store.js'
import { validateFaceImage } from '../utils/imageValidator.js'
import {
  uploadFaceImageToS3,
  deleteObjectFromS3,
  indexStudentFaceInRekognition,
  deleteFacesFromRekognition,
} from './awsService.js'
import { ConflictError, NotFoundError, BadRequestError } from '../utils/AppError.js'
import { env } from '../config/env.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const FACE_STORAGE_ROOT = path.resolve(__dirname, '../../storage/faces')

function ensurePrivateDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 })
  }
}

function writePrivateFaceFile(studentId, extension, buffer) {
  if (env.nodeEnv === 'test' || isDemoMode()) {
    // Never write demo uploads into live private face storage
    return path.join(FACE_STORAGE_ROOT, studentId, `staged.${extension}`)
  }
  const studentDir = path.join(FACE_STORAGE_ROOT, studentId)
  ensurePrivateDir(studentDir)
  const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`
  const fullPath = path.join(studentDir, fileName)
  fs.writeFileSync(fullPath, buffer, { mode: 0o600 })
  return fullPath
}

function removePrivateFaceFile(filePath) {
  if (!filePath || env.nodeEnv === 'test' || isDemoMode()) return
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  } catch {
    // Non-fatal cleanup failure
  }
}

export function sanitizeFaceRecord(record) {
  if (!record) return null
  const { localFilePath, ...safe } = record
  return safe
}

export function getStudentFaceStatusPayload(studentId) {
  const student = store.users.find(
    (u) => u.id === studentId && u.role === ROLES.STUDENT
  )
  if (!student) {
    throw new NotFoundError('Student not found')
  }

  const record = store.faceRecords.find((r) => r.studentId === student.id) || null
  const registered = Boolean(record || student.faceRegistered)

  return {
    studentId: student.id,
    rollNo: student.rollNo,
    studentName: student.name,
    registered,
    status: !registered
      ? 'not_registered'
      : record?.indexingStatus || 'pending_aws_indexing',
    hasProfilePhoto: Boolean(student.profilePhoto),
    faceRecord: sanitizeFaceRecord(record),
  }
}

export async function registerFaceForStudent({
  actor,
  studentId,
  imageDataUrl,
  useProfilePhoto = false,
  source = 'camera',
  qualityMetrics = {},
}) {
  const student = store.users.find(
    (u) => u.id === studentId && u.role === ROLES.STUDENT
  )
  if (!student) {
    throw new NotFoundError('Student not found')
  }

  // 1. Prevent duplicate registration for the same student or USN
  const existingForStudent = store.faceRecords.find((r) => r.studentId === student.id)
  const existingForUsn = student.rollNo
    ? store.faceRecords.find(
        (r) => r.rollNo && r.rollNo.toLowerCase() === student.rollNo.toLowerCase()
      )
    : null
  if (existingForStudent || existingForUsn || student.faceRegistered) {
    throw new ConflictError(
      `Face is already registered for student ${student.name} (${student.rollNo}). Duplicate face registrations are not allowed.`,
      'FACE_ALREADY_REGISTERED'
    )
  }

  // 2. Resolve image source (explicit capture/upload OR existing profilePhoto)
  const resolvedImage = useProfilePhoto
    ? student.profilePhoto
    : imageDataUrl || (source === 'profile_photo' ? student.profilePhoto : null)

  if (!resolvedImage) {
    throw new BadRequestError(
      useProfilePhoto
        ? 'No uploaded profile photo is available on this student account. Capture or upload a photo instead.'
        : 'Please capture a photo or select your uploaded profile photo.',
      null,
      'MISSING_FACE_IMAGE'
    )
  }

  // 3. Validate binary image format, size, resolution, and lighting/sharpness quality
  const validated = validateFaceImage(resolvedImage, qualityMetrics)

  // 4. Compute SHA-256 hash & prevent the same photo from being registered to another student
  const imageSha256 = crypto
    .createHash('sha256')
    .update(validated.buffer)
    .digest('hex')

  const duplicateImage = store.faceRecords.find((r) => r.imageSha256 === imageSha256)
  if (duplicateImage) {
    throw new ConflictError(
      'This exact image is already associated with an existing face registration.',
      'DUPLICATE_FACE_IMAGE'
    )
  }

  // 5. Store image privately in staged secure storage and upload to private S3 + Rekognition
  const ext = validated.format === 'jpeg' ? 'jpg' : validated.format
  const localFilePath = writePrivateFaceFile(student.id, ext, validated.buffer)

  let s3Meta = null
  let rekognitionMeta = null
  try {
    s3Meta = await uploadFaceImageToS3({
      studentId: student.id,
      imageBuffer: validated.buffer,
      contentType: validated.mimeType,
      extension: ext,
      checksumSha256: imageSha256,
    })

    rekognitionMeta = await indexStudentFaceInRekognition({
      studentId: student.id,
      rollNo: student.rollNo,
      s3Bucket: s3Meta.bucket,
      s3Key: s3Meta.key,
    })

    if (rekognitionMeta.faceId) {
      const duplicateFaceId = store.faceRecords.find(
        (r) => r.rekognitionFaceId === rekognitionMeta.faceId
      )
      if (duplicateFaceId) {
        throw new ConflictError(
          'This face is already registered to another student.',
          'DUPLICATE_FACE_RECORD'
        )
      }
    }
  } catch (err) {
    removePrivateFaceFile(localFilePath)
    if (s3Meta?.provider === 'aws-s3') {
      await deleteObjectFromS3({ bucket: s3Meta.bucket, key: s3Meta.key })
    }
    throw err
  }

  const now = new Date().toISOString()
  const faceRecord = {
    id: generateId('face'),
    studentId: student.id,
    rollNo: student.rollNo,
    studentName: student.name,
    source: useProfilePhoto ? 'profile_photo' : source,
    imageSha256,
    localFilePath,
    s3Bucket: s3Meta.bucket,
    s3Key: s3Meta.key,
    storageProvider: s3Meta.provider,
    serverSideEncryption: s3Meta.serverSideEncryption,
    collectionId: rekognitionMeta.collectionId,
    externalImageId: rekognitionMeta.externalImageId,
    rekognitionFaceId: rekognitionMeta.faceId,
    indexingStatus: rekognitionMeta.indexingStatus,
    rekognitionProvider: rekognitionMeta.provider,
    quality: {
      format: validated.format,
      mimeType: validated.mimeType,
      width: validated.width,
      height: validated.height,
      aspectRatio: validated.aspectRatio,
      sizeBytes: validated.sizeBytes,
      brightness: validated.brightness,
      sharpnessScore: validated.sharpnessScore,
      validatedAt: now,
    },
    registeredBy: actor.id,
    registeredAt: now,
  }

  store.faceRecords.unshift(faceRecord)
  student.faceRegistered = true
  student.rekognitionFaceId = rekognitionMeta.faceId
  student.s3ImageKey = s3Meta.key
  student.s3Bucket = s3Meta.bucket
  if (!student.profilePhoto) {
    student.profilePhoto = resolvedImage
  }
  persistDatabaseState()

  appendAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'FACE_REGISTERED',
    resource: `student:${student.id}`,
    details: `Face staged for ${student.rollNo} (${validated.width}x${validated.height} ${validated.format}, ${s3Meta.provider})`,
  })

  return {
    studentId: student.id,
    rollNo: student.rollNo,
    faceRecord: sanitizeFaceRecord(faceRecord),
  }
}

export async function resetStudentFaceRegistration({ actor, studentId }) {
  const student = store.users.find(
    (u) => u.id === studentId && u.role === ROLES.STUDENT
  )
  if (!student) {
    throw new NotFoundError('Student not found')
  }

  const idx = store.faceRecords.findIndex((r) => r.studentId === student.id)
  if (idx === -1 && !student.faceRegistered) {
    throw new NotFoundError('No face registration exists for this student')
  }

  if (idx >= 0) {
    const [removed] = store.faceRecords.splice(idx, 1)
    removePrivateFaceFile(removed.localFilePath)
    if (removed.rekognitionFaceId && removed.collectionId) {
      await deleteFacesFromRekognition({
        collectionId: removed.collectionId,
        faceIds: [removed.rekognitionFaceId],
      })
    }
    if (removed.s3Bucket && removed.s3Key && removed.storageProvider === 'aws-s3') {
      await deleteObjectFromS3({ bucket: removed.s3Bucket, key: removed.s3Key })
    }
  }

  student.faceRegistered = false
  student.rekognitionFaceId = null
  student.s3ImageKey = null
  student.s3Bucket = null
  persistDatabaseState()

  appendAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'FACE_REGISTRATION_RESET',
    resource: `student:${student.id}`,
    details: `Reset face registration for ${student.rollNo}`,
  })

  return { studentId: student.id, reset: true }
}
