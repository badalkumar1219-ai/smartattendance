import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Camera, CheckCircle2, Save, RefreshCw, AlertCircle, VideoOff, ScanFace } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Badge from '../../components/common/Badge'
import Avatar from '../../components/common/Avatar'
import { teachersApi, attendanceApi, getStoredToken } from '../../services/api'
import { captureAndValidateVideoFrame } from '../../utils/imageQuality'

export default function TeacherAttendance() {
  const [searchParams] = useSearchParams()
  const initialClassId = searchParams.get('classId') || ''

  const [classes, setClasses] = useState([])
  const [selectedClass, setSelectedClass] = useState(initialClassId)
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [session, setSession] = useState('Morning (09:00)')
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [scannerOpen, setScannerOpen] = useState(false)
  const [cameraActive, setCameraActive] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [matchedOverlay, setMatchedOverlay] = useState(null)
  const videoRef = useRef(null)
  const streamRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    async function loadClasses() {
      if (!getStoredToken()) {
        setLoading(false)
        return
      }
      try {
        const res = await teachersApi.getMyClasses()
        const list = res.data || []
        if (!cancelled) {
          setClasses(list)
          if (!selectedClass && list.length > 0) {
            setSelectedClass(list[0].id)
          }
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Unable to load classes.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadClasses()
    return () => {
      cancelled = true
    }
  }, [selectedClass])

  const loadRoster = useCallback(async () => {
    if (!selectedClass || !getStoredToken()) return
    setError('')
    setSaved(false)
    try {
      const [rosterRes, attRes] = await Promise.all([
        teachersApi.getClassStudents(selectedClass),
        attendanceApi.list({ classId: selectedClass, date, limit: 100 }),
      ])
      const students = rosterRes.data?.students || []
      const existing = attRes.data || []

      setRecords(
        students.map((st) => {
          const match = existing.find((r) => r.studentId === st.id && r.session === session)
          return {
            studentId: st.id,
            rollNo: st.rollNo,
            name: st.name,
            profilePhoto: st.profilePhoto,
            status: match ? match.status : 'present',
            time: match ? match.time : '—',
            method: match ? match.method : 'Manual',
            confidence: match?.confidence ?? null,
          }
        })
      )
    } catch (err) {
      setError(err.message || 'Unable to load class roster.')
    }
  }, [selectedClass, date, session])

  useEffect(() => {
    loadRoster()
  }, [loadRoster])

  const toggleStatus = (studentId) => {
    setRecords((prev) =>
      prev.map((r) =>
        r.studentId === studentId
          ? {
              ...r,
              status:
                r.status === 'present'
                  ? 'absent'
                  : r.status === 'absent'
                    ? 'late'
                    : 'present',
            }
          : r
      )
    )
    setSaved(false)
    setNotice('')
  }

  const handleSave = async () => {
    if (!selectedClass || records.length === 0) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await attendanceApi.bulkMark({
        classId: selectedClass,
        date,
        session,
        records: records.map((r) => ({
          studentId: r.studentId,
          status: r.status,
          method: 'Manual',
        })),
      })
      setSaved(true)
      setNotice(`Saved ${records.length} attendance records for ${date}.`)
      await loadRoster()
      setSaved(true)
    } catch (err) {
      setError(err.message || 'Failed to save attendance.')
    } finally {
      setSaving(false)
    }
  }

  const stopScannerCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => () => stopScannerCamera(), [stopScannerCamera])

  const handleAiScanAll = async () => {
    setError('')
    setNotice('')
    setMatchedOverlay(null)
    if (!scannerOpen) {
      setScannerOpen(true)
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera API is unavailable in this browser or requires HTTPS/localhost.')
      return
    }
    stopScannerCamera()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setCameraActive(true)
    } catch (err) {
      setError(err?.message || 'Unable to access camera for AI face scan.')
    }
  }

  const handleScanStudentFrame = async () => {
    if (!cameraActive || scanning || !selectedClass) return
    setError('')
    setNotice('')
    const capture = captureAndValidateVideoFrame(videoRef.current)
    if (!capture.ok) {
      setError(capture.issues.join(' '))
      return
    }
    setScanning(true)
    try {
      const res = await attendanceApi.markByFace({
        classId: selectedClass,
        date,
        session,
        imageDataUrl: capture.dataUrl,
        qualityMetrics: capture.metrics,
      })
      const rec = res.data
      setMatchedOverlay({
        dataUrl: capture.dataUrl,
        boundingBox: rec.awsMetadata?.boundingBox || { Left: 0.28, Top: 0.16, Width: 0.44, Height: 0.56 },
        studentName: rec.studentName,
        rollNo: rec.rollNo,
        confidence: rec.confidence,
      })
      setNotice(`Marked ${rec.studentName} (${rec.rollNo}) present for ${session} at ${rec.time}.`)
      await loadRoster()
    } catch (err) {
      setError(err.message || 'Face recognition did not match any registered student.')
    } finally {
      setScanning(false)
    }
  }

  const present = records.filter((r) => r.status === 'present').length
  const absent = records.filter((r) => r.status === 'absent').length
  const late = records.filter((r) => r.status === 'late').length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Take Attendance"
        subtitle="Mark manual attendance for your class and persist to backend database"
        action={
          <button
            onClick={handleSave}
            disabled={saving || records.length === 0}
            className={`btn gap-1.5 text-sm ${saved ? 'btn-secondary text-green-600' : 'btn-primary'}`}
          >
            {saving ? (
              'Saving…'
            ) : saved ? (
              <>
                <CheckCircle2 size={15} /> Saved
              </>
            ) : (
              <>
                <Save size={15} /> Save Attendance
              </>
            )}
          </button>
        }
      />

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle size={15} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-700 flex items-center gap-2">
          <CheckCircle2 size={15} className="flex-shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {scannerOpen && (
        <div className="card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">
                AWS Rekognition Live Class Scanner
              </h3>
              <p className="text-xs text-gray-500">
                Captures a frame and matches student faces against collection smart-attendance-students
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                stopScannerCamera()
                setScannerOpen(false)
                setMatchedOverlay(null)
              }}
              className="btn-secondary text-xs"
            >
              <VideoOff size={14} /> Close Scanner
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="relative aspect-video rounded-xl bg-gray-900 overflow-hidden border border-gray-200">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover scale-x-[-1] ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
              />
              {matchedOverlay && (
                <div className="absolute inset-0">
                  <img
                    src={matchedOverlay.dataUrl}
                    alt={`${matchedOverlay.studentName} match`}
                    className="w-full h-full object-cover"
                  />
                  <div
                    style={{
                      left: `${Math.max(0, Math.min(85, matchedOverlay.boundingBox.Left * 100))}%`,
                      top: `${Math.max(0, Math.min(85, matchedOverlay.boundingBox.Top * 100))}%`,
                      width: `${Math.max(12, Math.min(100, matchedOverlay.boundingBox.Width * 100))}%`,
                      height: `${Math.max(12, Math.min(100, matchedOverlay.boundingBox.Height * 100))}%`,
                    }}
                    className="absolute border-2 border-green-400 rounded-lg pointer-events-none"
                  >
                    <span className="absolute -top-7 left-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-600 text-white text-[11px] font-semibold whitespace-nowrap">
                      {matchedOverlay.studentName} ({matchedOverlay.rollNo})
                    </span>
                  </div>
                </div>
              )}
            </div>
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleScanStudentFrame}
                disabled={!cameraActive || scanning}
                className="btn-primary w-full text-xs py-2.5 gap-1.5"
              >
                <ScanFace size={15} />
                {scanning ? 'Matching via AWS Rekognition…' : 'Capture & Match Face'}
              </button>
              {matchedOverlay && (
                <button
                  type="button"
                  onClick={() => setMatchedOverlay(null)}
                  className="btn-secondary w-full text-xs"
                >
                  Scan Next Student
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Class selector */}
      <div className="card p-4 flex flex-wrap gap-3 items-center">
        <div className="flex-1 min-w-48">
          <label className="block text-xs font-medium text-gray-500 mb-1">Select Class</label>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="input text-sm"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code}) — Section {c.section}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 min-w-36">
          <label className="block text-xs font-medium text-gray-500 mb-1">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input text-sm"
          />
        </div>
        <div className="flex-1 min-w-36">
          <label className="block text-xs font-medium text-gray-500 mb-1">Session</label>
          <select
            value={session}
            onChange={(e) => setSession(e.target.value)}
            className="input text-sm"
          >
            <option>Morning (09:00)</option>
            <option>Afternoon (02:00)</option>
          </select>
        </div>
        <div className="flex gap-2 items-end pb-0.5">
          <button type="button" onClick={handleAiScanAll} className="btn-primary gap-1.5 text-sm">
            <Camera size={15} /> AI Scan All
          </button>
          <button type="button" onClick={loadRoster} className="btn-secondary gap-1.5 text-sm">
            <RefreshCw size={14} /> Reset
          </button>
        </div>
      </div>

      {/* Stats summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="card p-4 text-center border-l-4 border-green-400">
          <p className="text-2xl font-bold text-green-600">{present}</p>
          <p className="text-xs text-gray-500 mt-0.5">Present</p>
        </div>
        <div className="card p-4 text-center border-l-4 border-red-400">
          <p className="text-2xl font-bold text-red-500">{absent}</p>
          <p className="text-xs text-gray-500 mt-0.5">Absent</p>
        </div>
        <div className="card p-4 text-center border-l-4 border-yellow-400">
          <p className="text-2xl font-bold text-yellow-500">{late}</p>
          <p className="text-xs text-gray-500 mt-0.5">Late</p>
        </div>
      </div>

      {/* Student list */}
      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Enrolled Student List</h3>
          <span className="text-xs text-gray-400">{records.length} students</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="table-header text-left">Student</th>
                <th className="table-header text-left">Roll No</th>
                <th className="table-header text-left">Time In</th>
                <th className="table-header text-left">Method</th>
                <th className="table-header text-left">Status</th>
                <th className="table-header text-left">Toggle Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-xs text-gray-400">
                    Loading roster…
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-xs text-gray-400">
                    No students enrolled in this class.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.studentId} className="hover:bg-gray-50 transition-colors">
                    <td className="table-cell">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          initials={r.name.split(' ').map((w) => w[0]).join('')}
                          src={r.profilePhoto}
                          size="sm"
                        />
                        <span className="font-medium text-gray-800 text-sm">{r.name}</span>
                      </div>
                    </td>
                    <td className="table-cell text-gray-500 font-mono text-xs">{r.rollNo}</td>
                    <td className="table-cell text-gray-500 text-sm">{r.time}</td>
                    <td className="table-cell text-xs text-gray-500">{r.method}</td>
                    <td className="table-cell">
                      <Badge
                        status={r.status}
                        label={r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                      />
                    </td>
                    <td className="table-cell">
                      <button
                        type="button"
                        onClick={() => toggleStatus(r.studentId)}
                        className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-700 transition-colors"
                      >
                        Cycle ({r.status === 'present' ? '→ Absent' : r.status === 'absent' ? '→ Late' : '→ Present'})
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
