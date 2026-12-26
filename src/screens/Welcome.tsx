import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { api, friendly } from '../lib/api'
import { useAuth } from '../lib/session'
import { USERNAME } from '../lib/rules'
import { randomAvatar, Avatar, type AvatarSpec } from '../components/Avatar'
import { ErrorNote } from '../components/ui'

const PENDING = 'village.pendingJoin'
let autoClaimed = false // once per page load (React dev mode runs effects twice)
type Pending = { code: string; username: string; avatar: AvatarSpec }

const readPending = (): Partial<Pending> => {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? '{}')
  } catch {
    return {}
  }
}

/** Signed out: join with an invite code, or sign back in. No phone number, ever. */
export function Welcome() {
  const [mode, setMode] = useState<'join' | 'signin'>(readPending().code ? 'signin' : 'join')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState(readPending().code ?? '')
  const [username, setUsername] = useState(readPending().username ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNote(null)
    if (mode === 'join') {
      const u = username.trim().toLowerCase()
      if (!USERNAME.test(u)) return setError('Usernames are 3–20 letters, numbers or _.')
      if (password.length < 10) return setError('Use at least 10 characters for your password.')
      localStorage.setItem(PENDING, JSON.stringify({ code: code.trim(), username: u, avatar: randomAvatar() }))
    }
    setBusy(true)
    try {
      if (mode === 'join') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password })
        if (error) throw error
        if (!data.session) {
          setNote('Check your email to confirm, then sign in here. Your code and name are saved.')
          setMode('signin')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      }
    } catch (err) {
      setError(friendly(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="welcome">
      <h1 className="wordmark">Village</h1>
      <p className="tagline">A small place for the people who matter.</p>
      <form className="card form" onSubmit={submit}>
        <div className="seg">
          <button type="button" className={mode === 'join' ? 'on' : ''} onClick={() => setMode('join')}>
            I have an invite
          </button>
          <button type="button" className={mode === 'signin' ? 'on' : ''} onClick={() => setMode('signin')}>
            Sign in
          </button>
        </div>
        {mode === 'join' && (
          <>
            <label>
              Invite code
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="VLG-XXXXXXXX" autoCapitalize="characters" required />
            </label>
            <label>
              Username
              <input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} placeholder="how friends find you" autoCapitalize="none" autoCorrect="off" required />
            </label>
          </>
        )}
        <label>
          Email <small>private — never shown to anyone</small>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'join' ? 'new-password' : 'current-password'} required />
        </label>
        <ErrorNote error={error} />
        {note && <p className="note">{note}</p>}
        <button className="primary" disabled={busy}>
          {busy ? '…' : mode === 'join' ? 'Move in' : 'Come home'}
        </button>
      </form>
    </main>
  )
}

/** Signed in but not yet a villager (e.g. confirmed email first): turn the code into a home. */
export function ClaimInvite() {
  const { refreshProfile } = useAuth()
  const pending = readPending()
  const [code, setCode] = useState(pending.code ?? '')
  const [username, setUsername] = useState(pending.username ?? '')
  const [avatar] = useState<AvatarSpec>(pending.avatar ?? randomAvatar())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Coming straight from "Move in": finish joining without asking twice.
  useEffect(() => {
    if (autoClaimed || !pending.code || !pending.username) return
    autoClaimed = true
    void claim(pending.code, pending.username)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    await claim(code, username)
  }

  async function claim(code: string, username: string) {
    setError(null)
    const u = username.trim().toLowerCase()
    if (!USERNAME.test(u)) return setError('Usernames are 3–20 letters, numbers or _.')
    setBusy(true)
    try {
      await api.claimInvite(code, u, avatar)
      localStorage.removeItem(PENDING)
      await refreshProfile()
    } catch (err) {
      setError(friendly(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="welcome">
      <h1 className="wordmark">Village</h1>
      <form className="card form" onSubmit={submit}>
        <div className="claim-avatar">
          <Avatar spec={avatar} size={88} />
          <small>You can change how you look later.</small>
        </div>
        <label>
          Invite code
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required />
        </label>
        <label>
          Username
          <input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} autoCapitalize="none" required />
        </label>
        <ErrorNote error={error} />
        <button className="primary" disabled={busy}>
          {busy ? '…' : 'Move in'}
        </button>
        <button type="button" className="link" onClick={() => supabase.auth.signOut()}>
          Sign out
        </button>
      </form>
    </main>
  )
}

export function NotConfigured() {
  return (
    <main className="welcome">
      <h1 className="wordmark">Village</h1>
      <div className="card">
        <p>The app isn't connected to its database yet.</p>
        <p>
          Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (see the README), then rebuild.
        </p>
      </div>
    </main>
  )
}
