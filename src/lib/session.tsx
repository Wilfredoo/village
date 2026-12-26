import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { api, type Contact, type Invite, type Profile, type Tag } from './api'

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'needsInvite'; session: Session }
  | { status: 'ready'; session: Session; profile: Profile }

const AuthCtx = createContext<{ state: AuthState; refreshProfile: () => Promise<void> } | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  const load = useCallback(async (session: Session | null) => {
    if (!session) return setState({ status: 'signedOut' })
    try {
      const profile = await api.myProfile(session.user.id)
      setState(profile ? { status: 'ready', session, profile } : { status: 'needsInvite', session })
    } catch {
      setState({ status: 'needsInvite', session })
    }
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') load(session)
    })
    return () => data.subscription.unsubscribe()
  }, [load])

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    await load(data.session)
  }, [load])

  return <AuthCtx.Provider value={{ state, refreshProfile }}>{children}</AuthCtx.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}

export function useProfile(): Profile {
  const { state } = useAuth()
  if (state.status !== 'ready') throw new Error('not ready')
  return state.profile
}

// ── village data shared across screens, refreshed gently in the background ──

type VillageData = {
  contacts: Contact[]
  invites: Invite[]
  tags: Tag[]
  loaded: boolean
  error: string | null
  refresh: () => Promise<void>
}

const DataCtx = createContext<VillageData | null>(null)
const POLL_MS = 30_000

export function VillageDataProvider({ children }: { children: ReactNode }) {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const [c, i, t] = await Promise.all([api.myContacts(), api.myInvites(), api.tags()])
      setContacts(c)
      setInvites(i)
      setTags(t)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      inFlight.current = false
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    refresh()
    const id = setInterval(() => document.visibilityState === 'visible' && refresh(), POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  return (
    <DataCtx.Provider value={{ contacts, invites, tags, loaded, error, refresh }}>{children}</DataCtx.Provider>
  )
}

export function useVillage() {
  const ctx = useContext(DataCtx)
  if (!ctx) throw new Error('useVillage outside VillageDataProvider')
  return ctx
}

/** Re-render every `ms` so countdowns and fading stay current. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}
