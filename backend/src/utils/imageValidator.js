import { BadRequestError } from './AppError.js'

const DATA_URL_RE = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i

const MIN_WIDTH = 200
const MIN_HEIGHT = 200
const MAX_WIDTH = 4096
const MAX_HEIGHT = 4096
const MIN_BYTES = 1024 // 1 KB minimum to reject blank/corrupt payloads
const MAX_FACE_BYTES = 5 * 1024 * 1024 // 5 MB maximum for face capture
const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024 // 2 MB maximum for registration photo

function parsePngDimensions(buf) {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at bytes 16..23
  if (buf.length < 24) return null
  const isPng =
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  if (!isPng) return null
  return {
    format: 'png',
    mimeType: 'image/png',
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  }
}

function parseJpegDimensions(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let offset = 2
  while (offset + 3 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1
      continue
    }
    const marker = buf[offset + 1]
    // Skip padding 0xFF bytes
    if (marker === 0xff) {
      offset += 1
      continue
    }
    // Standalone markers without length
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2
      continue
    }
    if (offset + 3 >= buf.length) break
    const segmentLength = buf.readUInt16BE(offset + 2)
    if (segmentLength < 2) break

    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)

    if (isSof && offset + 8 < buf.length) {
      const height = buf.readUInt16BE(offset + 5)
      const width = buf.readUInt16BE(offset + 7)
      return { format: 'jpeg', mimeType: 'image/jpeg', width, height }
    }
    offset += 2 + segmentLength
  }
  return null
}

function parseWebpDimensions(buf) {
  if (buf.length < 30) return null
  const riff = buf.toString('ascii', 0, 4)
  const webp = buf.toString('ascii', 8, 12)
  if (riff !== 'RIFF' || webp !== 'WEBP') return null

  const chunk = buf.toString('ascii', 12, 16)
  if (chunk === 'VP8 ' && buf.length >= 30) {
    const width = buf.readUInt16LE(26) & 0x3fff
    const height = buf.readUInt16LE(28) & 0x3fff
    return { format: 'webp', mimeType: 'image/webp', width, height }
  }
  if (chunk === 'VP8L' && buf.length >= 25) {
    const bits = buf.readUInt32LE(21)
    const width = (bits & 0x3fff) + 1
    const height = ((bits >> 14) & 0x3fff) + 1
    return { format: 'webp', mimeType: 'image/webp', width, height }
  }
  if (chunk === 'VP8X' && buf.length >= 30) {
    const width = 1 + buf.readUIntLE(24, 3)
    const height = 1 + buf.readUIntLE(27, 3)
    return { format: 'webp', mimeType: 'image/webp', width, height }
  }
  return null
}

function decodeAndValidateImageBinary(
  imageDataUrl,
  {
    minBytes = MIN_BYTES,
    maxBytes = MAX_FACE_BYTES,
    minWidth = MIN_WIDTH,
    minHeight = MIN_HEIGHT,
    maxWidth = MAX_WIDTH,
    maxHeight = MAX_HEIGHT,
    minAspectRatio = 0.4,
    maxAspectRatio = 2.5,
  } = {}
) {
  if (typeof imageDataUrl !== 'string' || !imageDataUrl.trim()) {
    throw new BadRequestError(
      'A face image (captured photo or uploaded profile photo) is required',
      null,
      'MISSING_FACE_IMAGE'
    )
  }

  const match = imageDataUrl.trim().match(DATA_URL_RE)
  if (!match) {
    throw new BadRequestError(
      'Image must be a valid base64 data URL (JPEG, PNG, or WebP)',
      null,
      'INVALID_IMAGE_FORMAT'
    )
  }

  const declaredMime =
    match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase()
  const cleanBase64 = match[2].replace(/\s+/g, '')
  const buffer = Buffer.from(cleanBase64, 'base64')

  if (buffer.length < minBytes) {
    throw new BadRequestError(
      `Image file is too small (${buffer.length} bytes). Minimum required is ${minBytes} bytes.`,
      null,
      'IMAGE_QUALITY_FAILED'
    )
  }

  if (buffer.length > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10
    throw new BadRequestError(
      `Image exceeds the ${maxMb}MB maximum size limit.`,
      null,
      'IMAGE_TOO_LARGE'
    )
  }

  const parsed =
    parsePngDimensions(buffer) ||
    parseJpegDimensions(buffer) ||
    parseWebpDimensions(buffer)

  if (!parsed) {
    throw new BadRequestError(
      'Unable to verify valid PNG, JPEG, or WebP image headers.',
      null,
      'CORRUPT_OR_UNSUPPORTED_IMAGE'
    )
  }

  if (parsed.mimeType !== declaredMime) {
    throw new BadRequestError(
      `Image header (${parsed.mimeType}) does not match declared type (${declaredMime}).`,
      null,
      'IMAGE_MIME_MISMATCH'
    )
  }

  if (parsed.width < minWidth || parsed.height < minHeight) {
    throw new BadRequestError(
      `Image resolution (${parsed.width}x${parsed.height}) is too low. Minimum ${minWidth}x${minHeight}px is required for AWS Rekognition.`,
      { width: parsed.width, height: parsed.height },
      'IMAGE_RESOLUTION_TOO_LOW'
    )
  }

  if (parsed.width > maxWidth || parsed.height > maxHeight) {
    throw new BadRequestError(
      `Image resolution (${parsed.width}x${parsed.height}) exceeds ${maxWidth}x${maxHeight}px.`,
      { width: parsed.width, height: parsed.height },
      'IMAGE_RESOLUTION_TOO_HIGH'
    )
  }

  const aspectRatio = Number((parsed.width / parsed.height).toFixed(2))
  if (aspectRatio < minAspectRatio || aspectRatio > maxAspectRatio) {
    throw new BadRequestError(
      `Image aspect ratio (${aspectRatio}) is outside acceptable portrait/landscape bounds (${minAspectRatio}–${maxAspectRatio}).`,
      { aspectRatio },
      'INVALID_ASPECT_RATIO'
    )
  }

  return {
    buffer,
    format: parsed.format,
    mimeType: parsed.mimeType,
    width: parsed.width,
    height: parsed.height,
    aspectRatio,
    sizeBytes: buffer.length,
  }
}

/**
 * Validates a student registration profile photo (JPEG, PNG, or WebP up to 2MB)
 * before uploading to private AWS S3.
 */
export function validateStudentPhoto(imageDataUrl) {
  return decodeAndValidateImageBinary(imageDataUrl, {
    minBytes: MIN_BYTES,
    maxBytes: MAX_PROFILE_PHOTO_BYTES,
    minWidth: 1,
    minHeight: 1,
    maxWidth: MAX_WIDTH,
    maxHeight: MAX_HEIGHT,
    minAspectRatio: 0.2,
    maxAspectRatio: 5,
  })
}

/**
 * Decodes and validates a base64 image data URL for AWS S3 & Rekognition readiness.
 * Checks binary magic bytes, size limits, pixel dimensions, aspect ratio,
 * and optional client-measured lighting/sharpness metrics.
 */
export function validateFaceImage(imageDataUrl, clientQuality = {}) {
  const decoded = decodeAndValidateImageBinary(imageDataUrl, {
    minBytes: MIN_BYTES,
    maxBytes: MAX_FACE_BYTES,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    maxWidth: MAX_WIDTH,
    maxHeight: MAX_HEIGHT,
    minAspectRatio: 0.4,
    maxAspectRatio: 2.5,
  })

  // Validate client-computed lighting/sharpness if supplied
  const brightness =
    clientQuality?.brightness !== undefined ? Number(clientQuality.brightness) : null
  const sharpnessScore =
    clientQuality?.sharpnessScore !== undefined ? Number(clientQuality.sharpnessScore) : null

  if (brightness !== null && !Number.isNaN(brightness)) {
    if (brightness < 35) {
      throw new BadRequestError(
        'Image is too dark for reliable face indexing. Please improve lighting and try again.',
        { brightness },
        'IMAGE_TOO_DARK'
      )
    }
    if (brightness > 238) {
      throw new BadRequestError(
        'Image is overexposed/too bright. Please reduce glare and try again.',
        { brightness },
        'IMAGE_OVEREXPOSED'
      )
    }
  }

  if (sharpnessScore !== null && !Number.isNaN(sharpnessScore) && sharpnessScore < 10) {
    throw new BadRequestError(
      'Image lacks sufficient detail or is too blurry. Please hold still and capture a clear photo.',
      { sharpnessScore },
      'IMAGE_TOO_BLURRY'
    )
  }

  return {
    ...decoded,
    brightness,
    sharpnessScore,
  }
}
