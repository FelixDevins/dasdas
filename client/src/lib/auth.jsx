import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, settings: null, plan: null, usage: null })

  const apply = useCallback((payload) => {
    setState({
      loading: false,
      user: payload?.user || null,
      settings: payload?.settings || null,
      plan: payload?.plan || null,
      usage: payload?.usage || null,
    })
  }, [])

  const refresh = useCallback(async () => {
    const data = await api.get('/auth/me')
    apply(data)
    return data
  }, [apply])

  useEffect(() => {
    refresh().catch(() => setState((s) => ({ ...s, loading: false })))
  }, [refresh])

  const login = useCallback(async (email, password) => {
    const data = await api.post('/auth/login', { email, password })
    apply(data)
    return data
  }, [apply])

  const register = useCallback(async (name, email, password) => {
    const data = await api.post('/auth/register', { name, email, password })
    apply(data)
    return data
  }, [apply])

  const logout = useCallback(async () => {
    await api.post('/auth/logout')
    apply(null)
  }, [apply])

  const updateSettings = useCallback(async (patch) => {
    const data = await api.put('/account/settings', patch)
    setState((s) => ({ ...s, settings: data.settings }))
    return data.settings
  }, [])

  const value = useMemo(
    () => ({ ...state, login, register, logout, refresh, updateSettings, apply }),
    [state, login, register, logout, refresh, updateSettings, apply],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth precisa estar dentro de AuthProvider')
  return ctx
}
