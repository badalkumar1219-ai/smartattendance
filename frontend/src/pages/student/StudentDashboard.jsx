import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { CalendarCheck, TrendingUp, AlertTriangle, Clock, CheckCircle2 } from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import StatCard from '../../components/common/StatCard'
import PageHeader from '../../components/common/PageHeader'
import AttendanceBar from '../../components/common/AttendanceBar'
import Badge from '../../components/common/Badge'
import CameraPreviewCard from '../../components/attendance/CameraPreviewCard'
import { monthlyTrendData as demoMonthlyTrend } from '../../utils/sampleData'
import { useAuth } from '../../context/AuthContext'
import { useMode } from '../../context/ModeContext'
import { studentsApi, attendanceApi, getStoredToken } from '../../services/api'

export default function StudentDashboard() {
  const { user } = useAuth()
  const { isDemo } = useMode()
  const [dashboard, setDashboard] = useState(null)
  const [todayData, setTodayData] = useState({ date: new Date().toISOString().slice(0, 10), markedToday: false, records: [] })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })

  const fetchLiveDashboard = useCallback(async () => {
    if (!getStoredToken()) {
      setLoading(false)
      return
    }

    setLoading(true)
    setLoadError('')
    try {
      const [dashRes, todayRes] = await Promise.all([
        studentsApi.getMyDashboard(),
        attendanceApi.getToday(),
      ])
      setDashboard(dashRes.data)
      setTodayData(todayRes.data)
    } catch (err) {
      setLoadError(err.message || 'Unable to load live attendance data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchLiveDashboard()
  }, [fetchLiveDashboard])

  const stats = dashboard?.stats || {
    totalClasses: 0,
    present: 0,
    late: 0,
    absent: 0,
    percentage: 0,
    atRisk: false,
  }
  const subjects = dashboard?.subjectBreakdown || []
  const enrolledClasses = dashboard?.enrolledClasses || []
  const todayRecords = todayData?.records || []
  const subjectsAtRisk = subjects.filter((s) => s.total > 0 && s.percent < 75).length
  const trendData =
    dashboard?.monthlyTrendData && dashboard.monthlyTrendData.length > 0
      ? dashboard.monthlyTrendData
      : isDemo
        ? demoMonthlyTrend
        : []

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user?.name?.split(' ')[0] || 'Student'} 👋`}
        subtitle={todayLabel}
      />

      {loadError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {loadError}
        </div>
      )}

      {/* Live Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={CalendarCheck}
          label="Overall Attendance"
          value={stats.totalClasses > 0 ? `${stats.percentage}%` : '—'}
          color="green"
          sub={stats.totalClasses > 0 ? 'live recorded rate' : 'no sessions recorded'}
        />
        <StatCard
          icon={TrendingUp}
          label="Classes Attended"
          value={String(stats.present + stats.late)}
          color="blue"
          sub={`out of ${stats.totalClasses} total`}
        />
        <StatCard
          icon={AlertTriangle}
          label="Subjects at Risk"
          value={String(subjectsAtRisk)}
          color="red"
          sub="below 75%"
        />
        <StatCard
          icon={Clock}
          label="Today's Status"
          value={todayData?.markedToday ? 'Marked' : 'Pending'}
          color={todayData?.markedToday ? 'green' : 'purple'}
          sub={todayData?.date}
        />
      </div>

      {/* Camera Attendance + Today's Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <CameraPreviewCard
            enrolledClasses={enrolledClasses}
            todayRecords={todayRecords}
            markedToday={Boolean(todayData?.markedToday)}
            onAttendanceMarked={fetchLiveDashboard}
          />
        </div>

        {/* Enrolled Classes */}
        <div className="card p-4 sm:p-5 flex flex-col">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">My Enrolled Classes</h3>
          <div className="space-y-3 flex-1">
            {enrolledClasses.length === 0 ? (
              <p className="text-xs text-gray-400">
                {loading ? 'Loading classes…' : 'No classes enrolled yet.'}
              </p>
            ) : (
              enrolledClasses.map((cls) => {
                const markedForClass = todayRecords.some((r) => r.classId === cls.id)
                return (
                  <div
                    key={cls.id}
                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <div
                      className={`w-1.5 h-10 rounded-full flex-shrink-0 ${
                        markedForClass ? 'bg-green-400' : 'bg-gray-200'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-gray-800 truncate">
                        {cls.name} ({cls.code})
                      </p>
                      <p className="text-[11px] text-gray-400">
                        {cls.time} · {cls.room}
                      </p>
                    </div>
                    {markedForClass && (
                      <span className="text-[10px] font-medium text-green-600 bg-green-50 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <CheckCircle2 size={10} /> Marked
                      </span>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Today's Live Attendance History */}
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-gray-100">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Today&apos;s Attendance History ({todayData?.date})
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Live database records for today — no mock records
            </p>
          </div>
          <Link
            to="/student/history"
            className="text-xs font-medium text-primary-600 hover:text-primary-700"
          >
            View full history
          </Link>
        </div>

        {loading ? (
          <div className="px-5 py-8 text-center text-xs text-gray-400">
            Loading today&apos;s attendance…
          </div>
        ) : todayRecords.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-gray-400">
            No attendance has been marked for today yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="table-header text-left">Student ID</th>
                  <th className="table-header text-left">Name</th>
                  <th className="table-header text-left">Subject</th>
                  <th className="table-header text-left">Date</th>
                  <th className="table-header text-left">Time</th>
                  <th className="table-header text-left">Method</th>
                  <th className="table-header text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {todayRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                    <td className="table-cell font-mono text-xs text-gray-500">{r.rollNo}</td>
                    <td className="table-cell font-medium text-gray-800">{r.studentName}</td>
                    <td className="table-cell text-gray-700">
                      {r.subject} ({r.courseCode})
                    </td>
                    <td className="table-cell text-gray-500">{r.date}</td>
                    <td className="table-cell text-gray-500">{r.time}</td>
                    <td className="table-cell text-xs text-gray-500">{r.method}</td>
                    <td className="table-cell">
                      <Badge
                        status={r.status}
                        label={r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Charts + Subject-wise Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Attendance Trend</h3>
          {trendData.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-xs text-gray-400">
              No attendance trend data recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={trendData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.15} />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
                  formatter={(v) => [`${v}%`, 'Attendance']}
                />
                <Area type="monotone" dataKey="rate" stroke="#3b82f6" strokeWidth={2} fill="url(#areaGrad)" dot={{ r: 3, fill: '#3b82f6' }} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Subject-wise Attendance</h3>
          {subjects.length === 0 ? (
            <p className="text-xs text-gray-400">No enrolled subject records yet.</p>
          ) : (
            <div className="space-y-4">
              {subjects.map((s) => (
                <div key={s.classId} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-3">
                  <div className="sm:col-span-5 flex items-center justify-between sm:block">
                    <p className="text-sm text-gray-700 truncate">{s.subject}</p>
                    <p className="text-xs text-gray-400 sm:hidden">
                      {s.present + s.late}/{s.total}
                    </p>
                  </div>
                  <p className="hidden sm:block sm:col-span-2 text-xs text-gray-400 text-center">
                    {s.present + s.late}/{s.total}
                  </p>
                  <div className="sm:col-span-5">
                    <AttendanceBar percent={s.percent} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
