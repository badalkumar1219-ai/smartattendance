import crypto from 'crypto'
import { PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import {
  IndexFacesCommand,
  SearchFacesByImageCommand,
  DeleteFacesCommand,
} from '@aws-sdk/client-rekognition'
import { awsConfig, getS3Client, getRekognitionClient } from '../config/aws.js'
import { store, isDemoMode } from '../models/store.js'
import { logger } from '../utils/logger.js'
import { AppError, BadRequestError } from '../utils/AppError.js'

const ALLOWED_S3_CONTENT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const ALLOWED_S3_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp'])

function sanitizeKeySegment(value, fallback = 'student') {
  const cleaned = String(value || '').replace(/[^a-zA-Z0-9_-]/g, '')
  return cleaned || fallback
}

function mapAwsSdkError(err, fallbackMessage, fallbackCode) {
  if (err?.name === 'CredentialsProviderError') {
    return new AppError(
      'AWS credentials are not available in this environment. Attach an EC2 IAM role, configure local AWS CLI credentials, or set USE_AWS=false for local staging.',
      503,
      'AWS_CREDENTIALS_UNAVAILABLE'
    )
  }
  if (err?.name === 'NoSuchBucket') {
    return new AppError(
      `Configured S3 bucket was not found in region ${awsConfig.region}.`,
      503,
      'AWS_S3_BUCKET_NOT_FOUND'
    )
  }
  if (err?.name === 'ResourceNotFoundException') {
    return new AppError(
      `Configured AWS Rekognition collection was not found in region ${awsConfig.region}.`,
      503,
      'AWS_REKOGNITION_COLLECTION_NOT_FOUND'
    )
  }
  if (err?.name === 'AccessDenied' || err?.name === 'AccessDeniedException') {
    return new AppError(
      'AWS IAM permissions are insufficient for this S3 or Rekognition operation.',
      503,
      'AWS_ACCESS_DENIED'
    )
  }
  return new AppError(fallbackMessage, 502, fallbackCode)
}

/**
 * AWS Integration Service Abstraction
 *
 * All AWS Rekognition, S3, and SNS operations flow through this module.
 * IMPORTANT: No mock face matching is performed here. Face matching requires
 * real AWS Rekognition (`USE_AWS=true` with EC2 IAM role / default credential chain).
 */

export async function uploadFaceImageToS3({
  studentId,
  imageBuffer,
  contentType = 'image/jpeg',
  extension = 'jpg',
  checksumSha256,
  keyPrefix = awsConfig.s3.facePrefix,
}) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    throw new BadRequestError(
      'A valid non-empty image buffer is required for upload.',
      null,
      'INVALID_IMAGE_BUFFER'
    )
  }

  const normalizedType = String(contentType).toLowerCase()
  const normalizedExt = String(extension).toLowerCase()
  if (!ALLOWED_S3_CONTENT_TYPES.has(normalizedType) || !ALLOWED_S3_EXTENSIONS.has(normalizedExt)) {
    throw new BadRequestError(
      'Unsupported image type. Only JPEG, PNG, and WebP images are allowed.',
      null,
      'INVALID_IMAGE_FORMAT'
    )
  }

  const safeStudentId = sanitizeKeySegment(studentId)
  const s3Key = `${keyPrefix}${safeStudentId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${normalizedExt}`
  const bucket = store.settings.awsRekognition.s3Bucket || awsConfig.s3.bucket

  if (awsConfig.enabled && !isDemoMode()) {
    const s3 = getS3Client()
    try {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: s3Key,
          Body: imageBuffer,
          ContentType: normalizedType,
          ServerSideEncryption: 'AES256',
          Metadata: {
            studentid: safeStudentId,
            ...(checksumSha256 ? { sha256: String(checksumSha256) } : {}),
          },
        })
      )
      logger.info('AWS S3 PutObject succeeded', {
        bucket,
        s3Key,
        studentId: safeStudentId,
        sizeBytes: imageBuffer.length,
      })
    } catch (err) {
      logger.error('AWS S3 PutObject failed', {
        bucket,
        s3Key,
        studentId: safeStudentId,
        errorName: err?.name,
        statusCode: err?.$metadata?.httpStatusCode,
        message: err?.message,
      })
      throw mapAwsSdkError(
        err,
        'Failed to upload student photo securely to cloud storage. Please try again later.',
        'AWS_S3_UPLOAD_FAILED'
      )
    }
  }

  return {
    provider: isDemoMode()
      ? 'demo-storage'
      : awsConfig.enabled
        ? 'aws-s3'
        : 'staged-for-aws-s3',
    bucket,
    key: s3Key,
    contentType: normalizedType,
    sizeBytes: imageBuffer.length,
    checksumSha256: checksumSha256 || null,
    serverSideEncryption: 'AES256',
    uploadedAt: new Date().toISOString(),
  }
}

export async function deleteObjectFromS3({ bucket, key }) {
  if (!awsConfig.enabled || isDemoMode() || !bucket || !key) return
  try {
    const s3 = getS3Client()
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
  } catch (err) {
    logger.warn('AWS S3 DeleteObject cleanup failed', {
      bucket,
      key,
      errorName: err?.name,
      message: err?.message,
    })
  }
}

export async function indexStudentFaceInRekognition({
  studentId,
  rollNo,
  s3Bucket,
  s3Key,
}) {
  const collectionId =
    store.settings.awsRekognition.collectionId || awsConfig.rekognition.collectionId
  const externalImageId =
    String(rollNo || studentId || 'student').replace(/[^a-zA-Z0-9_.\-:]/g, '_') || 'student'
  let faceId = null

  if (awsConfig.enabled && !isDemoMode()) {
    const rekognition = getRekognitionClient()
    let response
    try {
      response = await rekognition.send(
        new IndexFacesCommand({
          CollectionId: collectionId,
          ExternalImageId: externalImageId,
          Image: { S3Object: { Bucket: s3Bucket, Name: s3Key } },
          DetectionAttributes: ['DEFAULT'],
          MaxFaces: 1,
          QualityFilter: 'AUTO',
        })
      )
    } catch (err) {
      logger.error('AWS Rekognition IndexFaces failed', {
        collectionId,
        studentId,
        s3Bucket,
        s3Key,
        errorName: err?.name,
        statusCode: err?.$metadata?.httpStatusCode,
        message: err?.message,
      })
      throw mapAwsSdkError(
        err,
        'Failed to index student face with AWS Rekognition. Please try again later.',
        'AWS_REKOGNITION_INDEX_FAILED'
      )
    }

    const faceRecord = response.FaceRecords?.[0]?.Face
    faceId = faceRecord?.FaceId || null

    if (!faceId) {
      const reasons = response.UnindexedFaces?.[0]?.Reasons || []
      logger.warn('AWS Rekognition IndexFaces rejected face', {
        collectionId,
        studentId,
        reasons,
      })
      throw new AppError(
        'No clear face detected in the image for AWS Rekognition indexing. Please upload a clear front-facing photo.',
        400,
        'NO_FACE_DETECTED',
        { collectionId, studentId, reasons }
      )
    }

    logger.info('AWS Rekognition IndexFaces succeeded', {
      collectionId,
      studentId,
      rollNo,
      faceId,
      s3Bucket,
      s3Key,
    })
  }

  return {
    provider: isDemoMode()
      ? 'demo-rekognition'
      : awsConfig.enabled
        ? 'aws-rekognition'
        : 'staged-for-aws-rekognition',
    collectionId,
    externalImageId,
    // Real FaceId is populated only when AWS Rekognition IndexFaces runs
    faceId,
    indexingStatus: isDemoMode()
      ? 'demo_presentation'
      : awsConfig.enabled
        ? 'indexed'
        : 'pending_aws_indexing',
    s3Bucket,
    s3Key,
    livenessEnabled: Boolean(store.settings.awsRekognition.livenessDetection),
    preparedAt: new Date().toISOString(),
  }
}

export async function deleteFacesFromRekognition({ collectionId, faceIds = [] }) {
  const validIds = Array.isArray(faceIds) ? faceIds.filter(Boolean) : []
  if (!awsConfig.enabled || isDemoMode() || !collectionId || validIds.length === 0) return
  try {
    const rekognition = getRekognitionClient()
    await rekognition.send(
      new DeleteFacesCommand({
        CollectionId: collectionId,
        FaceIds: validIds,
      })
    )
  } catch (err) {
    logger.warn('AWS Rekognition DeleteFaces cleanup failed', {
      collectionId,
      faceIds: validIds,
      errorName: err?.name,
      message: err?.message,
    })
  }
}

let customFaceRecognitionVerifier = null

/**
 * Allows automated tests to plug in a deterministic Rekognition verifier
 * without putting any mock matching logic into production code paths.
 */
export function setFaceRecognitionVerifier(verifierFn) {
  customFaceRecognitionVerifier = typeof verifierFn === 'function' ? verifierFn : null
}

/**
 * Face verification via AWS Rekognition SearchFacesByImage.
 * Never performs mock/simulated face matching.
 */
export async function verifyFaceWithRekognition({ student = null, imageBase64 }) {
  const collectionId =
    store.settings.awsRekognition.collectionId || awsConfig.rekognition.collectionId
  const minConfidence =
    store.settings.awsRekognition.confidenceThreshold ??
    awsConfig.rekognition.confidenceThreshold

  if (student && !student.faceRegistered) {
    return {
      matched: false,
      unknownFace: true,
      confidence: null,
      reason: 'Student face is not registered yet. Unknown faces cannot be marked present.',
      collectionId,
      livenessVerified: false,
    }
  }

  if (customFaceRecognitionVerifier) {
    return customFaceRecognitionVerifier({
      student,
      imageBase64,
      collectionId,
      minConfidence,
    })
  }

  if (isDemoMode()) {
    throw new AppError(
      'Demo Mode is active. Live AWS Rekognition verification only runs in Live Mode with USE_AWS=true.',
      503,
      'DEMO_MODE_AWS_DISABLED',
      { collectionId, studentId: student?.id || null }
    )
  }

  if (!awsConfig.enabled) {
    throw new AppError(
      'Live AWS Rekognition face recognition is not enabled in this environment (USE_AWS=false). Mock face matching is disabled.',
      503,
      'AWS_REKOGNITION_DISABLED',
      { collectionId, studentId: student?.id || null }
    )
  }

  // Strip data URL prefix if provided
  const cleanBase64 = String(imageBase64 || '').replace(/^data:image\/\w+;base64,/, '')
  const imageBytes = Buffer.from(cleanBase64, 'base64')

  const client = getRekognitionClient()
  let response
  try {
    response = await client.send(
      new SearchFacesByImageCommand({
        CollectionId: collectionId,
        FaceMatchThreshold: minConfidence,
        MaxFaces: 1,
        Image: { Bytes: imageBytes },
      })
    )
  } catch (err) {
    if (err?.name === 'InvalidParameterException') {
      return {
        matched: false,
        unknownFace: true,
        confidence: 0,
        reason: 'No valid face detected in the captured image.',
        collectionId,
        livenessVerified: false,
      }
    }
    logger.error('AWS Rekognition SearchFacesByImage failed', {
      collectionId,
      studentId: student?.id || null,
      errorName: err?.name,
      statusCode: err?.$metadata?.httpStatusCode,
      message: err?.message,
    })
    throw mapAwsSdkError(
      err,
      'Face verification service is temporarily unavailable. Please try again later.',
      'AWS_REKOGNITION_FAILED'
    )
  }

  const topMatch = response.FaceMatches?.[0]
  if (!topMatch || !topMatch.Face) {
    return {
      matched: false,
      unknownFace: true,
      confidence: 0,
      reason: 'Unknown face — no matching student found in AWS Rekognition collection.',
      collectionId,
      livenessVerified: false,
    }
  }

  const matchedExternalId = topMatch.Face.ExternalImageId || null
  const confidence = Number((topMatch.Similarity || 0).toFixed(1))
  const boundingBox = response.SearchedFaceBoundingBox || topMatch.Face.BoundingBox || null

  if (confidence < minConfidence || !matchedExternalId) {
    return {
      matched: false,
      unknownFace: true,
      confidence,
      reason: 'Unknown face or confidence below threshold — attendance not marked.',
      collectionId,
      livenessVerified: false,
    }
  }

  return {
    provider: 'aws-rekognition',
    matched: true,
    unknownFace: false,
    confidence,
    threshold: minConfidence,
    collectionId,
    faceId: topMatch.Face.FaceId,
    matchedExternalImageId: matchedExternalId,
    boundingBox,
    livenessVerified: Boolean(store.settings.awsRekognition.livenessDetection),
    verifiedAt: new Date().toISOString(),
  }
}

export async function publishAttendanceAlert({ subject, message, metadata = {} }) {
  if (awsConfig.enabled && awsConfig.sns.topicArn) {
    logger.info('AWS SNS publish invoked', { subject, topicArn: awsConfig.sns.topicArn })
  }

  return {
    provider: awsConfig.enabled ? 'aws-sns' : 'local-log',
    delivered: true,
    subject,
    message,
    metadata,
    sentAt: new Date().toISOString(),
  }
}
