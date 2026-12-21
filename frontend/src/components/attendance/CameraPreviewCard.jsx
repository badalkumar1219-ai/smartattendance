import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Camera,
  VideoOff,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  RefreshCw,
  ScanFace,
  Lock,
} from 'lucide-react'
import clsx from 'clsx'
import { captureAndValidateVideoFrame } from '../../utils/imageQuality'
import { attendanceApi, getStoredToken } from '../../services/api'

const DEFAULT_FACE_BOX = { Left: 0.28, Top: 0.16, Width: 0.44, Height: 0.56 }
const SESSIONS = ['Morning (09:00)', 'Afternoon (02:00)']

function mapMediaError(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return {
        code: 'PERMISSION_DENIED',
        title: 'Camera permission denied',
        message:
          'Please allow camera access in your browser site settings, then click Start Camera to try again.',
      }
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        code: 'NOT_FOUND',
        title: 'No camera detected',
        message:
          'We could not find a connected webcam or camera on this device.',
      }
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        code: 'IN_USE',
        title: 'Camera is busy',
        message:
          'Your camera appears to be used by another app or browser tab. Close it and try again.',
      }
    case 'SecurityError':
      return {
        code: 'INSECURE_CONTEXT',
        title: 'Secure connection required',
        message:
          'Browser camera access requires HTTPS or localhost.',
      }
    default:
      return {
        code: 'UNKNOWN',
        title: 'Unable to activate camera',
        message:
          err?.message || 'An unexpected error occurred while accessing the camera.',
      }
  }
}

export default function CameraPreviewCard({
  enrolledClasses = [],
  todayRecords = [],
  markedToday = false,
  onAttendanceMarked,
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)

  const [isActive, setIsActive] = useState(false)
  const [isRequesting, setIsRequesting] = useState(false)
  const [isMarking, setIsMarking] = useState(false)
  const [autoScan, setAutoScan] = useState(false)
  const [selectedClassId, setSelectedClassId] = useState('')
  const [selectedSession, setSelectedSession] = useState(SESSIONS[0])
  const [permissionStatus, setPermissionStatus] = useState('prompt')
  const [deviceLabel, setDeviceLabel] = useState('')
  const [error, setError] = useState(null)
  const [successRecord, setSuccessRecord] = useState(null)
  const [recognizedFrame, setRecognizedFrame] = useState(null)

  useEffect(() => {
    if (!selectedClassId && enrolledClasses.length > 0) {
      setSelectedClassId(enrolledClasses[0].id)
    }
  }, [enrolledClasses, selectedClassId])

  const isSessionAlreadyMarked =
    todayRecords.length > 0
      ? todayRecords.some(
          (r) =>
            (!selectedClassId || r.classId === selectedClassId) &&
            (!r.session || r.session === selectedSession)
        )
      : markedToday

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.onended = null
        track.stop()
      })
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setIsActive(false)
    setAutoScan(false)
    setDeviceLabel('')
  }, [])

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermissionStatus('unsupported')
      return
    }

    let permStatusObj = null
    let mounted = true

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'camera' })
        .then((status) => {
          if (!mounted) return
          permStatusObj = status
          setPermissionStatus(status.state)
          status.onchange = () => {
            if (!mounted) return
            setPermissionStatus(status.state)
            if (status.state === 'denied') {
              stopStream()
              setError(mapMediaError({ name: 'NotAllowedError' }))
            }
          }
        })
        .catch(() => {})
    }

    return () => {
      mounted = false
      if (permStatusObj) permStatusObj.onchange = null
      stopStream()
    }
  }, [stopStream])

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermissionStatus('unsupported')
      setError({
        code: 'UNSUPPORTED',
        title: 'Camera API unavailable',
        message:
          'Your browser does not support MediaDevices camera access, or this page is not served over HTTPS/localhost.',
      })
      return
    }

    stopStream()
    setIsRequesting(true)
    setError(null)
    setSuccessRecord(null)
    setRecognizedFrame(null)

    try {
      let mediaStream
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        })
      } catch (constraintErr) {
        if (constraintErr?.name === 'OverconstrainedError') {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          })
        } else {
          throw constraintErr
        }
      }

      streamRef.current = mediaStream
      const [videoTrack] = mediaStream.getVideoTracks()
      if (videoTrack) {
        setDeviceLabel(videoTrack.label || 'Default Camera')
        videoTrack.onended = () => {
          stopStream()
        }
      }

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream
        await videoRef.current.play().catch(() => {})
      }

      setPermissionStatus('granted')
      setIsActive(true)
    } catch (err) {
      const mapped = mapMediaError(err)
      if (mapped.code === 'PERMISSION_DENIED') {
        setPermissionStatus('denied')
      }
      setError(mapped)
      stopStream()
    } finally {
      setIsRequesting(false)
    }
  }, [stopStream])

  const handleCaptureAndMark = useCallback(async () => {
    if (!isActive || isMarking) return
    setError(null)

    if (isSessionAlreadyMarked) {
      setAutoScan(false)
      setError({
        code: 'DUPLICATE_DAILY_ATTENDANCE',
        title: 'Already marked for this session',
        message: `Attendance has already been recorded for ${selectedSession} today.`,
      })
      return
    }

    if (!getStoredToken()) {
      setAutoScan(false)
      setError({
        code: 'AUTH_REQUIRED',
        title: 'Backend session required',
        message: 'Please sign in with an active backend session to verify and save attendance.',
      })
      return
    }

    const capture = captureAndValidateVideoFrame(videoRef.current)
    if (!capture.ok) {
      setError({
        code: 'IMAGE_QUALITY_FAILED',
        title: autoScan ? 'Auto-Scan waiting for clearer frame' : 'Image quality check failed',
        message: capture.issues.join(' '),
      })
      return
    }

    setIsMarking(true)
    try {
      const res = await attendanceApi.markByFace({
        classId: selectedClassId || undefined,
        session: selectedSession,
        imageDataUrl: capture.dataUrl,
        qualityMetrics: capture.metrics,
      })
      const record = res.data
      const box = record.awsMetadata?.boundingBox || DEFAULT_FACE_BOX
      setRecognizedFrame({
        dataUrl: capture.dataUrl,
        boundingBox: box,
        studentName: record.studentName,
        rollNo: record.rollNo,
        confidence: record.confidence,
      })
      setSuccessRecord(record)
      stopStream()
      if (onAttendanceMarked) {
        onAttendanceMarked(record)
      }
    } catch (err) {
      const fatalCodes = new Set([
        'AWS_REKOGNITION_DISABLED',
        'DEMO_MODE_AWS_DISABLED',
        'DUPLICATE_DAILY_ATTENDANCE',
        'AWS_CREDENTIALS_UNAVAILABLE',
        'AWS_ACCESS_DENIED',
        'AWS_REKOGNITION_COLLECTION_NOT_FOUND',
        'INVALID_TOKEN',
        'TOKEN_EXPIRED',
        'TOKEN_REVOKED',
      ])
      if (fatalCodes.has(err.code)) {
        setAutoScan(false)
      }
      setError({
        code: err.code || 'FACE_MARK_FAILED',
        title:
          err.code === 'UNKNOWN_FACE'
            ? 'Face not recognized'
            : err.code === 'DUPLICATE_DAILY_ATTENDANCE'
              ? 'Duplicate attendance prevented'
              : 'Unable to mark attendance',
        message: err.message || 'Face recognition verification failed. Attendance was not marked.',
      })
    } finally {
      setIsMarking(false)
    }
  }, [
    autoScan,
    isActive,
    isMarking,
    isSessionAlreadyMarked,
    onAttendanceMarked,
    selectedClassId,
    selectedSession,
    stopStream,
  ])

  useEffect(() => {
    if (!autoScan || !isActive || isMarking || isSessionAlreadyMarked) return
    const initialTimer = setTimeout(() => {
      handleCaptureAndMark()
    }, 350)
    const intervalTimer = setInterval(() => {
      handleCaptureAndMark()
    }, 2500)
    return () => {
      clearTimeout(initialTimer)
      clearInterval(intervalTimer)
    }
  }, [autoScan, handleCaptureAndMark, isActive, isMarking, isSessionAlreadyMarked])

  const statusBadge = () => {
    if (recognizedFrame || successRecord || isSessionAlreadyMarked) {
      return (
        <span className="badge-green text-[11px]">
          <CheckCircle2 size={11} />
          Marked ({selectedSession.split(' ')[0]})
        </span>
      )
    }
    if (isActive) {
      return (
        <span className="badge-green text-[11px]">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
          {autoScan ? 'Live Auto-Scan' : 'Live Preview'}
        </span>
      )
    }
    if (permissionStatus === 'denied') {
      return (
        <span className="badge-red text-[11px]">
          <ShieldAlert size={11} />
          Permission Denied
        </span>
      )
    }
    return <span className="badge-gray text-[11px]">Camera Off</span>
  }

  const boxStyle = recognizedFrame?.boundingBox
    ? {
        left: `${Math.max(0, Math.min(85, recognizedFrame.boundingBox.Left * 100))}%`,
        top: `${Math.max(0, Math.min(85, recognizedFrame.boundingBox.Top * 100))}%`,
        width: `${Math.max(12, Math.min(100, recognizedFrame.boundingBox.Width * 100))}%`,
        height: `${Math.max(12, Math.min(100, recognizedFrame.boundingBox.Height * 100))}%`,
      }
    : null

  return (
    <div className="card p-4 sm:p-5 flex flex-col">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">
            Face Recognition Attendance Camera
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Verify your registered face via AWS Rekognition and mark attendance for the selected session
          </p>
        </div>
        {statusBadge()}
      </div>

      {/* Class & Session Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        {enrolledClasses.length > 0 && (
          <div>
            <label htmlFor="att-class-select" className="block text-[11px] font-medium text-gray-500 mb-1">
              Session Class
            </label>
            <select
              id="att-class-select"
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value)
                setRecognizedFrame(null)
                setSuccessRecord(null)
                setError(null)
              }}
              disabled={isMarking}
              className="input py-2 text-xs"
            >
              {enrolledClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name} (Sec {c.section})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="att-session-select" className="block text-[11px] font-medium text-gray-500 mb-1">
            Session Slot
          </label>
          <select
            id="att-session-select"
            value={selectedSession}
            onChange={(e) => {
              setSelectedSession(e.target.value)
              setRecognizedFrame(null)
              setSuccessRecord(null)
              setError(null)
            }}
            disabled={isMarking}
            className="input py-2 text-xs"
          >
            {SESSIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Responsive Live Video Preview + Green Bounding Box Overlay */}
      <div className="relative w-full aspect-video rounded-xl bg-gray-900 overflow-hidden border border-gray-200 mb-4">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={clsx(
            'w-full h-full object-cover scale-x-[-1] transition-opacity duration-300',
            isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
          )}
        />

        {recognizedFrame && !isActive && (
          <div className="absolute inset-0">
            <img
              src={recognizedFrame.dataUrl}
              alt={`${recognizedFrame.studentName} verified face`}
              className="w-full h-full object-cover"
            />
            {boxStyle && (
              <div
                style={boxStyle}
                className="absolute border-2 border-green-400 rounded-lg shadow-[0_0_16px_rgba(74,222,128,0.65)] pointer-events-none"
              >
                <div className="absolute -top-7 left-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-green-600 text-white text-[11px] font-semibold whitespace-nowrap shadow">
                  <CheckCircle2 size={11} />
                  <span>{recognizedFrame.studentName}</span>
                  <span className="font-mono opacity-90">({recognizedFrame.rollNo})</span>
                  {recognizedFrame.confidence != null && (
                    <span className="opacity-90">· {recognizedFrame.confidence}%</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {!isActive && !recognizedFrame && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
            {isRequesting ? (
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full border-4 border-primary-400 border-t-transparent animate-spin" />
                <p className="text-xs sm:text-sm font-medium text-blue-300">
                  Requesting camera permission…
                </p>
              </div>
            ) : isSessionAlreadyMarked ? (
              <div className="flex flex-col items-center gap-2 max-w-xs">
                <div className="w-12 h-12 rounded-full bg-green-900/60 border border-green-500/40 flex items-center justify-center text-green-400">
                  <Lock size={22} />
                </div>
                <p className="text-xs sm:text-sm font-medium text-green-300">
                  Attendance recorded for {selectedSession}
                </p>
                <p className="text-[11px] text-gray-400">
                  Duplicate attendance for the same session is automatically prevented.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 max-w-xs">
                <div className="w-12 h-12 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-gray-400">
                  {error ? <VideoOff size={22} className="text-red-400" /> : <Camera size={22} />}
                </div>
                <p className="text-xs sm:text-sm font-medium text-gray-200">
                  {error ? error.title : 'Camera is currently inactive'}
                </p>
                <p className="text-[11px] text-gray-400">
                  Click <span className="text-gray-200 font-medium">Start Camera</span> to preview your video and mark attendance.
                </p>
              </div>
            )}
          </div>
        )}

        {isActive && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-sm text-[11px] text-white font-medium truncate max-w-[75%]">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse flex-shrink-0" />
              <span className="truncate">{deviceLabel || 'Webcam Active'}</span>
            </span>
          </div>
        )}
      </div>

      {/* Success Message */}
      {successRecord && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-green-50 border border-green-200 text-green-800"
        >
          <CheckCircle2 size={17} className="flex-shrink-0 mt-0.5 text-green-600" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold">Attendance Marked Successfully</p>
            <p className="text-green-700 mt-0.5">
              {successRecord.studentName} ({successRecord.rollNo}) · {successRecord.date} at{' '}
              {successRecord.time} · {successRecord.session} · Status:{' '}
              <span className="uppercase font-semibold">{successRecord.status}</span>
            </p>
          </div>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700"
        >
          <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold">{error.title}</p>
            <p className="text-red-600 mt-0.5">{error.message}</p>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-2.5 mt-auto">
        {!isActive ? (
          <button
            type="button"
            onClick={startCamera}
            disabled={isRequesting || isSessionAlreadyMarked}
            className="btn-primary flex-1 text-xs sm:text-sm py-2.5"
          >
            {error ? <RefreshCw size={15} /> : <Camera size={15} />}
            {isRequesting
              ? 'Requesting Access…'
              : isSessionAlreadyMarked
                ? 'Marked for Session'
                : error
                  ? 'Retry Start Camera'
                  : 'Start Camera'}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleCaptureAndMark}
              disabled={isMarking || isSessionAlreadyMarked}
              className="btn-primary flex-1 text-xs sm:text-sm py-2.5"
            >
              <ScanFace size={16} />
              {isMarking ? 'Verifying Face…' : 'Capture & Mark Attendance'}
            </button>
            <button
              type="button"
              onClick={() => setAutoScan((v) => !v)}
              disabled={isSessionAlreadyMarked}
              className={clsx(
                'btn-secondary text-xs sm:text-sm py-2.5',
                autoScan && 'bg-green-50 text-green-700 border-green-300'
              )}
            >
              {autoScan ? 'Auto-Scan On' : 'Auto-Scan'}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={stopStream}
          disabled={!isActive || isMarking}
          className="btn-secondary text-xs sm:text-sm py-2.5 text-red-600 border-red-200 hover:bg-red-50 disabled:text-gray-400 disabled:border-gray-200 disabled:hover:bg-white"
        >
          <VideoOff size={15} />
          Stop Camera
        </button>
      </div>
    </div>
  )
}
