import { useState, useEffect, useCallback } from 'react'
import {
  Users,
  GraduationCap,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Info,
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import StatCard from '../../components/common/StatCard'
import PageHeader from '../../components/common/PageHeader'
import AttendanceBar from '../../components/common/AttendanceBar'
import { useAuth } from '../../context/AuthContext'
import { adminApi, getStoredToken } from '../../services/api'

const alertIcon = {
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2,
  error: AlertCircle,
}
const alertColor = {
  warning: 'text-yellow-700 bg-yellow-50 border-yellow-100',
  info: 'text-blue-700 bg-blue-50 border-blue-100',
  success: 'text-green-700 bg-green-50 border-green-100',
  error: 'text-red-700 bg-red-50 border-red-100',
}

export default function AdminDashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    if (!getStoredToken()) {
      setLoading(false)
      return
    }
    try {
      const res = await adminApi.getDashboard()
      setData(res.data)
    } catch (err) {
      setError(err.message || 'Unable to load admin dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const summary = data?.summary || {
    totalStudents: 0,
    totalTeachers: 0,
    totalClasses: 0,
    atRiskStudents: 0,
    overallAttendancePercent: 0,
    totalRecords: 0,
  }
  const dist = data?.distribution || { present: 0, late: 0, absent: 0 }
  const pieData = [
    { name: 'Present', value: dist.present, color: '#22c55e' },
    { name: 'Absent', value: dist.absent, color: '#f87171' },
    { name: 'Late', value: dist.late, color: '#fbbf24' },
  ]
  const hasDist = dist.present + dist.absent + dist.late > 0
  const weeklyData = data?.weeklyAttendanceData || []
  const departments = data?.departments || []
  const alerts = data?.recentAlerts || []

  const handleResolveAlert = async (alertId) => {
    try {
      await adminApi.resolveAlert(alertId)
      await loadDashboard()
    } catch {
      // Non-fatal
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Dashboard"
        subtitle={`${user?.department || 'Administration'} · Live system overview`}
      />

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={GraduationCap}
          label="Total Students"
          value={String(summary.totalStudents)}
          color="blue"
          sub={`across ${departments.length} departments`}
        />
        <StatCard
          icon={Users}
          label="Total Teachers"
          value={String(summary.totalTeachers)}
          color="purple"
          sub={`${summary.totalClasses} active classes`}
        />
        <StatCard
          icon={TrendingUp}
          label="System Avg Att."
          value={summary.totalRecords > 0 ? `${summary.overallAttendancePercent}%` : '—'}
          color="green"
          sub={`${summary.totalRecords} records logged`}
        />
        <StatCard
          icon={AlertTriangle}
          label="At-Risk Students"
          value={String(summary.atRiskStudents)}
          color="red"
          sub="below 75%"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">
            Attendance by Day of Week (Live Records)
          </h3>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={weeklyData} margin={{ left: -20 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }} />
              <Bar dataKey="present" name="Present" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="absent" name="Absent" fill="#fca5a5" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card p-5 flex flex-col">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Record Distribution</h3>
          {!hasDist ? (
            <div className="flex-1 flex items-center justify-center text-xs text-gray-400 text-center py-8">
              No attendance records logged yet.
            </div>
          ) : (
            <>
              <div className="flex-1 flex items-center justify-center">
                <PieChart width={200} height={180}>
                  <Pie
                    data={pieData}
                    cx={100}
                    cy={80}
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {pieData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                </PieChart>
              </div>
              <div className="flex justify-center gap-4">
                {pieData.map((d) => (
                  <div key={d.name} className="flex items-center gap-1.5 text-xs text-gray-600">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                    {d.name}: {d.value}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card">
          <div className="px-5 py-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-900">Department Attendance</h3>
          </div>
          <div className="p-5 space-y-4">
            {loading ? (
              <p className="text-xs text-gray-400">Loading departments…</p>
            ) : (
              departments.map((d) => (
                <div key={d.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div>
                      <p className="text-sm font-medium text-gray-800">{d.name}</p>
                      <p className="text-xs text-gray-400">
                        {d.students} students · {d.teachers} teachers
                      </p>
                    </div>
                    <span className="text-sm font-bold text-gray-700">
                      {summary.totalRecords > 0 ? `${d.avgAttendance}%` : '—'}
                    </span>
                  </div>
                  <AttendanceBar percent={d.avgAttendance} showLabel={false} height="h-2" />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card">
          <div className="px-5 py-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-900">Recent Alerts</h3>
          </div>
          <div className="p-3 space-y-2">
            {alerts.length === 0 ? (
              <p className="text-xs text-gray-400 p-4 text-center">No alerts.</p>
            ) : (
              alerts.map((a) => {
                const Icon = alertIcon[a.type] || Info
                const cls = alertColor[a.type] || alertColor.info
                return (
                  <div key={a.id} className={`flex items-start gap-3 p-3 rounded-lg border ${cls}`}>
                    <Icon size={15} className="flex-shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium">{a.message}</p>
                      <p className="text-[10px] opacity-70 mt-0.5">
                        {a.department} · {a.resolved ? 'Resolved' : 'Active'}
                      </p>
                    </div>
                    {!a.resolved && (
                      <button
                        type="button"
                        onClick={() => handleResolveAlert(a.id)}
                        className="text-[11px] font-semibold underline flex-shrink-0"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
