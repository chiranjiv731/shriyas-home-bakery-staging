'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

type AdminAuthContextValue = {
  session: Session | null
  loading: boolean
  configError: string | null
  notice: string | null
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  clearNotice: () => void
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null)

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [configError, setConfigError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    let authEventReceived = false
    let unsubscribe: (() => void) | undefined
    const handleExpiredSession = () => setNotice('Your session expired. Please sign in again.')
    window.addEventListener('admin:session-expired', handleExpiredSession)
    try {
      const client = getSupabaseBrowserClient()
      const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
        authEventReceived = true
        if (active) {
          setSession(nextSession)
          setLoading(false)
        }
      })
      unsubscribe = () => data.subscription.unsubscribe()
      client.auth.getSession().then(({ data: sessionData, error }) => {
        if (!active) return
        if (error) setConfigError('We could not check your sign-in session. Refresh the page to try again.')
        if (!authEventReceived) setSession(sessionData.session)
        setLoading(false)
      }).catch(() => {
        if (!active) return
        setConfigError('We could not check your sign-in session. Refresh the page to try again.')
        setLoading(false)
      })
    } catch {
      setConfigError('Admin sign-in is not configured for this site.')
      setLoading(false)
    }
    return () => {
      active = false
      unsubscribe?.()
      window.removeEventListener('admin:session-expired', handleExpiredSession)
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    setNotice(null)
    try {
      const { data, error } = await getSupabaseBrowserClient().auth.signInWithPassword({ email, password })
      if (error || !data.session) return 'Sign-in failed. Check your email and password and try again.'
      setSession(data.session)
      return null
    } catch {
      return 'Admin sign-in is temporarily unavailable. Please try again.'
    }
  }, [])

  const signOut = useCallback(async () => {
    try {
      const { error } = await getSupabaseBrowserClient().auth.signOut()
      if (error) setNotice('Sign-out could not be confirmed. Please try again.')
    } catch {
      setNotice('Sign-out could not be confirmed. Please try again.')
    }
  }, [])

  const clearNotice = useCallback(() => setNotice(null), [])
  const value = useMemo(() => ({ session, loading, configError, notice, signIn, signOut, clearNotice }), [session, loading, configError, notice, signIn, signOut, clearNotice])

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>
}

export function useAdminAuth() {
  const value = useContext(AdminAuthContext)
  if (!value) throw new Error('useAdminAuth must be used inside AdminAuthProvider')
  return value
}
