import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, MapPin, ChevronRight } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import AttendanceBar from '../../components/common/AttendanceBar'
import { teachersApi, getStoredToken } from '../../services/api'

export default function TeacherClasses() {
  const navigate = useNavigate()
  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!getStoredToken()) {
        setLoading(false)
        return
      }
      try {
        const res = await teachersApi.getMyClasses()
        if (!cancelled) setClasses(res.data || [])
      } catch (err) {
        if (!cancelled) setError(err.message || 'Unable to load assigned classes.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader title="My Classes" subtitle="All assigned courses from backend API" />

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card p-8 text-center text-xs text-gray-400">Loading classes…</div>
      ) : classes.length === 0 ? (
        <div className="card p-8 text-center text-xs text-gray-400">No classes assigned.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {classes.map((cls) => (
            <div
              key={cls.id}
              onClick={() => navigate(`/teacher/attendance?classId=${cls.id}`)}
              className="card p-5 hover:shadow-card-hover transition-shadow cursor-pointer group"
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                    {cls.code}
                  </span>
                  <h3 className="text-base font-bold text-gray-900 mt-1.5">{cls.name}</h3>
                  <p className="text-xs text-gray-500">Section {cls.section}</p>
                </div>
                <ChevronRight
                  size={16}
                  className="text-gray-300 group-hover:text-primary-500 transition-colors mt-1"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 my-4">
                <div className="text-center">
                  <p className="text-base font-bold text-gray-900">{cls.students}</p>
                  <p className="text-[10px] text-gray-500">Students</p>
                </div>
                <div className="text-center border-x border-gray-100">
                  <p className="text-base font-bold text-gray-900">{cls.totalSessions ?? 0}</p>
                  <p className="text-[10px] text-gray-500">Logged</p>
                </div>
                <div className="text-center">
                  <p className="text-base font-bold text-green-600">
                    {cls.totalSessions > 0 ? `${cls.avgAttendance}%` : '—'}
                  </p>
                  <p className="text-[10px] text-gray-500">Avg Att.</p>
                </div>
              </div>

              <div className="mb-3">
                <AttendanceBar percent={cls.avgAttendance ?? 0} height="h-1.5" />
              </div>

              <div className="flex items-center gap-4 text-xs text-gray-500">
                <span className="flex items-center gap-1">
                  <Clock size={11} /> {cls.time}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin size={11} /> {cls.room}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between">
                <span className="text-[11px] text-gray-400">
                  Last session: {cls.lastSession || 'None yet'}
                </span>
                <span className="text-[11px] font-semibold text-primary-600 group-hover:text-primary-700">
                  Take Attendance →
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
