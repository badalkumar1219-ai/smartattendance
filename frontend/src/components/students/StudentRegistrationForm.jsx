import { useState, useRef } from 'react'
import {
  User,
  Hash,
  Mail,
  Building2,
  GraduationCap,
  Camera,
  Upload,
  X,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react'
import clsx from 'clsx'
import { DEPARTMENTS, ACADEMIC_YEARS } from '../../utils/sampleData'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const STUDENT_ID_RE = /^[A-Za-z0-9_-]{4,20}$/
const MAX_PHOTO_BYTES = 2 * 1024 * 1024
const ACCEPTED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Failed to read image file'))
    reader.readAsDataURL(file)
  })
}

export default function StudentRegistrationForm({
  mode = 'self', // 'self' | 'admin'
  onSubmit,
  onCancel,
  loading = false,
  submitLabel,
}) {
  const [values, setValues] = useState({
    fullName: '',
    studentId: '',
    collegeEmail: '',
    department: '',
    year: '',
    profilePhoto: '',
    password: '',
  })
  const [photoMeta, setPhotoMeta] = useState(null)
  const [touched, setTouched] = useState({})
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef(null)

  const validateField = (name, val) => {
    switch (name) {
      case 'fullName': {
        const trimmed = (val || '').trim()
        if (!trimmed) return 'Full name is required.'
        if (trimmed.length < 2) return 'Full name must be at least 2 characters.'
        if (!/^[A-Za-z.\s'-]+$/.test(trimmed)) {
          return 'Full name should contain letters and spaces only.'
        }
        return ''
      }
      case 'studentId': {
        const trimmed = (val || '').trim()
        if (!trimmed) return 'Student ID is required.'
        if (!STUDENT_ID_RE.test(trimmed)) {
          return 'Use 4–20 alphanumeric characters (e.g., CS2024001).'
        }
        return ''
      }
      case 'collegeEmail': {
        const trimmed = (val || '').trim()
        if (!trimmed) return 'College email is required.'
        if (!EMAIL_RE.test(trimmed)) return 'Enter a valid college email address.'
        return ''
      }
      case 'department':
        return val ? '' : 'Please select a department.'
      case 'year':
        return val ? '' : 'Please select an academic year.'
      case 'profilePhoto':
        return val ? '' : 'Profile photo is required for face recognition.'
      case 'password':
        if (mode === 'admin' && !val) return ''
        if (!val) return 'Password is required.'
        if (val.length < 6) return 'Password must be at least 6 characters.'
        return ''
      default:
        return ''
    }
  }

  const validateAll = (nextValues = values) => {
    const fields = [
      'fullName',
      'studentId',
      'collegeEmail',
      'department',
      'year',
      'profilePhoto',
      ...(mode === 'self' ? ['password'] : []),
    ]
    const nextErrors = {}
    for (const f of fields) {
      const msg = validateField(f, nextValues[f])
      if (msg) nextErrors[f] = msg
    }
    if (mode === 'admin' && nextValues.password) {
      const pwMsg = validateField('password', nextValues.password)
      if (pwMsg) nextErrors.password = pwMsg
    }
    return nextErrors
  }

  const handleChange = (field, rawValue) => {
    const val = field === 'studentId' ? rawValue.toUpperCase() : rawValue
    const nextValues = { ...values, [field]: val }
    setValues(nextValues)
    setServerError('')

    if (touched[field]) {
      const fieldError = validateField(field, val)
      setErrors((prev) => ({ ...prev, [field]: fieldError }))
    }
  }

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }))
    const msg = validateField(field, values[field])
    setErrors((prev) => ({ ...prev, [field]: msg }))
  }

  const handlePhotoFile = async (file) => {
    if (!file) return
    setTouched((prev) => ({ ...prev, profilePhoto: true }))
    setServerError('')

    if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
      setErrors((prev) => ({
        ...prev,
        profilePhoto: 'Please upload a PNG, JPG, or WebP image.',
      }))
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setErrors((prev) => ({
        ...prev,
        profilePhoto: 'Image size must be 2MB or less.',
      }))
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setValues((prev) => ({ ...prev, profilePhoto: dataUrl }))
      setPhotoMeta({
        name: file.name,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
      })
      setErrors((prev) => ({ ...prev, profilePhoto: '' }))
    } catch {
      setErrors((prev) => ({
        ...prev,
        profilePhoto: 'Unable to read the selected image.',
      }))
    }
  }

  const clearPhoto = () => {
    setValues((prev) => ({ ...prev, profilePhoto: '' }))
    setPhotoMeta(null)
    setTouched((prev) => ({ ...prev, profilePhoto: true }))
    setErrors((prev) => ({
      ...prev,
      profilePhoto: 'Profile photo is required for face recognition.',
    }))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')

    const allTouched = {
      fullName: true,
      studentId: true,
      collegeEmail: true,
      department: true,
      year: true,
      profilePhoto: true,
      password: true,
    }
    setTouched(allTouched)

    const validationErrors = validateAll(values)
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length > 0) {
      return
    }

    const payload = {
      fullName: values.fullName.trim(),
      studentId: values.studentId.trim().toUpperCase(),
      collegeEmail: values.collegeEmail.trim().toLowerCase(),
      department: values.department,
      year: values.year,
      profilePhoto: values.profilePhoto,
      ...(values.password ? { password: values.password } : {}),
    }

    const result = await onSubmit(payload)
    if (result && !result.ok) {
      if (result.details?.errors && Array.isArray(result.details.errors)) {
        const mapped = {}
        for (const err of result.details.errors) {
          if (err.field) mapped[err.field] = err.message
        }
        setErrors((prev) => ({ ...prev, ...mapped }))
      }
      setServerError(result.error || 'Could not complete registration. Please check your details.')
    }
  }

  const inputClass = (field) =>
    clsx(
      'input pl-10',
      touched[field] && errors[field]
        ? 'border-red-400 focus:ring-red-400 bg-red-50/30'
        : touched[field] && !errors[field] && values[field]
          ? 'border-green-300'
          : ''
    )

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {/* Profile Photo Upload */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-xs font-semibold text-gray-700">
            Profile Photo <span className="text-red-500">*</span>
          </label>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-600">
            <ShieldCheck size={12} /> AWS Rekognition Ready
          </span>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragActive(false)
            const dropped = e.dataTransfer.files?.[0]
            handlePhotoFile(dropped)
          }}
          className={clsx(
            'rounded-xl border-2 border-dashed p-4 transition-all duration-200',
            dragActive
              ? 'border-primary-500 bg-primary-50/60'
              : touched.profilePhoto && errors.profilePhoto
                ? 'border-red-300 bg-red-50/40'
                : values.profilePhoto
                  ? 'border-green-200 bg-green-50/30'
                  : 'border-gray-200 bg-gray-50/60 hover:border-primary-300'
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handlePhotoFile(e.target.files?.[0])}
          />

          {values.profilePhoto ? (
            <div className="flex items-center gap-4">
              <div className="relative flex-shrink-0">
                <img
                  src={values.profilePhoto}
                  alt="Student preview"
                  className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-sm"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-green-500 text-white flex items-center justify-center shadow">
                  <CheckCircle2 size={12} />
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">
                  {photoMeta?.name || 'Profile photo selected'}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {photoMeta ? `${photoMeta.sizeKb} KB · Ready for face indexing` : 'Ready for face indexing'}
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-medium text-primary-600 hover:text-primary-700"
                  >
                    Change photo
                  </button>
                  <span className="text-gray-300">•</span>
                  <button
                    type="button"
                    onClick={clearPhoto}
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-500 hover:text-red-600"
                  >
                    <X size={12} /> Remove
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center gap-4 text-left"
            >
              <div className="w-14 h-14 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-400 shadow-sm flex-shrink-0">
                <Camera size={22} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-800 flex items-center gap-1.5">
                  <Upload size={14} className="text-primary-600" />
                  Click to upload or drag & drop
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Clear front-facing photo (PNG, JPG, WebP up to 2MB)
                </p>
              </div>
            </button>
          )}
        </div>

        {touched.profilePhoto && errors.profilePhoto && (
          <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
            <AlertCircle size={12} /> {errors.profilePhoto}
          </p>
        )}
      </div>

      {/* Full Name & Student ID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="reg-fullName" className="block text-xs font-semibold text-gray-700 mb-1.5">
            Full Name <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              id="reg-fullName"
              type="text"
              value={values.fullName}
              onChange={(e) => handleChange('fullName', e.target.value)}
              onBlur={() => handleBlur('fullName')}
              placeholder="e.g., Ananya Sharma"
              className={inputClass('fullName')}
            />
          </div>
          {touched.fullName && errors.fullName && (
            <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>
          )}
        </div>

        <div>
          <label htmlFor="reg-studentId" className="block text-xs font-semibold text-gray-700 mb-1.5">
            Student ID <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Hash size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              id="reg-studentId"
              type="text"
              value={values.studentId}
              onChange={(e) => handleChange('studentId', e.target.value)}
              onBlur={() => handleBlur('studentId')}
              placeholder="e.g., CS2024015"
              className={clsx(inputClass('studentId'), 'font-mono uppercase')}
            />
          </div>
          {touched.studentId && errors.studentId && (
            <p className="mt-1 text-xs text-red-600">{errors.studentId}</p>
          )}
        </div>
      </div>

      {/* College Email */}
      <div>
        <label htmlFor="reg-email" className="block text-xs font-semibold text-gray-700 mb-1.5">
          College Email <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            id="reg-email"
            type="email"
            value={values.collegeEmail}
            onChange={(e) => handleChange('collegeEmail', e.target.value)}
            onBlur={() => handleBlur('collegeEmail')}
            placeholder="e.g., ananya.sharma@university.edu"
            className={inputClass('collegeEmail')}
          />
        </div>
        {touched.collegeEmail && errors.collegeEmail && (
          <p className="mt-1 text-xs text-red-600">{errors.collegeEmail}</p>
        )}
      </div>

      {/* Department & Year */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="reg-dept" className="block text-xs font-semibold text-gray-700 mb-1.5">
            Department <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Building2 size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <select
              id="reg-dept"
              value={values.department}
              onChange={(e) => handleChange('department', e.target.value)}
              onBlur={() => handleBlur('department')}
              className={inputClass('department')}
            >
              <option value="">Select department</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
          {touched.department && errors.department && (
            <p className="mt-1 text-xs text-red-600">{errors.department}</p>
          )}
        </div>

        <div>
          <label htmlFor="reg-year" className="block text-xs font-semibold text-gray-700 mb-1.5">
            Academic Year <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <GraduationCap size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <select
              id="reg-year"
              value={values.year}
              onChange={(e) => handleChange('year', e.target.value)}
              onBlur={() => handleBlur('year')}
              className={inputClass('year')}
            >
              <option value="">Select year</option>
              {ACADEMIC_YEARS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
          {touched.year && errors.year && (
            <p className="mt-1 text-xs text-red-600">{errors.year}</p>
          )}
        </div>
      </div>

      {/* Password (required for self registration, optional in admin modal) */}
      <div>
        <label htmlFor="reg-password" className="block text-xs font-semibold text-gray-700 mb-1.5">
          {mode === 'self' ? (
            <>
              Account Password <span className="text-red-500">*</span>
            </>
          ) : (
            'Initial Password (optional — defaults to demo123)'
          )}
        </label>
        <div className="relative">
          <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            id="reg-password"
            type={showPassword ? 'text' : 'password'}
            value={values.password}
            onChange={(e) => handleChange('password', e.target.value)}
            onBlur={() => handleBlur('password')}
            placeholder={
              mode === 'self'
                ? 'Create a password (min. 6 characters)'
                : 'Leave blank to use default password'
            }
            className={clsx(inputClass('password'), 'pr-10')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        {touched.password && errors.password && (
          <p className="mt-1 text-xs text-red-600">{errors.password}</p>
        )}
      </div>

      {/* Server Error */}
      {serverError && (
        <div className="flex items-start gap-2.5 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700">
          <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed">{serverError}</p>
        </div>
      )}

      {/* Actions */}
      <div className={clsx('flex gap-3 pt-1', onCancel ? 'justify-end' : '')}>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="btn-secondary"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          className={clsx(
            'btn-primary py-2.5 font-semibold',
            onCancel ? 'px-6' : 'w-full'
          )}
        >
          {loading ? (
            <>
              <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
              Registering…
            </>
          ) : (
            submitLabel || (mode === 'self' ? 'Complete Student Registration' : 'Register Student')
          )}
        </button>
      </div>
    </form>
  )
}
