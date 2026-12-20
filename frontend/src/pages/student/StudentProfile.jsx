import { useState, useEffect } from 'react'
import { Mail, GraduationCap, Shield } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Avatar from '../../components/common/Avatar'
import AttendanceBar from '../../components/common/AttendanceBar'
import FaceRegistrationCard from '../../components/attendance/FaceRegistrationCard'
import { useAuth } from '../../context/AuthContext'
import { studentsApi, getStoredToken } from '../../services/api'

export default function StudentProfile() {
  const { user } = useAuth()
  const [dashboard, setDashboard] = useState(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!getStoredToken()) return
      try {
        const res = await studentsApi.getMyDashboard()
        if (!cancelled) setDashboard(res.data)
      } catch {
        // Keep base user info
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const stats = dashboard?.stats || {
    totalClasses: 0,
    present: 0,
    absent: 0,
    late: 0,
    percentage: 0,
  }
  const subjects = dashboard?.subjectBreakdown || []

  const infoItems = [
    { icon: GraduationCap, label: 'Student ID', value: user?.rollNo || '—' },
    { icon: GraduationCap, label: 'Department', value: user?.department || '—' },
    { icon: GraduationCap, label: 'Year', value: user?.year || '—' },
    { icon: GraduationCap, label: 'Section', value: user?.section || '—' },
    { icon: Mail, label: 'Email', value: user?.email || '—' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        subtitle="View your academic profile and face registration status"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-6 flex flex-col items-center text-center">
          <Avatar initials={user?.avatar || 'ST'} src={user?.profilePhoto} size="xl" className="mb-4" />
          <h2 className="text-lg font-bold text-gray-900">{user?.name}</h2>
          <p className="text-sm text-gray-500 mt-0.5">{user?.rollNo}</p>
          <span className="badge-blue mt-3">
            <Shield size={10} /> Student
          </span>

          <div className="w-full mt-6 space-y-3">
            <div className="flex items-center justify-between p-3 bg-green-50 rounded-xl">
              <span className="text-xs text-green-700 font-medium">Overall Attendance</span>
              <span className="text-lg font-bold text-green-700">
                {stats.totalClasses > 0 ? `${stats.percentage}%` : '—'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Present', value: stats.present, color: 'text-green-600' },
                { label: 'Absent', value: stats.absent, color: 'text-red-500' },
                { label: 'Late', value: stats.late, color: 'text-yellow-600' },
              ].map((s) => (
                <div key={s.label} className="bg-gray-50 rounded-lg p-2.5 text-center">
                  <p className={`text-base font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-[10px] text-gray-500">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Personal Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {infoItems.map((item, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                    <item.icon size={14} className="text-blue-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-gray-400">{item.label}</p>
                    <p className="text-sm font-medium text-gray-800 truncate">{item.value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Subject Performance</h3>
            {subjects.length === 0 ? (
              <p className="text-xs text-gray-400">No enrolled subject records yet.</p>
            ) : (
              <div className="space-y-4">
                {subjects.map((s) => (
                  <div key={s.classId}>
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-sm text-gray-700">{s.subject}</p>
                      <span className="text-xs text-gray-500">
                        {s.present + s.late}/{s.total} classes
                      </span>
                    </div>
                    <AttendanceBar percent={s.percent} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <FaceRegistrationCard />
    </div>
  )
}
