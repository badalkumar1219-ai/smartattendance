import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Users, BookOpen, TrendingUp, CalendarCheck } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import StatCard from '../../components/common/StatCard'
import PageHeader from '../../components/common/PageHeader'
import Badge from '../../components/common/Badge'
import Avatar from '../../components/common/Avatar'
import { useAuth } from '../../context/AuthContext'
import { teachersApi, attendanceApi, getStoredToken } from '../../services/api'

export default function TeacherDashboard() {
  const { user } = useAuth()
  const [dashboard, setDashboard] = useState(null)
  const [todayRecords, setTodayRecords] = useState([])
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
        const [dashRes, todayRes] = await Promise.all([
          teachersApi.getMyDashboard(),
          attendanceApi.getToday(),
        ])
        if (!cancelled) {
          setDashboard(dashRes.data)
          setTodayRecords(todayRes.data?.records || [])
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Unable to load teacher dashboard.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const summary = dashboard?.summary || {
    totalClasses: 0,
    totalStudents: 0,
    recordsLogged: 0,
    avgAttendancePercent: 0,
    atRiskStudents: 0,
  }
  const classes = dashboard?.classes || []
  const recentRecords = dashboard?.recentRecords || []

  const chartData = classes.map((c) => {
    const clsRecords = recentRecords.filter((r) => r.classId === c.id)
    const present = clsRecords.filter((r) => r.status === 'present' || r.status === 'late').length
    const absent = clsRecords.filter((r) => r.status === 'absent').length
    return { name: c.code, present, absent }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hello, ${user?.name?.split(' ').slice(-1)[0] || 'Faculty'} 👋`}
        subtitle={`${user?.designation || 'Faculty'} · ${user?.department || ''}`}
      />

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Users}
          label="Total Students"
          value={String(summary.totalStudents)}
          color="blue"
          sub={`across ${summary.totalClasses} classes`}
        />
        <StatCard
          icon={BookOpen}
          label="Assigned Classes"
          value={String(summary.totalClasses)}
          color="purple"
          sub={`${todayRecords.length} records today`}
        />
        <StatCard
          icon={TrendingUp}
          label="Avg Attendance"
          value={summary.recordsLogged > 0 ? `${summary.avgAttendancePercent}%` : '—'}
          color="green"
          sub={`${summary.recordsLogged} total records`}
        />
        <StatCard
          icon={CalendarCheck}
          label="At-Risk Students"
          value={String(summary.atRiskStudents)}
          color="red"
          sub="below 75%"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Class attendance chart */}
        <div className="card p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">
            Class Attendance Overview (Live Records)
          </h3>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="present" name="Present / Late" fill="#22c55e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="absent" name="Absent" fill="#f87171" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* My classes */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">My Classes</h3>
          <div className="space-y-3">
            {loading ? (
              <p className="text-xs text-gray-400">Loading classes…</p>
            ) : classes.length === 0 ? (
              <p className="text-xs text-gray-400">No classes assigned.</p>
            ) : (
              classes.map((c) => (
                <Link
                  key={c.id}
                  to={`/teacher/attendance?classId=${c.id}`}
                  className="block p-3 bg-gray-50 rounded-xl hover:bg-blue-50 transition-colors border border-transparent hover:border-blue-100"
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-semibold text-gray-900">{c.name}</p>
                    <span className="text-[10px] font-medium text-gray-500 bg-white px-2 py-0.5 rounded-md border">
                      {c.code}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    Section {c.section} · {c.students} students
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {c.time} · {c.room}
                  </p>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent class attendance */}
      <div className="card">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h3 className="text-sm font-semibold text-gray-900">
            Recent Class Attendance Records
          </h3>
          <Link to="/teacher/attendance" className="text-xs font-medium text-primary-600 hover:text-primary-700">
            Take Attendance →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="table-header text-left">Student</th>
                <th className="table-header text-left">Roll No</th>
                <th className="table-header text-left">Class</th>
                <th className="table-header text-left">Date & Time</th>
                <th className="table-header text-left">Method</th>
                <th className="table-header text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-xs text-gray-400">
                    Loading live attendance records…
                  </td>
                </tr>
              ) : recentRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-xs text-gray-400">
                    No attendance records logged yet. Use Take Attendance to record a session.
                  </td>
                </tr>
              ) : (
                recentRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                    <td className="table-cell">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          initials={r.studentName.split(' ').map((w) => w[0]).join('')}
                          size="sm"
                        />
                        <span className="font-medium text-gray-800">{r.studentName}</span>
                      </div>
                    </td>
                    <td className="table-cell text-gray-500 font-mono text-xs">{r.rollNo}</td>
                    <td className="table-cell text-gray-700 text-xs">{r.courseCode}</td>
                    <td className="table-cell text-gray-500 text-xs">
                      {r.date} · {r.time}
                    </td>
                    <td className="table-cell text-xs text-gray-500">{r.method}</td>
                    <td className="table-cell">
                      <Badge
                        status={r.status}
                        label={r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                      />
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
