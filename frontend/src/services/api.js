const rawApiBase = (import.meta.env.VITE_API_BASE_URL || '/api').trim().replace(/\/+$/, '')
const API_BASE =
  rawApiBase === '/api' || rawApiBase.endsWith('/api') || rawApiBase.endsWith('/api/v1')
    ? rawApiBase
    : `${rawApiBase}/api`
const TOKEN_STORAGE_KEY = 'smart_attend_token'
const USER_STORAGE_KEY = 'smart_attend_user'
const MODE_STORAGE_KEY = 'smart_attend_session_mode'

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function getStoredMode() {
  try {
    return localStorage.getItem(MODE_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredSession(token, user, mode = null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token)
    if (user) localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    if (mode) localStorage.setItem(MODE_STORAGE_KEY, mode)
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function clearStoredSession() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    localStorage.removeItem(USER_STORAGE_KEY)
    localStorage.removeItem(MODE_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export class ApiError extends Error {
  constructor(message, status, code, details = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

async function request(path, { method = 'GET', body, token, signal } = {}) {
  const headers = {}
  const authToken = token ?? getStoredToken()

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (err) {
    throw new ApiError('Unable to reach backend server', 0, 'NETWORK_ERROR', err)
  }

  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text()

  if (!response.ok) {
    const errorInfo = payload?.error || {}
    throw new ApiError(
      errorInfo.message || `Request failed with status ${response.status}`,
      response.status,
      errorInfo.code || 'REQUEST_FAILED',
      errorInfo.details || null
    )
  }

  return payload
}

export const authApi = {
  login: (email, password, mode = null) =>
    request('/auth/login', {
      method: 'POST',
      body: { email, password, ...(mode ? { mode } : {}) },
    }),
  registerStudent: (studentPayload) =>
    request('/auth/register', {
      method: 'POST',
      body: { ...studentPayload, role: 'student' },
    }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
}

export const studentsApi = {
  list: (params = {}) => {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        query.set(key, String(val))
      }
    })
    const qs = query.toString()
    return request(`/students${qs ? `?${qs}` : ''}`)
  },
  create: (studentPayload) =>
    request('/students', { method: 'POST', body: studentPayload }),
  getMyDashboard: () => request('/students/me/dashboard'),
  getMyFaceStatus: () => request('/students/me/face-status'),
  registerMyFace: (facePayload) =>
    request('/students/me/face-register', { method: 'POST', body: facePayload }),
}

export const attendanceApi = {
  list: (params = {}) => {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        query.set(key, String(val))
      }
    })
    const qs = query.toString()
    return request(`/attendance${qs ? `?${qs}` : ''}`)
  },
  getToday: () => request('/attendance/today'),
  markByFace: (payload) =>
    request('/attendance/face-mark', { method: 'POST', body: payload }),
  bulkMark: (payload) =>
    request('/attendance/bulk', { method: 'POST', body: payload }),
  exportCsv: async () => {
    const headers = {}
    const authToken = getStoredToken()
    if (authToken) headers.Authorization = `Bearer ${authToken}`
    const res = await fetch(`${API_BASE}/attendance/export?format=csv`, { headers })
    if (!res.ok) throw new ApiError('Failed to export attendance CSV', res.status)
    return res.text()
  },
}

export const teachersApi = {
  list: (params = {}) => {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        query.set(key, String(val))
      }
    })
    const qs = query.toString()
    return request(`/teachers${qs ? `?${qs}` : ''}`)
  },
  create: (payload) => request('/teachers', { method: 'POST', body: payload }),
  getMyDashboard: () => request('/teachers/me/dashboard'),
  getMyClasses: () => request('/teachers/me/classes'),
  getClassStudents: (classId) => request(`/teachers/classes/${classId}/students`),
}

export const configApi = {
  getMode: () => request('/config/mode'),
}

export const adminApi = {
  getDashboard: () => request('/admin/dashboard'),
  getDepartments: () => request('/admin/departments'),
  getReports: () => request('/admin/reports'),
  getAlerts: () => request('/admin/alerts'),
  resolveAlert: (id) => request(`/admin/alerts/${id}/resolve`, { method: 'PATCH' }),
  getSettings: () => request('/admin/settings'),
  updateSettings: (payload) =>
    request('/admin/settings', { method: 'PUT', body: payload }),
  switchMode: ({ mode, confirmPassword }) =>
    request('/admin/mode', {
      method: 'PATCH',
      body: { mode, confirmPassword },
    }),
}

export const chatApi = {
  getHistory: () => request('/chat/history'),
  sendMessage: (message) =>
    request('/chat', { method: 'POST', body: { message } }),
  clearHistory: () => request('/chat/history', { method: 'DELETE' }),
}
