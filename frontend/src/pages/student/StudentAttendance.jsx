import { Clock, Info, ShieldAlert } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import AttendanceBar from '../../components/common/AttendanceBar'
import FaceRegistrationCard from '../../components/attendance/FaceRegistrationCard'
import { subjectAttendanceData } from '../../utils/sampleData'

export default function StudentAttendance() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance & Face Registration"
        subtitle="Register your face for AWS Rekognition and view live class status"
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Real Face Registration (No mock face matching) */}
        <div className="xl:col-span-2 space-y-4">
          <FaceRegistrationCard />

          <div className="card p-4 bg-blue-50/70 border border-blue-100 flex items-start gap-3">
            <ShieldAlert size={18} className="text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-blue-900 leading-relaxed">
              <p className="font-semibold">AWS Rekognition Live Verification Pending</p>
              <p className="text-blue-700 mt-0.5">
                Mock face matching is disabled. Once live AWS S3 and Rekognition credentials are enabled on the backend (<code className="font-mono">USE_AWS=true</code>), your registered face will be verified automatically during attendance sessions.
              </p>
            </div>
          </div>
        </div>

        {/* Current class info + subject list */}
        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="text-xs text-gray-500 font-medium">Current Class</p>
                <h3 className="text-base font-bold text-gray-900 mt-0.5">Data Structures</h3>
                <p className="text-xs text-gray-500">CS301 · Section A · Lab 101</p>
              </div>
              <span className="badge-green text-[11px]">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block animate-pulse" />
                Live
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-400">Start Time</p>
                <p className="text-sm font-bold text-gray-800 mt-0.5 flex items-center justify-center gap-1">
                  <Clock size={13} className="text-blue-500" /> 09:00 AM
                </p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-400">Grace Period</p>
                <p className="text-sm font-bold text-gray-800 mt-0.5">10 mins</p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
              Subject Breakdown <Info size={13} className="text-gray-400" />
            </h3>
            <div className="space-y-3">
              {subjectAttendanceData.map((s, i) => (
                <div key={i}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-700 font-medium">{s.subject}</span>
                    <span className="text-gray-400">{s.present}/{s.total}</span>
                  </div>
                  <AttendanceBar percent={s.percent} height="h-1.5" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
