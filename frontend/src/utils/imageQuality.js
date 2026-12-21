const MIN_WIDTH = 200
const MIN_HEIGHT = 200
const MIN_BRIGHTNESS = 20
const MAX_BRIGHTNESS = 242
const MIN_SHARPNESS = 3
const MAX_BYTES = 5 * 1024 * 1024

/**
 * Computes average luminance and edge-gradient sharpness from RGBA ImageData.
 */
function computePixelMetrics(imageData) {
  const { data, width, height } = imageData
  const totalPixels = width * height
  const step = Math.max(1, Math.floor(Math.sqrt(totalPixels / 15000)))

  let lumSum = 0
  let count = 0
  let edgeSum = 0
  let edgeCount = 0

  const lumAt = (idx) =>
    0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]

  for (let y = 0; y < height - 1; y += step) {
    for (let x = 0; x < width - 1; x += step) {
      const idx = (y * width + x) * 4
      const rightIdx = (y * width + (x + 1)) * 4
      const downIdx = ((y + 1) * width + x) * 4

      const l = lumAt(idx)
      const lr = lumAt(rightIdx)
      const ld = lumAt(downIdx)

      lumSum += l
      count += 1
      edgeSum += Math.abs(l - lr) + Math.abs(l - ld)
      edgeCount += 1
    }
  }

  const brightness = count > 0 ? Math.round(lumSum / count) : 0
  const sharpnessScore = edgeCount > 0 ? Number((edgeSum / edgeCount).toFixed(1)) : 0
  return { brightness, sharpnessScore }
}

function evaluateMetrics({ width, height, brightness, sharpnessScore, sizeBytes }) {
  const issues = []

  if (width < MIN_WIDTH || height < MIN_HEIGHT) {
    issues.push(
      `Resolution (${width}x${height}) is too low. Minimum ${MIN_WIDTH}x${MIN_HEIGHT}px is required.`
    )
  }
  const aspectRatio = height > 0 ? width / height : 0
  if (aspectRatio < 0.4 || aspectRatio > 2.5) {
    issues.push('Image aspect ratio is out of range for face capture.')
  }
  if (brightness < MIN_BRIGHTNESS) {
    issues.push('Image is too dark. Please move to a brighter area.')
  } else if (brightness > MAX_BRIGHTNESS) {
    issues.push('Image is overexposed. Reduce direct glare behind or in front of you.')
  }
  if (sharpnessScore < MIN_SHARPNESS) {
    issues.push('Image appears blank or too blurry. Hold steady and try again.')
  }
  if (sizeBytes > MAX_BYTES) {
    issues.push('Image exceeds the 5MB maximum size limit.')
  }

  return {
    ok: issues.length === 0,
    issues,
    checks: {
      resolutionOk: width >= MIN_WIDTH && height >= MIN_HEIGHT,
      lightingOk: brightness >= MIN_BRIGHTNESS && brightness <= MAX_BRIGHTNESS,
      sharpnessOk: sharpnessScore >= MIN_SHARPNESS,
    },
  }
}

function estimateBase64Bytes(dataUrl) {
  const comma = dataUrl.indexOf(',')
  if (comma === -1) return 0
  const b64 = dataUrl.slice(comma + 1)
  return Math.floor((b64.length * 3) / 4)
}

/**
 * Captures a frame from a live HTMLVideoElement and validates image quality.
 */
export function captureAndValidateVideoFrame(videoEl) {
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
    return {
      ok: false,
      issues: ['Camera video stream is not ready yet.'],
      dataUrl: '',
      metrics: null,
    }
  }

  const canvas = document.createElement('canvas')
  canvas.width = videoEl.videoWidth
  canvas.height = videoEl.videoHeight
  const ctx = canvas.getContext('2d')
  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height)

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { brightness, sharpnessScore } = computePixelMetrics(imageData)
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
  const sizeBytes = estimateBase64Bytes(dataUrl)

  const metrics = {
    width: canvas.width,
    height: canvas.height,
    brightness,
    sharpnessScore,
    sizeBytes,
  }
  const evaluation = evaluateMetrics(metrics)

  return {
    ...evaluation,
    dataUrl,
    metrics,
  }
}

/**
 * Loads an image data URL (or File) into an offscreen canvas and validates quality.
 */
export function validateImageDataUrlQuality(source) {
  return new Promise((resolve) => {
    const loadSrc = (dataUrl) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0)

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const { brightness, sharpnessScore } = computePixelMetrics(imageData)
        const sizeBytes = estimateBase64Bytes(dataUrl)

        const metrics = {
          width: canvas.width,
          height: canvas.height,
          brightness,
          sharpnessScore,
          sizeBytes,
        }
        const evaluation = evaluateMetrics(metrics)
        resolve({ ...evaluation, dataUrl, metrics })
      }
      img.onerror = () => {
        resolve({
          ok: false,
          issues: ['Could not decode the selected image file.'],
          dataUrl: '',
          metrics: null,
        })
      }
      img.src = dataUrl
    }

    if (source instanceof File) {
      if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(source.type)) {
        resolve({
          ok: false,
          issues: ['Only PNG, JPG, and WebP images are supported.'],
          dataUrl: '',
          metrics: null,
        })
        return
      }
      const reader = new FileReader()
      reader.onload = () => loadSrc(String(reader.result || ''))
      reader.onerror = () =>
        resolve({
          ok: false,
          issues: ['Failed to read the selected file.'],
          dataUrl: '',
          metrics: null,
        })
      reader.readAsDataURL(source)
    } else if (typeof source === 'string' && source.trim()) {
      loadSrc(source)
    } else {
      resolve({
        ok: false,
        issues: ['No image was provided.'],
        dataUrl: '',
        metrics: null,
      })
    }
  })
}
