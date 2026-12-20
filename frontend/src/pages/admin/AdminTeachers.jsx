import { useState, useEffect, useCallback } from 'react'
import { Search, UserPlus, Mail, BookOpen, X, CheckCircle2, AlertCircle } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Avatar from '../../components/common/Avatar'
import { DEPARTMENTS } from '../../utils/sampleData'
import { teachersApi, getStoredToken } from '../../services/api'

export default function AdminTeachers() {
  const [teachers, setTeachers] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({
    name: '',
    email: '',
    employeeId: '',
    department: DEPARTMENTS[0],
    designation: 'Assistant Professor',
  })
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')

  const loadTeachers = useCallback(async () => {
    if (!getStoredToken()) {
      setLoading(false)
      return
    }
    try {
      const res = await teachersApi.list({ limit: 100 })
      setTeachers(res.data || [])
    } catch (err) {
      setError(err.message || 'Unable to load teachers.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadTeachers()
  }, [loadTeachers])

  const filtered = teachers.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      (t.department || '').toLowerCase().includes(search.toLowerCase()) ||
      (t.employeeId || '').toLowerCase().includes(search.toLowerCase())
  )

  const handleCreateTeacher = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await teachersApi.create(form)
      setTeachers((prev) => [res.data, ...prev])
      setShowAdd(false)
      setForm({
        name: '',
        email: '',
        employeeId: '',
        department: DEPARTMENTS[0],
        designation: 'Assistant Professor',
      })
      setToast(`Added ${res.data.name} (${res.data.employeeId}).`)
      setTimeout(() => setToast(''), 4000)
    } catch (err) {
      setError(err.message || 'Unable to create teacher.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teachers"
        subtitle={`${teachers.length} faculty members`}
        action={
          <button onClick={() => setShowAdd(true)} className="btn-primary text-xs gap-1.5">
            <UserPlus size={13} /> Add Teacher
          </button>
        }
      />

      {toast && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-700 flex items-center gap-2">
          <CheckCircle2 size={15} /> {toast}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle size={15} /> {error}
        </div>
      )}

      <div className="card p-4">
        <div className="relative max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teacher, ID, or department…"
            className="input pl-9 text-xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="card p-8 text-center text-xs text-gray-400">Loading faculty…</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((t) => (
            <div key={t.id} className="card p-5 hover:shadow-card-hover transition-shadow">
              <div className="flex items-start gap-3 mb-4">
                <Avatar initials={t.avatar || t.name.slice(0, 2).toUpperCase()} size="md" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-gray-900 truncate">{t.name}</p>
                  <p className="text-xs text-gray-500 truncate">{t.designation}</p>
                  <p className="text-xs text-primary-600 font-medium mt-0.5">{t.department}</p>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    t.status === 'active'
                      ? 'bg-green-100 text-green-700'
                      : 'bg-yellow-100 text-yellow-700'
                  }`}
                >
                  {t.status === 'active' ? 'Active' : 'On Leave'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 p-3 bg-gray-50 rounded-xl mb-4">
                <div className="text-center">
                  <p className="text-sm font-bold text-gray-800">{t.employeeId}</p>
                  <p className="text-[10px] text-gray-500">Employee ID</p>
                </div>
                <div className="text-center border-l border-gray-200">
                  <p className="text-sm font-bold text-gray-800">{t.subjectsCount ?? 0}</p>
                  <p className="text-[10px] text-gray-500">Subjects</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`mailto:${t.email}`}
                  className="btn-secondary flex-1 text-xs gap-1"
                >
                  <Mail size={12} /> Email
                </a>
                <div className="btn-secondary flex-1 text-xs gap-1 cursor-default">
                  <BookOpen size={12} /> {t.subjectsCount ?? 0} Classes
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900">Add Faculty Member</h3>
              <button
                onClick={() => setShowAdd(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateTeacher} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Full Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Dr. Vikram Mehta"
                  className="input text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Email</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="vikram.m@uni.edu"
                  className="input text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Employee ID</label>
                  <input
                    value={form.employeeId}
                    onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
                    placeholder="EMP010"
                    className="input text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Department</label>
                  <select
                    value={form.department}
                    onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                    className="input text-sm"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Designation</label>
                <input
                  value={form.designation}
                  onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                  className="input text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary text-xs">
                  {saving ? 'Adding…' : 'Create Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
