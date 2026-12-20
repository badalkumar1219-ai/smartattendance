import { useState, useEffect } from 'react'
import { Search, Download } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Badge from '../../components/common/Badge'
import { attendanceApi, getStoredToken } from '../../services/api'

export default function StudentHistory() {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [subject, setSubject] = useState('All Subjects')
  const [status, setStatus] = useState('all')

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!getStoredToken()) {
        setLoading(false)
        return
      }
      try {
        const res = await attendanceApi.list({ limit: 100 })
        if (!cancelled) {
          setRecords(res.data || [])
        }
      } catch {
        if (!cancelled) setRecords([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const subjects = ['All Subjects', ...new Set(records.map((r) => r.subject))]

  const filtered = records.filter((r) => {
    const matchSearch =
      r.subject.toLowerCase().includes(search.toLowerCase()) ||
      (r.courseCode || '').toLowerCase().includes(search.toLowerCase())
    const matchSubject = subject === 'All Subjects' || r.subject === subject
    const matchStatus = status === 'all' || r.status === status
    return matchSearch && matchSubject && matchStatus
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance History"
        subtitle="Live attendance records stored in the backend database"
        action={
          <button
            type="button"
            onClick={() => {
              const header = ['Date', 'Time', 'Student ID', 'Name', 'Subject', 'Method', 'Status']
              const rows = filtered.map((r) => [
                r.date,
                r.time,
                r.rollNo,
                r.studentName,
                r.subject,
                r.method,
                r.status,
              ])
              const csv = [header, ...rows].map((row) => row.join(',')).join('\n')
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = 'my-attendance-history.csv'
              a.click()
              URL.revokeObjectURL(url)
            }}
            className="btn-secondary text-xs gap-1.5"
          >
            <Download size={14} /> Export
          </button>
        }
      />

      {/* Summary badges */}
      <div className="flex flex-wrap gap-3">
        {[
          { label: 'Total Classes', value: records.length, cls: 'bg-blue-50 text-blue-700 border-blue-100' },
          { label: 'Present', value: records.filter((r) => r.status === 'present').length, cls: 'bg-green-50 text-green-700 border-green-100' },
          { label: 'Absent', value: records.filter((r) => r.status === 'absent').length, cls: 'bg-red-50 text-red-700 border-red-100' },
          { label: 'Late', value: records.filter((r) => r.status === 'late').length, cls: 'bg-yellow-50 text-yellow-700 border-yellow-100' },
        ].map((s) => (
          <div key={s.label} className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium ${s.cls}`}>
            <span className="font-bold text-base">{s.value}</span>
            <span className="font-normal text-xs">{s.label}</span>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject…"
            className="input pl-9 text-xs"
          />
        </div>
        <select
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="input text-xs w-auto min-w-44"
        >
          {subjects.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="input text-xs w-auto"
        >
          <option value="all">All Status</option>
          <option value="present">Present</option>
          <option value="absent">Absent</option>
          <option value="late">Late</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="table-header text-left">Date</th>
                <th className="table-header text-left">Subject</th>
                <th className="table-header text-left">Time</th>
                <th className="table-header text-left">Method</th>
                <th className="table-header text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-sm text-gray-400">
                    Loading attendance history…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-sm text-gray-400">
                    No attendance records found
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                    <td className="table-cell font-medium">{r.date}</td>
                    <td className="table-cell">{r.subject}</td>
                    <td className="table-cell text-gray-500">{r.time}</td>
                    <td className="table-cell">
                      <span className="text-xs">{r.method}</span>
                    </td>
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
