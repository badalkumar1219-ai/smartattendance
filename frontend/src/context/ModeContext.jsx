import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import {
  configApi,
  adminApi,
  getStoredMode,
  getStoredToken,
  clearStoredSession,
} from '../services/api'

const ModeContext = createContext(null)

function buildModeDescriptor(mode, awsConfigured = false, allowRuntimeSwitch = true) {
  const isDemo = mode === 'demo'
  return {
    mode: isDemo ? 'demo' : 'live',
    label: isDemo
      ? 'Demo Mode (Sample Presentation Data)'
      : 'Real-Time Mode (Database & AWS)',
    isDemo,
    isLive: !isDemo,
    awsEnabled: !isDemo && awsConfigured,
    allowRuntimeSwitch,
  }
}

export function ModeProvider({ children }) {
  const [serverDefault, setServerDefault] = useState({
    mode: 'live',
    awsConfigured: false,
    allowRuntimeSwitch: true,
  })
  const [selectedMode, setSelectedMode] = useState(() => {
    const storedToken = getStoredToken()
    const storedMode = getStoredMode()
    return storedToken && storedMode ? storedMode : null
  })
  const [loadingMode, setLoadingMode] = useState(true)
  const [modeError, setModeError] = useState('')

  const refreshMode = useCallback(async () => {
    setModeError('')
    try {
      const res = await configApi.getMode()
      if (res?.data) {
        setServerDefault({
          mode: res.data.mode,
          awsConfigured: Boolean(res.data.awsEnabled),
          allowRuntimeSwitch: res.data.allowRuntimeSwitch !== false,
        })
      }
    } catch (err) {
      setModeError(err.message || 'Unable to verify server application mode.')
    } finally {
      setLoadingMode(false)
    }
  }, [])

  useEffect(() => {
    refreshMode()
  }, [refreshMode])

  const effectiveMode =
    serverDefault.allowRuntimeSwitch && selectedMode
      ? selectedMode
      : serverDefault.mode

  const modeState = buildModeDescriptor(
    effectiveMode,
    serverDefault.awsConfigured,
    serverDefault.allowRuntimeSwitch
  )

  const selectFrontMode = useCallback(
    (nextMode) => {
      if (!serverDefault.allowRuntimeSwitch) return false
      const normalized = nextMode === 'demo' ? 'demo' : 'live'
      setSelectedMode(normalized)
      // Ensure switching on the front screen never reuses a session from the other mode
      if (getStoredMode() && getStoredMode() !== normalized) {
        clearStoredSession()
      }
      return true
    },
    [serverDefault.allowRuntimeSwitch]
  )

  const switchMode = useCallback(async ({ mode, confirmPassword }) => {
    const res = await adminApi.switchMode({ mode, confirmPassword })
    const next = res.data
    setServerDefault((prev) => ({
      ...prev,
      mode: next.mode,
      awsConfigured: Boolean(next.awsEnabled),
      allowRuntimeSwitch: next.allowRuntimeSwitch !== false,
    }))
    setSelectedMode(next.mode)
    clearStoredSession()
    try {
      localStorage.removeItem('smart_attend_registered_students')
    } catch {
      // Ignore storage error
    }
    return next
  }, [])

  return (
    <ModeContext.Provider
      value={{
        ...modeState,
        loadingMode,
        modeError,
        refreshMode,
        selectFrontMode,
        switchMode,
      }}
    >
      {children}
    </ModeContext.Provider>
  )
}

export function useMode() {
  const ctx = useContext(ModeContext)
  if (!ctx) throw new Error('useMode must be used inside ModeProvider')
  return ctx
}
