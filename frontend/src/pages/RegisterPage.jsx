import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BrainCircuit, ArrowLeft, CheckCircle2, Sparkles } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ModeBadge } from '../components/common/ModeIndicator'
import StudentRegistrationForm from '../components/students/StudentRegistrationForm'

export default function RegisterPage() {
  const { registerStudent, loading } = useAuth()
  const navigate = useNavigate()
  const [registeredUser, setRegisteredUser] = useState(null)

  const handleRegister = async (payload) => {
    const res = await registerStudent(payload, { autoSignIn: true })
    if (res.ok) {
      setRegisteredUser(res.user)
    }
    return res
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50 flex items-center justify-center p-4 py-10">
      {/* Background decoration */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-blue-100 rounded-full blur-3xl opacity-50" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-indigo-100 rounded-full blur-3xl opacity-50" />
      </div>

      <div className="relative w-full max-w-xl">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary-600 shadow-lg mb-3">
            <BrainCircuit className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Student Registration</h1>
          <p className="text-sm text-gray-500 mt-1">
            Enroll in SmartAttend with your academic profile and face photo
          </p>
          <div className="mt-3 flex justify-center">
            <ModeBadge />
          </div>
        </div>

        <div className="card shadow-xl overflow-hidden">
          <div className="bg-gradient-to-r from-primary-600 to-indigo-600 px-7 py-4 text-white flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">New Student Enrollment</p>
              <p className="text-xs text-blue-100 mt-0.5">
                Your photo is securely prepared for AWS Rekognition attendance
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-white/15 px-2.5 py-1 rounded-full">
              <Sparkles size={12} /> AI Face ID
            </span>
          </div>

          <div className="p-7">
            {registeredUser ? (
              <div className="text-center py-6 space-y-4">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 text-green-600 mx-auto">
                  <CheckCircle2 size={34} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Registration Complete!</h2>
                  <p className="text-sm text-gray-500 mt-1">
                    Welcome, <span className="font-semibold text-gray-800">{registeredUser.name}</span> ({registeredUser.rollNo})
                  </p>
                </div>

                <div className="bg-gray-50 rounded-xl p-4 text-left border border-gray-100 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-gray-400">Department</p>
                    <p className="font-semibold text-gray-800">{registeredUser.department}</p>
                  </div>
                  <div>
                    <p className="text-gray-400">Year</p>
                    <p className="font-semibold text-gray-800">{registeredUser.year}</p>
                  </div>
                  <div>
                    <p className="text-gray-400">College Email</p>
                    <p className="font-semibold text-gray-800 truncate">{registeredUser.email}</p>
                  </div>
                  <div>
                    <p className="text-gray-400">Face Recognition</p>
                    <p className="font-semibold text-green-600">
                      {registeredUser.faceRegistered ? 'Indexed & Ready' : 'Pending'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/student')}
                  className="btn-primary w-full py-2.5 font-semibold"
                >
                  Continue to Student Dashboard
                </button>
              </div>
            ) : (
              <>
                <StudentRegistrationForm
                  mode="self"
                  loading={loading}
                  onSubmit={handleRegister}
                />

                <div className="mt-6 pt-5 border-t border-gray-100 flex items-center justify-between text-xs">
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 font-medium text-gray-500 hover:text-gray-800 transition-colors"
                  >
                    <ArrowLeft size={14} /> Back to Sign In
                  </Link>
                  <span className="text-gray-400">
                    Already enrolled?{' '}
                    <Link to="/login" className="text-primary-600 font-semibold hover:underline">
                      Sign in
                    </Link>
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-5">
          Powered by AWS Rekognition · Smart AI Attendance
        </p>
      </div>
    </div>
  )
}
