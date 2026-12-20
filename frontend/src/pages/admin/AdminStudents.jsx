import { useState, useEffect, useCallback } from 'react'
import { Search, Download, UserPlus, X, CheckCircle2, ShieldCheck } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Badge from '../../components/common/Badge'
import Avatar from '../../components/common/Avatar'
import AttendanceBar from '../../components/common/AttendanceBar'
import StudentRegistrationForm from '../../components/students/StudentRegistrationForm'
import {
  allStudents,
  DEPARTMENTS,
  addRegisteredStudentToSampleData,
} from '../../utils/sampleData'
import { useMode } from '../../context/ModeContext'
import { studentsApi, getStoredToken } from '../../services/api'

const DEPTS = ['All Departments', ...DEPARTMENTS]

export default function AdminStudents() {
  const { isDemo } = useMode()
  const [students, setStudents] = useState(() => (isDemo ? [...allStudents] : []))
  const [search, setSearch] = useState('')
  const [dept, setDept] = useState('All Departments')
  const [status, setStatus] = useState('all')
  const [showAddModal, setShowAddModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [toast, setToast] = useState('')
  const [selectedStudent, setSelectedStudent] = useState(null)

  const syncStudents = useCallback(async () => {
    if (!getStoredToken()) {
      setStudents(isDemo ? [...allStudents] : [])
      return
    }
    try {
      const res = await studentsApi.list({ limit: 100 })
      const backendList = res?.data || []
      setStudents(backendList)
    } catch {
      setStudents(isDemo ? [...allStudents] : [])
    }
  }, [isDemo])

  useEffect(() => {
    syncStudents()
  }, [syncStudents])

  const filtered = students.filter((s) => {
    const q = search.toLowerCase()
    const matchSearch =
      s.name.toLowerCase().includes(q) ||
      (s.rollNo || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q)
    const matchDept = dept === 'All Departments' || s.department === dept
    const matchStatus = status === 'all' || s.status === status
    return matchSearch && matchDept && matchStatus
  })

  const handleAdminRegisterStudent = async (payload) => {
    setSubmitting(true)
    try {
      let createdStudent = null
      if (getStoredToken()) {
        const res = await studentsApi.create(payload)
        createdStudent = res.data
      }

      const saved = isDemo
        ? addRegisteredStudentToSampleData(
            createdStudent || {
              name: payload.fullName,
              rollNo: payload.studentId,
              email: payload.collegeEmail,
              department: payload.department,
              year: payload.year,
              profilePhoto: payload.profilePhoto,
            },
            payload.password || 'demo123'
          )
        : createdStudent

      if (saved) {
        setStudents((prev) => {
          const withoutDup = prev.filter(
            (s) => s.id !== saved.id && s.rollNo !== saved.rollNo
          )
          return [saved, ...withoutDup]
        })
      }

      setShowAddModal(false)
      setToast(`${saved.name} (${saved.rollNo}) registered successfully.`)
      setTimeout(() => setToast(''), 4000)
      return { ok: true }
    } catch (err) {
      return {
        ok: false,
        error: err.message || 'Failed to register student.',
        details: err.details || null,
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleExportCsv = () => {
    const header = ['Student ID', 'Full Name', 'Email', 'Department', 'Year', 'Attendance %', 'Status']
    const rows = filtered.map((s) => [
      s.rollNo,
      s.name,
      s.email || '',
      s.department,
      s.year,
      s.attendance ?? 100,
      s.status,
    ])
    const csv = [header, ...rows]
      .map((row) =>
        row
          .map((cell) => {
            const val = String(cell ?? '')
            return val.includes(',') || val.includes('"')
              ? `"${val.replace(/"/g, '""')}"`
              : val
          })
          .join(',')
      )
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'students-directory.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students"
        subtitle={`${students.length} enrolled students`}
        action={
          <div className="flex gap-2">
            <button onClick={handleExportCsv} className="btn-secondary text-xs gap-1.5">
              <Download size={13} /> Export
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="btn-primary text-xs gap-1.5"
            >
              <UserPlus size={13} /> Add Student
            </button>
          </div>
        }
      />

      {toast && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-green-50 border border-green-200 rounded-xl text-green-800 text-xs font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-green-600" />
            <span>{toast}</span>
          </div>
          <button onClick={() => setToast('')} className="text-green-600 hover:text-green-800">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="card p-4 text-center">
          <p className="text-2xl font-bold text-gray-900">{students.length}</p>
          <p className="text-xs text-gray-500">Total</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-2xl font-bold text-green-600">
            {students.filter((s) => s.status === 'active').length}
          </p>
          <p className="text-xs text-gray-500">Active</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-2xl font-bold text-red-500">
            {students.filter((s) => s.status === 'at-risk').length}
          </p>
          <p className="text-xs text-gray-500">At Risk</p>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, student ID, or email…"
            className="input pl-9 text-xs"
          />
        </div>
        <select
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          className="input text-xs w-auto min-w-44"
        >
          {DEPTS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="input text-xs w-auto"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="at-risk">At Risk</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="table-header text-left">Student</th>
                <th className="table-header text-left">Student ID</th>
                <th className="table-header text-left">Department</th>
                <th className="table-header text-left">Year</th>
                <th className="table-header text-left min-w-36">Attendance</th>
                <th className="table-header text-left">Status</th>
                <th className="table-header text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-sm text-gray-400">
                    No students found
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id || s.rollNo} className="hover:bg-gray-50 transition-colors">
                    <td className="table-cell">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          initials={s.avatar || s.name.split(' ').map((w) => w[0]).join('')}
                          src={s.profilePhoto}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-gray-800 text-sm truncate">{s.name}</p>
                          {s.email && (
                            <p className="text-[11px] text-gray-400 truncate">{s.email}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="table-cell font-mono text-xs text-gray-500">{s.rollNo}</td>
                    <td className="table-cell text-sm text-gray-600">{s.department}</td>
                    <td className="table-cell text-sm text-gray-600">{s.year}</td>
                    <td className="table-cell min-w-36">
                      <AttendanceBar percent={s.attendance ?? 100} height="h-1.5" />
                    </td>
                    <td className="table-cell">
                      <Badge
                        status={s.status}
                        label={s.status === 'at-risk' ? 'At Risk' : 'Active'}
                      />
                    </td>
                    <td className="table-cell">
                      <button
                        onClick={() => setSelectedStudent(s)}
                        className="text-xs font-medium text-primary-600 hover:text-primary-700"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Student Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="card w-full max-w-xl shadow-2xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
              <div>
                <h2 className="text-base font-bold text-gray-900">Register New Student</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Add student details and photo to enroll in SmartAttend
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 max-h-[82vh] overflow-y-auto">
              <StudentRegistrationForm
                mode="admin"
                loading={submitting}
                onSubmit={handleAdminRegisterStudent}
                onCancel={() => setShowAddModal(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Student Details Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900">Student Profile</h3>
              <button
                onClick={() => setSelectedStudent(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-4">
                <Avatar
                  initials={selectedStudent.avatar || selectedStudent.name.split(' ').map((w) => w[0]).join('')}
                  src={selectedStudent.profilePhoto}
                  size="lg"
                />
                <div>
                  <h4 className="text-base font-bold text-gray-900">{selectedStudent.name}</h4>
                  <p className="text-xs font-mono text-gray-500">{selectedStudent.rollNo}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <Badge
                      status={selectedStudent.status}
                      label={selectedStudent.status === 'at-risk' ? 'At Risk' : 'Active'}
                    />
                    {selectedStudent.faceRegistered && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
                        <ShieldCheck size={11} /> Face Indexed
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-gray-50 rounded-xl p-4 text-xs">
                <div>
                  <p className="text-gray-400">Department</p>
                  <p className="font-semibold text-gray-800 mt-0.5">{selectedStudent.department}</p>
                </div>
                <div>
                  <p className="text-gray-400">Academic Year</p>
                  <p className="font-semibold text-gray-800 mt-0.5">{selectedStudent.year}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-gray-400">College Email</p>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {selectedStudent.email || '—'}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-gray-500 font-medium">Attendance Rate</span>
                  <span className="font-bold text-gray-800">{selectedStudent.attendance ?? 100}%</span>
                </div>
                <AttendanceBar percent={selectedStudent.attendance ?? 100} height="h-2" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
