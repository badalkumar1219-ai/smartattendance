import { useState, useEffect } from 'react'
import { Download } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import PageHeader from '../../components/common/PageHeader'
import AttendanceBar from '../../components/common/AttendanceBar'
import { teachersApi, attendanceApi, getStoredToken } from '../../services/api'

export default function TeacherReports() {
  const [classes, setClasses] = useState([])
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!getStoredToken()) {
        setLoading(false)
        return
      }
      try {
        const [clsRes, attRes] = await Promise.all([
          teachersApi.getMyClasses(),
          attendanceApi.list({ limit: 100 }),
        ])
        if (!cancelled) {
          setClasses(clsRes.data || [])
          setRecords(attRes.data || [])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const chartData = classes.map((c) => {
    const clsRecords = records.filter((r) => r.classId === c.id)
    const present = clsRecords.filter((r) => r.status === 'present' || r.status === 'late').length
    const absent = clsRecords.filter((r) => r.status === 'absent').length
    return { name: c.code, present, absent }
  })

  const handleExportCsv = async () => {
    try {
      const csv = await attendanceApi.exportCsv()
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'teacher-attendance-report.csv'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      // Ignore if unauthenticated
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Reports"
        subtitle="Live analytics for your assigned classes"
        action={
          <button onClick={handleExportCsv} className="btn-secondary text-xs gap-1.5">
            <Download size={13} /> Export CSV
          </button>
        }
      />

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">Attendance by Class</h3>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} margin={{ left: -20 }} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }} />
            <Bar dataKey="present" name="Present / Late" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            <Bar dataKey="absent" name="Absent" fill="#fca5a5" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">Class-wise Attendance Summary</h3>
        {loading ? (
          <p className="text-xs text-gray-400">Loading class summaries…</p>
        ) : (
          <div className="space-y-4">
            {classes.map((c) => (
              <div key={c.id}>
                <div className="flex items-center justify-between mb-1.5">
                  <div>
                    <p className="text-sm font-medium text-gray-800">
                      {c.name} ({c.code})
                    </p>
                    <p className="text-xs text-gray-400">
                      {c.totalSessions ?? 0} logged records · {c.students} enrolled students
                    </p>
                  </div>
                  <span className="text-sm font-bold text-gray-700">
                    {c.totalSessions > 0 ? `${c.avgAttendance}%` : '—'}
                  </span>
                </div>
                <AttendanceBar percent={c.avgAttendance ?? 0} showLabel={false} height="h-2.5" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
