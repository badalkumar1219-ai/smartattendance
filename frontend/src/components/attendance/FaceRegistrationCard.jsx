import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Camera,
  Upload,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  VideoOff,
  RefreshCw,
  UserCheck,
  Database,
  Lock,
} from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '../../context/AuthContext'
import { studentsApi, getStoredToken } from '../../services/api'
import {
  captureAndValidateVideoFrame,
  validateImageDataUrlQuality,
} from '../../utils/imageQuality'

export default function FaceRegistrationCard() {
  const { user, updateUser } = useAuth()

  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const fileInputRef = useRef(null)

  const [statusData, setStatusData] = useState(null)
  const [loadingStatus, setLoadingStatus] = useState(true)

  const [mode, setMode] = useState('camera') // 'camera' | 'profile' | 'upload'
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraBusy, setCameraBusy] = useState(false)

  const [candidateImage, setCandidateImage] = useState('')
  const [qualityResult, setQualityResult] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        t.onended = null
        t.stop()
      })
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  const fetchFaceStatus = useCallback(async () => {
    if (!getStoredToken()) {
      setStatusData({
        registered: Boolean(user?.faceRegistered),
        status: user?.faceRegistered ? 'pending_aws_indexing' : 'not_registered',
        studentId: user?.id,
        rollNo: user?.rollNo,
        hasProfilePhoto: Boolean(user?.profilePhoto),
        faceRecord: null,
      })
      setLoadingStatus(false)
      return
    }

    setLoadingStatus(true)
    try {
      const res = await studentsApi.getMyFaceStatus()
      setStatusData(res.data)
    } catch (err) {
      setError(err.message || 'Unable to check face registration status.')
    } finally {
      setLoadingStatus(false)
    }
  }, [user?.faceRegistered, user?.id, user?.profilePhoto, user?.rollNo])

  useEffect(() => {
    fetchFaceStatus()
    return () => stopCamera()
  }, [fetchFaceStatus, stopCamera])

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera API is unavailable in this browser or requires HTTPS/localhost.')
      return
    }
    stopCamera()
    setError('')
    setSuccessMsg('')
    setCandidateImage('')
    setQualityResult(null)
    setCameraBusy(true)

    try {
      let stream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
      } catch (err) {
        if (err?.name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        } else {
          throw err
        }
      }

      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setCameraActive(true)
    } catch (err) {
      const msg =
        err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
          ? 'Camera permission denied. Allow camera access in browser settings or upload/use your profile photo.'
          : err?.message || 'Could not start camera.'
      setError(msg)
      stopCamera()
    } finally {
      setCameraBusy(false)
    }
  }

  const handleCaptureFrame = () => {
    setError('')
    setSuccessMsg('')
    const result = captureAndValidateVideoFrame(videoRef.current)
    setCandidateImage(result.dataUrl)
    setQualityResult(result)
    stopCamera()
  }

  const handleUseProfilePhoto = async () => {
    stopCamera()
    setMode('profile')
    setError('')
    setSuccessMsg('')

    if (!user?.profilePhoto) {
      setCandidateImage('')
      setQualityResult(null)
      setError('No uploaded profile photo is attached to your account yet.')
      return
    }

    const result = await validateImageDataUrlQuality(user.profilePhoto)
    setCandidateImage(result.dataUrl)
    setQualityResult(result)
  }

  const handleUploadFile = async (file) => {
    if (!file) return
    stopCamera()
    setMode('upload')
    setError('')
    setSuccessMsg('')

    const result = await validateImageDataUrlQuality(file)
    setCandidateImage(result.dataUrl)
    setQualityResult(result)
  }

  const handleSubmitRegistration = async () => {
    if (statusData?.registered) {
      setError('Face is already registered for your student ID. Duplicate registration is blocked.')
      return
    }
    if (!candidateImage || !qualityResult?.ok) {
      setError('Please provide a photo that passes all image quality checks.')
      return
    }
    if (!getStoredToken()) {
      setError('Active backend session required to register face data.')
      return
    }

    setSubmitting(true)
    setError('')
    setSuccessMsg('')

    try {
      const res = await studentsApi.registerMyFace({
        imageDataUrl: candidateImage,
        useProfilePhoto: mode === 'profile',
        source: mode === 'camera' ? 'camera' : mode === 'profile' ? 'profile_photo' : 'upload',
        qualityMetrics: qualityResult.metrics,
      })

      const record = res.data.faceRecord
      setStatusData({
        registered: true,
        status: record.indexingStatus,
        studentId: record.studentId,
        rollNo: record.rollNo,
        hasProfilePhoto: true,
        faceRecord: record,
      })
      updateUser({
        faceRegistered: true,
        s3ImageKey: record.s3Key,
        profilePhoto: user?.profilePhoto || candidateImage,
      })
      setSuccessMsg('Face image validated, associated with your Student ID, and staged securely for AWS S3 & Rekognition.')
      setCandidateImage('')
      setQualityResult(null)
    } catch (err) {
      setError(err.message || 'Face registration failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const isRegistered = Boolean(statusData?.registered)
  const record = statusData?.faceRecord

  return (
    <div className="card p-5 space-y-5">
      {/* Header + Status Badge */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            <ShieldCheck size={17} className="text-primary-600" />
            Student Face Registration
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Register one verified face image associated with Student ID{' '}
            <span className="font-mono font-semibold text-gray-700">{user?.rollNo || '—'}</span>
          </p>
        </div>

        {loadingStatus ? (
          <span className="badge-gray text-[11px]">Checking status…</span>
        ) : isRegistered ? (
          <span className="badge-green text-[11px]">
            <CheckCircle2 size={12} />
            {record?.indexingStatus === 'indexed'
              ? 'Registered · AWS Indexed'
              : 'Registered · Staged for AWS'}
          </span>
        ) : (
          <span className="badge-yellow text-[11px]">Not Registered</span>
        )}
      </div>

      {/* Already Registered View (Duplicate Prevention) */}
      {isRegistered ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-green-50 border border-green-200 flex items-start gap-3">
            <Lock size={17} className="text-green-700 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-green-800 space-y-1">
              <p className="font-semibold">
                Face registration complete — duplicate registrations are locked
              </p>
              <p className="text-green-700">
                Your face record is permanently linked to{' '}
                <span className="font-mono font-semibold">{statusData?.rollNo || user?.rollNo}</span>{' '}
                and staged securely for AWS S3 and Rekognition indexing. Contact an administrator if a reset is required.
              </p>
            </div>
          </div>

          {record && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-gray-50 rounded-xl p-4 border border-gray-100 text-xs">
              <div>
                <p className="text-gray-400">Student ID</p>
                <p className="font-mono font-semibold text-gray-800 mt-0.5">{record.rollNo}</p>
              </div>
              <div>
                <p className="text-gray-400">Capture Source</p>
                <p className="font-semibold text-gray-800 capitalize mt-0.5">
                  {String(record.source || 'camera').replace('_', ' ')}
                </p>
              </div>
              <div>
                <p className="text-gray-400">Quality Verified</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {record.quality?.width}×{record.quality?.height}px ({record.quality?.format?.toUpperCase()})
                </p>
              </div>
              <div>
                <p className="text-gray-400">S3 Target Key</p>
                <p className="font-mono text-[11px] text-gray-700 truncate mt-0.5" title={record.s3Key}>
                  {record.s3Key}
                </p>
              </div>
              <div>
                <p className="text-gray-400">Rekognition Collection</p>
                <p className="font-mono text-[11px] text-gray-700 truncate mt-0.5">
                  {record.collectionId}
                </p>
              </div>
              <div>
                <p className="text-gray-400">Encryption & Status</p>
                <p className="font-semibold text-gray-800 mt-0.5 flex items-center gap-1">
                  <Database size={12} className="text-primary-600" />
                  {record.serverSideEncryption} · {record.indexingStatus === 'indexed' ? 'Indexed' : 'Staged'}
                </p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Source Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('camera')
                setError('')
              }}
              className={clsx(
                'flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold border transition-all',
                mode === 'camera'
                  ? 'bg-primary-50 border-primary-300 text-primary-700'
                  : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
              )}
            >
              <Camera size={14} /> Capture Camera
            </button>

            <button
              type="button"
              onClick={handleUseProfilePhoto}
              className={clsx(
                'flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold border transition-all',
                mode === 'profile'
                  ? 'bg-primary-50 border-primary-300 text-primary-700'
                  : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
              )}
            >
              <UserCheck size={14} /> Use Profile Photo
            </button>

            <button
              type="button"
              onClick={() => {
                stopCamera()
                setMode('upload')
                fileInputRef.current?.click()
              }}
              className={clsx(
                'flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold border transition-all',
                mode === 'upload'
                  ? 'bg-primary-50 border-primary-300 text-primary-700'
                  : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
              )}
            >
              <Upload size={14} /> Upload Photo
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleUploadFile(e.target.files?.[0])}
            />
          </div>

          {/* Preview / Capture Area */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="relative w-full aspect-video rounded-xl bg-gray-900 overflow-hidden border border-gray-200">
              {mode === 'camera' && !candidateImage ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={clsx(
                      'w-full h-full object-cover scale-x-[-1]',
                      cameraActive ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {!cameraActive && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                      <Camera size={26} className="text-gray-400 mb-2" />
                      <p className="text-xs text-gray-300 font-medium">
                        {cameraBusy ? 'Requesting camera…' : 'Start camera to capture your face'}
                      </p>
                    </div>
                  )}
                </>
              ) : candidateImage ? (
                <img
                  src={candidateImage}
                  alt="Face registration preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                  <Upload size={24} className="text-gray-400 mb-2" />
                  <p className="text-xs text-gray-300">
                    {mode === 'profile'
                      ? 'Select "Use Profile Photo" to validate your uploaded photo'
                      : 'Choose a clear front-facing photo (PNG, JPG, WebP)'}
                  </p>
                </div>
              )}
            </div>

            {/* Quality Checks & Controls */}
            <div className="space-y-3">
              {mode === 'camera' && !candidateImage && (
                <div className="flex flex-wrap gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={startCamera}
                      disabled={cameraBusy}
                      className="btn-primary text-xs flex-1"
                    >
                      <Camera size={14} /> {cameraBusy ? 'Starting…' : 'Start Camera'}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleCaptureFrame}
                        className="btn-primary text-xs flex-1"
                      >
                        <Camera size={14} /> Capture Photo
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="btn-secondary text-xs text-red-600"
                      >
                        <VideoOff size={14} /> Stop
                      </button>
                    </>
                  )}
                </div>
              )}

              {candidateImage && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-700">
                    Image Quality Analysis
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCandidateImage('')
                      setQualityResult(null)
                      if (mode === 'camera') startCamera()
                      if (mode === 'upload') fileInputRef.current?.click()
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
                  >
                    <RefreshCw size={12} /> Retake / Replace
                  </button>
                </div>
              )}

              {qualityResult?.metrics && (
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-2 text-xs">
                  {[
                    {
                      label: `Resolution (${qualityResult.metrics.width}×${qualityResult.metrics.height}px)`,
                      passed: qualityResult.checks?.resolutionOk,
                    },
                    {
                      label: `Lighting (brightness ${qualityResult.metrics.brightness}/255)`,
                      passed: qualityResult.checks?.lightingOk,
                    },
                    {
                      label: `Clarity & Sharpness (score ${qualityResult.metrics.sharpnessScore})`,
                      passed: qualityResult.checks?.sharpnessOk,
                    },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between gap-2">
                      <span className="text-gray-600">{item.label}</span>
                      <span
                        className={clsx(
                          'font-semibold',
                          item.passed ? 'text-green-600' : 'text-red-600'
                        )}
                      >
                        {item.passed ? 'Pass' : 'Fail'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {qualityResult && !qualityResult.ok && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 space-y-1">
                  {qualityResult.issues.map((issue, i) => (
                    <p key={i} className="flex items-start gap-1.5">
                      <AlertCircle size={13} className="flex-shrink-0 mt-0.5" />
                      <span>{issue}</span>
                    </p>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleSubmitRegistration}
                disabled={submitting || !candidateImage || !qualityResult?.ok}
                className="btn-primary w-full text-xs py-2.5"
              >
                <ShieldCheck size={15} />
                {submitting ? 'Staging Securely…' : 'Register Face for AWS Rekognition'}
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          <AlertCircle size={15} className="flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-700">
          <CheckCircle2 size={15} className="flex-shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  )
}
