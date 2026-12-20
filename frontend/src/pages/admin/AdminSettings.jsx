import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Save,
  BrainCircuit,
  Bell,
  Shield,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Lock,
  FlaskConical,
} from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import { useMode } from '../../context/ModeContext'
import { useAuth } from '../../context/AuthContext'
import { adminApi, getStoredToken } from '../../services/api'

function SettingSection({ icon: Icon, title, children }) {
  const handleSwitchMode = async (e) => {
    e.preventDefault()
    if (!confirmPassword) {
      setModeError('Enter your administrator password to confirm mode switch.')
      return
    }
    setSwitchingMode(true)
    setModeError('')
    try {
      await switchMode({ mode: targetMode, confirmPassword })
      await logout()
      navigate('/login', { replace: true })
    } catch (err) {
      setModeError(err.message || 'Unable to switch application mode.')
    } finally {
      setSwitchingMode(false)
    }
  }

  return (
    <div className="card p-5 space-y-4">
      <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100">
        <div className="p-2 rounded-lg bg-primary-50">
          <Icon size={16} className="text-primary-600" />
        </div>
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

function Toggle({ label, desc, checked, onChange }) {
  const handleSwitchMode = async (e) => {
    e.preventDefault()
    if (!confirmPassword) {
      setModeError('Enter your administrator password to confirm mode switch.')
      return
    }
    setSwitchingMode(true)
    setModeError('')
    try {
      await switchMode({ mode: targetMode, confirmPassword })
      await logout()
      navigate('/login', { replace: true })
    } catch (err) {
      setModeError(err.message || 'Unable to switch application mode.')
    } finally {
      setSwitchingMode(false)
    }
  }

  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-gray-800">{label}</p>
        <p className="text-xs text-gray-400">{desc}</p>
      </div>
      <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
        <input
          type="checkbox"
          checked={Boolean(checked)}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only peer"
        />
        <div className="w-10 h-5 bg-gray-200 rounded-full peer peer-checked:bg-primary-600 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5" />
      </label>
    </div>
  )
}

function Field({ label, value, onChange, type = 'text' }) {
  const handleSwitchMode = async (e) => {
    e.preventDefault()
    if (!confirmPassword) {
      setModeError('Enter your administrator password to confirm mode switch.')
      return
    }
    setSwitchingMode(true)
    setModeError('')
    try {
      await switchMode({ mode: targetMode, confirmPassword })
      await logout()
      navigate('/login', { replace: true })
    } catch (err) {
      setModeError(err.message || 'Unable to switch application mode.')
    } finally {
      setSwitchingMode(false)
    }
  }

  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1.5">{label}</label>
      <input
        type={type}
        value={value ?? ''}
        onChange={(e) => onChange(type === 'number' ? Number(e.target.value) : e.target.value)}
        className="input text-sm"
      />
    </div>
  )
}

export default function AdminSettings() {
  const navigate = useNavigate()
  const { mode, isDemo, allowRuntimeSwitch, switchMode } = useMode()
  const { logout } = useAuth()

  const [settings, setSettings] = useState(null)
  const [awsStatus, setAwsStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [error, setError] = useState('')

  const [targetMode, setTargetMode] = useState(mode === 'demo' ? 'live' : 'demo')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [switchingMode, setSwitchingMode] = useState(false)
  const [modeError, setModeError] = useState('')

  useEffect(() => {
    setTargetMode(mode === 'demo' ? 'live' : 'demo')
  }, [mode])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!getStoredToken()) {
        setLoading(false)
        return
      }
      try {
        const res = await adminApi.getSettings()
        if (!cancelled) {
          setSettings(res.data?.settings)
          setAwsStatus(res.data?.awsStatus)
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Unable to load settings.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    const handleSwitchMode = async (e) => {
    e.preventDefault()
    if (!confirmPassword) {
      setModeError('Enter your administrator password to confirm mode switch.')
      return
    }
    setSwitchingMode(true)
    setModeError('')
    try {
      await switchMode({ mode: targetMode, confirmPassword })
      await logout()
      navigate('/login', { replace: true })
    } catch (err) {
      setModeError(err.message || 'Unable to switch application mode.')
    } finally {
      setSwitchingMode(false)
    }
  }

  return () => {
      cancelled = true
    }
  }, [])

  const updateSection = (section, key, val) => {
    setSettings((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [key]: val,
      },
    }))
    setSavedMsg('')
  }

  const handleSave = async () => {
    if (!settings) return
    setSaving(true)
    setError('')
    setSavedMsg('')
    try {
      await adminApi.updateSettings(settings)
      setSavedMsg('System settings saved to backend.')
      setTimeout(() => setSavedMsg(''), 4000)
    } catch (err) {
      setError(err.message || 'Failed to save settings.')
    } finally {
      setSaving(false)
    }
  }

  const handleSwitchMode = async (e) => {
    e.preventDefault()
    if (!confirmPassword) {
      setModeError('Enter your administrator password to confirm mode switch.')
      return
    }
    setSwitchingMode(true)
    setModeError('')
    try {
      await switchMode({ mode: targetMode, confirmPassword })
      await logout()
      navigate('/login', { replace: true })
    } catch (err) {
      setModeError(err.message || 'Unable to switch application mode.')
    } finally {
      setSwitchingMode(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Settings"
        subtitle={
          awsStatus
            ? `Mode: ${awsStatus.mode} (${awsStatus.region})`
            : 'Configure the attendance system'
        }
        action={
          <button
            onClick={handleSave}
            disabled={saving || !settings}
            className="btn-primary text-xs gap-1.5"
          >
            <Save size={13} /> {saving ? 'Saving…' : 'Save Changes'}
          </button>
        }
      />

      {savedMsg && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-700 flex items-center gap-2">
          <CheckCircle2 size={15} /> {savedMsg}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle size={15} /> {error}
        </div>
      )}

      {loading || !settings ? (
        <div className="card p-8 text-center text-xs text-gray-400">Loading settings…</div>
      ) : (
        <div className="space-y-5">
          {/* Secure Mode Configuration */}
          <SettingSection icon={FlaskConical} title="Application Mode (Secure Configuration)">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-gray-50 border border-gray-100">
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  Active Environment: {isDemo ? 'Demo Mode (Sample Data)' : 'Live Mode (Database & AWS)'}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Demo and Live data are strictly isolated. Switching requires administrator password confirmation and re-authentication.
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  isDemo
                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                }`}
              >
                {isDemo ? 'DEMO MODE' : 'LIVE MODE'}
              </span>
            </div>

            {allowRuntimeSwitch ? (
              <form onSubmit={handleSwitchMode} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">
                    Target Mode
                  </label>
                  <select
                    value={targetMode}
                    onChange={(e) => setTargetMode(e.target.value)}
                    className="input text-sm"
                  >
                    <option value="live">Live Mode (Database & AWS)</option>
                    <option value="demo">Demo Mode (Sample Presentation Data)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">
                    Confirm Admin Password
                  </label>
                  <div className="relative">
                    <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Enter admin password"
                      className="input pl-9 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={switchingMode || targetMode === mode}
                  className="btn-primary text-xs py-2.5"
                >
                  {switchingMode
                    ? 'Switching…'
                    : `Switch to ${targetMode === 'demo' ? 'Demo' : 'Live'} Mode`}
                </button>
              </form>
            ) : (
              <p className="text-xs text-gray-500">
                Runtime mode switching is locked by server configuration (<code className="font-mono">ALLOW_MODE_SWITCH=false</code>). Change <code className="font-mono">APP_MODE</code> in <code className="font-mono">backend/.env</code>.
              </p>
            )}

            {modeError && (
              <p className="text-xs text-red-600 flex items-center gap-1.5">
                <AlertCircle size={14} /> {modeError}
              </p>
            )}
          </SettingSection>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SettingSection icon={BrainCircuit} title="AWS Rekognition">
            <Field
              label="AWS Region"
              value={settings.awsRekognition.region}
              onChange={(v) => updateSection('awsRekognition', 'region', v)}
            />
            <Field
              label="S3 Bucket Name"
              value={settings.awsRekognition.s3Bucket}
              onChange={(v) => updateSection('awsRekognition', 's3Bucket', v)}
            />
            <Field
              label="Collection ID"
              value={settings.awsRekognition.collectionId}
              onChange={(v) => updateSection('awsRekognition', 'collectionId', v)}
            />
            <Field
              label="Confidence Threshold"
              type="number"
              value={settings.awsRekognition.confidenceThreshold}
              onChange={(v) => updateSection('awsRekognition', 'confidenceThreshold', v)}
            />
            <Toggle
              label="Enable Face Liveness Detection"
              desc="Prevents photo spoofing using AWS liveness"
              checked={settings.awsRekognition.livenessDetection}
              onChange={(v) => updateSection('awsRekognition', 'livenessDetection', v)}
            />
          </SettingSection>

          <SettingSection icon={Sliders} title="Attendance Rules">
            <Field
              label="Minimum Attendance %"
              type="number"
              value={settings.attendanceRules.minAttendancePercent}
              onChange={(v) => updateSection('attendanceRules', 'minAttendancePercent', v)}
            />
            <Field
              label="Late Grace Period (min)"
              type="number"
              value={settings.attendanceRules.lateGraceMinutes}
              onChange={(v) => updateSection('attendanceRules', 'lateGraceMinutes', v)}
            />
            <Toggle
              label="Allow Manual Override"
              desc="Teachers can manually correct AI records"
              checked={settings.attendanceRules.allowManualOverride}
              onChange={(v) => updateSection('attendanceRules', 'allowManualOverride', v)}
            />
            <Toggle
              label="Notify Below Threshold"
              desc="Alert students below minimum attendance"
              checked={settings.attendanceRules.notifyBelowThreshold}
              onChange={(v) => updateSection('attendanceRules', 'notifyBelowThreshold', v)}
            />
            <Toggle
              label="Weekend Exclusion"
              desc="Skip weekends in attendance calculation"
              checked={settings.attendanceRules.weekendExclusion}
              onChange={(v) => updateSection('attendanceRules', 'weekendExclusion', v)}
            />
          </SettingSection>

          <SettingSection icon={Bell} title="Notifications">
            <Toggle
              label="Email Notifications"
              desc="Send alerts via email"
              checked={settings.notifications.emailNotifications}
              onChange={(v) => updateSection('notifications', 'emailNotifications', v)}
            />
            <Toggle
              label="SMS Alerts"
              desc="Send SMS for critical attendance drops"
              checked={settings.notifications.smsAlerts}
              onChange={(v) => updateSection('notifications', 'smsAlerts', v)}
            />
            <Toggle
              label="Weekly Digest"
              desc="Weekly attendance summary to faculty"
              checked={settings.notifications.weeklyDigest}
              onChange={(v) => updateSection('notifications', 'weeklyDigest', v)}
            />
            <Field
              label="Alert Email"
              type="email"
              value={settings.notifications.alertEmail}
              onChange={(v) => updateSection('notifications', 'alertEmail', v)}
            />
          </SettingSection>

          <SettingSection icon={Shield} title="Security & Access">
            <Toggle
              label="Two-Factor Authentication"
              desc="Require OTP on login"
              checked={settings.security.twoFactorAuth}
              onChange={(v) => updateSection('security', 'twoFactorAuth', v)}
            />
            <Toggle
              label="Audit Logging"
              desc="Log all admin actions"
              checked={settings.security.auditLogging}
              onChange={(v) => updateSection('security', 'auditLogging', v)}
            />
            <Field
              label="Session Timeout (minutes)"
              type="number"
              value={settings.security.sessionTimeoutMinutes}
              onChange={(v) => updateSection('security', 'sessionTimeoutMinutes', v)}
            />
            <Field
              label="Max Login Attempts"
              type="number"
              value={settings.security.maxLoginAttempts}
              onChange={(v) => updateSection('security', 'maxLoginAttempts', v)}
            />
          </SettingSection>
          </div>
        </div>
      )}
    </div>
  )
}
