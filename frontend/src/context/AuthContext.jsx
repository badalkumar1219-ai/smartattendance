import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import {
  DEMO_USERS,
  addRegisteredStudentToSampleData,
} from '../utils/sampleData'
import {
  authApi,
  getStoredToken,
  getStoredUser,
  getStoredMode,
  setStoredSession,
  clearStoredSession,
} from '../services/api'
import { useMode } from './ModeContext'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const { mode, isDemo, loadingMode } = useMode()

  const [user, setUser] = useState(() => getStoredUser())
  const [token, setToken] = useState(() => getStoredToken())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Clear stale session automatically if server mode does not match session mode
  useEffect(() => {
    if (loadingMode) return
    const sessionMode = getStoredMode()
    if (user && sessionMode && sessionMode !== mode) {
      clearStoredSession()
      setUser(null)
      setToken(null)
    }
  }, [mode, loadingMode, user])

  const login = useCallback(
    async (email, password) => {
      setLoading(true)
      setError(null)
      try {
        const response = await authApi.login(email, password, mode)
        const { token: jwt, user: loggedInUser, mode: serverMode } = response.data
        setUser(loggedInUser)
        setToken(jwt)
        setStoredSession(jwt, loggedInUser, serverMode || mode)
        setLoading(false)
        return { ok: true, role: loggedInUser.role }
      } catch (err) {
        // Demo fallback ONLY permitted in Demo Mode; Live Mode never uses sample DEMO_USERS
        if (isDemo && err.code === 'NETWORK_ERROR') {
          const found = DEMO_USERS.find(
            (u) =>
              u.email.toLowerCase() === email.trim().toLowerCase() &&
              u.password === password
          )
          if (found) {
            const { password: _, ...safeUser } = found
            setUser(safeUser)
            setStoredSession(null, safeUser, 'demo')
            setLoading(false)
            return { ok: true, role: safeUser.role }
          }
        }

        setError(err.message || 'Invalid email or password.')
        setLoading(false)
        return { ok: false, error: err.message }
      }
    },
    [isDemo, mode]
  )

  const registerStudent = useCallback(
    async (payload, { autoSignIn = true } = {}) => {
      setLoading(true)
      setError(null)
      try {
        const response = await authApi.registerStudent({
          fullName: payload.fullName,
          studentId: payload.studentId,
          collegeEmail: payload.collegeEmail,
          department: payload.department,
          year: payload.year,
          profilePhoto: payload.profilePhoto,
          password: payload.password,
          mode,
        })

        const { token: jwt, user: registeredUser, mode: serverMode } = response.data

        // Only sync into frontend sampleData when running in Demo Mode
        let syncedStudent = null
        if (isDemo) {
          syncedStudent = addRegisteredStudentToSampleData(
            {
              ...registeredUser,
              profilePhoto: registeredUser.profilePhoto || payload.profilePhoto || null,
            },
            payload.password
          )
        }

        if (autoSignIn) {
          setUser(registeredUser)
          setToken(jwt)
          setStoredSession(jwt, registeredUser, serverMode || mode)
        }

        setLoading(false)
        return { ok: true, user: registeredUser, sampleStudent: syncedStudent }
      } catch (err) {
        setError(err.message || 'Registration failed.')
        setLoading(false)
        return {
          ok: false,
          error: err.message || 'Registration failed.',
          details: err.details || null,
        }
      }
    },
    [isDemo, mode]
  )

  const updateUser = useCallback(
    (patch) => {
      setUser((prev) => {
        if (!prev) return prev
        const next = { ...prev, ...patch }
        setStoredSession(getStoredToken(), next, getStoredMode() || mode)
        return next
      })
    },
    [mode]
  )

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await authApi.logout()
      }
    } catch {
      // Ignore logout API errors so local session always clears
    } finally {
      clearStoredSession()
      setUser(null)
      setToken(null)
      setError(null)
    }
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        error,
        setError,
        login,
        registerStudent,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
