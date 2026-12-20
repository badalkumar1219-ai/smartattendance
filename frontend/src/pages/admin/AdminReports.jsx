import { useState, useEffect } from 'react'
import { Download, FileText, TrendingUp, Calendar } from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
} from 'recharts'
import PageHeader from '../../components/common/PageHeader'
import AttendanceBar from '../../components/common/AttendanceBar'
import { adminApi, attendanceApi, getStoredToken } from '../../services/api'

export default function AdminReports() {
  const [report, setReport] = useState(null)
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
        const res = await adminApi.getReports()
        if (!cancelled) setReport(res.data)
      } catch (err) {
        if (!cancelled) setError(err.message || 'Unable to load reports.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const totals = report?.totals || { totalRecords: 0, present: 0, late: 0, absent: 0 }
  const monthlyTrendData = report?.monthlyTrendData || []
  const weeklyAttendanceData = report?.weeklyAttendanceData || []
  const departments = report?.departmentSummary || []

  const handleExportCsv = async () => {
    try {
      const csv = await attendanceApi.exportCsv()
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'institution-attendance-report.csv'
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.message || 'Failed to export CSV.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Live institution-wide attendance analytics"
        action={
          <button onClick={handleExportCsv} className="btn-secondary text-xs gap-1.5">
            <Download size={13} /> Export CSV
          </button>
        }
      />

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'Total Records', icon: FileText, desc: `${totals.totalRecords} logged entries`, color: 'blue' },
          { label: 'Present / Late', icon: Calendar, desc: `${totals.present} present · ${totals.late} late`, color: 'purple' },
          { label: 'Absent Records', icon: TrendingUp, desc: `${totals.absent} total absences`, color: 'green' },
        ].map((r, i) => (
          <button
            key={i}
            onClick={handleExportCsv}
            className="card p-4 flex items-center gap-3 hover:shadow-card-hover transition-shadow text-left"
          >
            <div className={`p-2.5 rounded-lg ${r.color === 'blue' ? 'bg-blue-50' : r.color === 'purple' ? 'bg-purple-50' : 'bg-green-50'}`}>
              <r.icon size={18} className={r.color === 'blue' ? 'text-blue-600' : r.color === 'purple' ? 'text-purple-600' : 'text-green-600'} />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">{r.label}</p>
              <p className="text-xs text-gray-500">{r.desc}</p>
            </div>
            <Download size={14} className="ml-auto text-gray-300" />
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Monthly Attendance Rate</h3>
          {monthlyTrendData.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-xs text-gray-400">
              No monthly attendance data recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={monthlyTrendData} margin={{ left: -20 }}>
                <defs>
                  <linearGradient id="adminGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.15} />
                    <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }} formatter={(v) => [`${v}%`]} />
                <Area type="monotone" dataKey="rate" stroke="#8b5cf6" strokeWidth={2} fill="url(#adminGrad)" dot={{ r: 3 }} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Weekday Breakdown</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={weeklyAttendanceData} margin={{ left: -20 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }} />
              <Bar dataKey="present" name="Present" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="absent" name="Absent" fill="#fca5a5" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">Department-wise Summary</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="table-header text-left">Department</th>
                <th className="table-header text-right">Students</th>
                <th className="table-header text-right">Teachers</th>
                <th className="table-header text-left min-w-48">Avg Attendance</th>
                <th className="table-header text-right">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-6 text-xs text-gray-400">
                    Loading department summary…
                  </td>
                </tr>
              ) : (
                departments.map((d) => (
                  <tr key={d.id} className="hover:bg-gray-50">
                    <td className="table-cell font-medium text-gray-800">{d.name}</td>
                    <td className="table-cell text-right text-gray-600">{d.students}</td>
                    <td className="table-cell text-right text-gray-600">{d.teachers}</td>
                    <td className="table-cell min-w-48">
                      <AttendanceBar percent={d.avgAttendance} showLabel={false} height="h-2" />
                    </td>
                    <td className="table-cell text-right">
                      <span className="font-semibold text-sm text-gray-700">
                        {totals.totalRecords > 0 ? `${d.avgAttendance}%` : '—'}
                      </span>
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
