import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  BrainCircuit,
  AlertCircle,
  UserPlus,
  FlaskConical,
  Radio,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useMode } from '../context/ModeContext'
import { ModeBadge } from '../components/common/ModeIndicator'
import clsx from 'clsx'

const ROLE_TABS = [
  { role: 'student', label: 'Student',  color: 'blue'   },
  { role: 'teacher', label: 'Teacher',  color: 'purple' },
  { role: 'admin',   label: 'Admin',    color: 'slate'  },
]

const DEMO_CREDS = {
  student: { email: 'student@demo.com', password: 'demo123' },
  teacher: { email: 'teacher@demo.com', password: 'demo123' },
  admin:   { email: 'admin@demo.com',   password: 'demo123' },
}

const tabActiveClass = {
  student: 'bg-blue-600 text-white',
  teacher: 'bg-purple-600 text-white',
  admin:   'bg-slate-700 text-white',
}

export default function LoginPage() {
  const { mode, isDemo, allowRuntimeSwitch, selectFrontMode, loadingMode } = useMode()
  const [activeRole, setActiveRole] = useState('student')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const { login, loading, error, setError } = useAuth()
  const navigate = useNavigate()

  // Pre-fill demo credentials ONLY when Demo Mode is active
  useEffect(() => {
    if (loadingMode) return
    if (isDemo) {
      setEmail(DEMO_CREDS[activeRole].email)
      setPassword(DEMO_CREDS[activeRole].password)
    } else {
      setEmail('')
      setPassword('')
    }
  }, [isDemo, loadingMode, activeRole])

  const handleModeSelect = (targetMode) => {
    if (!allowRuntimeSwitch || targetMode === mode) return
    setError(null)
    selectFrontMode(targetMode)
  }

  const handleTabChange = (role) => {
    setActiveRole(role)
    setError(null)
    if (isDemo) {
      setEmail(DEMO_CREDS[role].email)
      setPassword(DEMO_CREDS[role].password)
    } else {
      setEmail('')
      setPassword('')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const result = await login(email, password)
    if (result.ok) navigate(`/${result.role}`)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-blue-100 rounded-full blur-3xl opacity-50" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-indigo-100 rounded-full blur-3xl opacity-50" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary-600 shadow-lg mb-3">
            <BrainCircuit className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">SmartAttend</h1>
          <p className="text-sm text-gray-500 mt-1">AI-Powered Attendance System</p>
          <div className="mt-3 flex justify-center">
            <ModeBadge />
          </div>
        </div>

        {/* Two Front-Screen Mode Options: Demo Mode vs Real-Time */}
        <div className="grid grid-cols-2 gap-2.5 mb-4">
          <button
            type="button"
            onClick={() => handleModeSelect('demo')}
            disabled={!allowRuntimeSwitch && !isDemo}
            className={clsx(
              'p-3 rounded-xl border text-left transition-all duration-200 flex items-start gap-2.5',
              isDemo
                ? 'bg-amber-50 border-amber-400 shadow-sm ring-2 ring-amber-200'
                : 'bg-white border-gray-200 hover:border-amber-300 hover:bg-amber-50/40',
              !allowRuntimeSwitch && !isDemo && 'opacity-50 cursor-not-allowed'
            )}
          >
            <div
              className={clsx(
                'p-2 rounded-lg flex-shrink-0',
                isDemo ? 'bg-amber-200/70 text-amber-800' : 'bg-gray-100 text-gray-500'
              )}
            >
              <FlaskConical size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-900">Demo Mode</p>
              <p className="text-[11px] text-gray-500 leading-tight mt-0.5">
                Sample presentation data
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleModeSelect('live')}
            disabled={!allowRuntimeSwitch && isDemo}
            className={clsx(
              'p-3 rounded-xl border text-left transition-all duration-200 flex items-start gap-2.5',
              !isDemo
                ? 'bg-emerald-50 border-emerald-400 shadow-sm ring-2 ring-emerald-200'
                : 'bg-white border-gray-200 hover:border-emerald-300 hover:bg-emerald-50/40',
              !allowRuntimeSwitch && isDemo && 'opacity-50 cursor-not-allowed'
            )}
          >
            <div
              className={clsx(
                'p-2 rounded-lg flex-shrink-0',
                !isDemo ? 'bg-emerald-200/70 text-emerald-800' : 'bg-gray-100 text-gray-500'
              )}
            >
              <Radio size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-900">Real-Time</p>
              <p className="text-[11px] text-gray-500 leading-tight mt-0.5">
                Live database &amp; AWS
              </p>
            </div>
          </button>
        </div>

        <div className="card overflow-hidden shadow-xl">
          <div className="flex border-b border-gray-100">
            {ROLE_TABS.map((t) => (
              <button
                key={t.role}
                type="button"
                onClick={() => handleTabChange(t.role)}
                className={clsx(
                  'flex-1 py-3.5 text-sm font-medium transition-all duration-200',
                  activeRole === t.role
                    ? tabActiveClass[t.role]
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-7">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-gray-900 capitalize">{activeRole} Login</h2>
              <p className="text-xs text-gray-400 mt-0.5">
                {isDemo
                  ? 'Demo credentials are pre-filled for presentation'
                  : 'Real-Time mode: sign in with your registered account'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="input pl-10"
                    placeholder="Enter your email"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input pl-10 pr-10"
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-lg text-red-600">
                  <AlertCircle size={15} className="flex-shrink-0" />
                  <p className="text-xs">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className={clsx(
                  'w-full py-2.5 rounded-lg font-semibold text-sm text-white transition-all duration-200 mt-2 flex items-center justify-center gap-2',
                  activeRole === 'student'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : activeRole === 'teacher'
                      ? 'bg-purple-600 hover:bg-purple-700'
                      : 'bg-slate-700 hover:bg-slate-800',
                  loading && 'opacity-70 cursor-not-allowed'
                )}
              >
                {loading
                  ? 'Signing in…'
                  : `Sign in as ${activeRole.charAt(0).toUpperCase() + activeRole.slice(1)}`}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-gray-100 flex items-center justify-between text-xs">
              <span className="text-gray-500">New student?</span>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 font-semibold text-primary-600 hover:text-primary-700"
              >
                <UserPlus size={14} /> Register Student Account
              </Link>
            </div>

            {isDemo && (
              <div className="mt-3 p-3 bg-amber-50 rounded-lg border border-amber-200">
                <p className="text-[11px] text-amber-800 text-center">
                  <span className="font-semibold">Demo Mode: </span>
                  Sample presentation data is active and isolated from the live database.
                </p>
              </div>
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
