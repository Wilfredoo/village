import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { api } from '../lib/api'
import { useAuth, useProfile } from '../lib/session'
import { USERNAME } from '../lib/rules'
import { Avatar, AVATAR_COLORS, AVATAR_FACES, AVATAR_HATS, AVATAR_SKINS, type AvatarSpec } from '../components/Avatar'
import { CornerLink, ErrorNote, Icon } from '../components/ui'

const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL as string | undefined

export function Settings() {
  const me = useProfile()
  const { refreshProfile } = useAuth()
  const [avatar, setAvatar] = useState<AvatarSpec>(me.avatar)
  const [username, setUsername] = useState(me.username)
  const [codes, setCodes] = useState<{ code: string; used_at: string | null }[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState('')

  useEffect(() => {
    api.inviteCodes().then(setCodes).catch((e) => setError(e.message))
  }, [])

  const dirty = username !== me.username || JSON.stringify(avatar) !== JSON.stringify(me.avatar)

  async function save() {
    setError(null)
    const u = username.trim().toLowerCase()
    if (!USERNAME.test(u)) return setError('Usernames are 3–20 letters, numbers or _.')
    try {
      await api.updateProfile(me.id, { username: u, avatar })
      await refreshProfile()
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function newCode() {
    setError(null)
    try {
      await api.createInviteCode()
      setCodes(await api.inviteCodes())
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function deleteAccount() {
    try {
      await api.deleteAccount()
      await supabase.auth.signOut()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const set = (k: keyof AvatarSpec, v: string) => setAvatar((a) => ({ ...a, [k]: v }))

  return (
    <main className="screen settings">
      <header className="screen-head">
        <h1>Settings</h1>
      </header>
      <ErrorNote error={error} />

      <section className="card avatar-editor">
        <Avatar spec={avatar} size={120} />
        <div className="avatar-options">
          <Option label="Clothes" values={Object.keys(AVATAR_COLORS)} value={avatar.color} onPick={(v) => set('color', v)} swatch={(v) => AVATAR_COLORS[v]} />
          <Option label="Skin" values={Object.keys(AVATAR_SKINS)} value={avatar.skin} onPick={(v) => set('skin', v)} swatch={(v) => AVATAR_SKINS[v]} />
          <Option label="Hat" values={[...AVATAR_HATS]} value={avatar.hat} onPick={(v) => set('hat', v)} />
          <Option label="Face" values={[...AVATAR_FACES]} value={avatar.face} onPick={(v) => set('face', v)} />
        </div>
        <label className="form">
          Username
          <input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} autoCapitalize="none" />
        </label>
        <button className="primary" disabled={!dirty} onClick={save}>{saved ? 'Saved' : 'Save'}</button>
      </section>

      <section className="card">
        <h2>Bring a friend</h2>
        <p className="muted">Village is invite-only. Give a code to someone you'd want in your village. Each code works once.</p>
        <ul className="codes">
          {codes.map((c) => (
            <li key={c.code} className={c.used_at ? 'used' : ''}>
              <code>{c.code}</code>
              {c.used_at ? <span>used</span> : (
                <button className="link" onClick={() => navigator.clipboard?.writeText(c.code)}>Copy</button>
              )}
            </li>
          ))}
        </ul>
        <button className="secondary" onClick={newCode} disabled={codes.filter((c) => !c.used_at).length >= 5}>
          New code
        </button>
      </section>

      <section className="card">
        <h2>About</h2>
        <p>
          Village is a small place for the people who matter: up to 48 contacts, one conversation at a time,
          messages that take an hour to arrive and fade after 21 days. No phone numbers, no read receipts,
          no "last seen", no ads, no media — just words.
        </p>
        {CONTACT_EMAIL && (
          <p><a href={`mailto:${CONTACT_EMAIL}?subject=Village`}>Contact the maker</a></p>
        )}
      </section>

      <section className="card">
        <button className="secondary" onClick={() => supabase.auth.signOut()}>Sign out</button>
        <h2 className="danger-title">Delete account</h2>
        <p className="muted">Everything goes: your contacts, tags and messages. This can't be undone.</p>
        <label className="form">
          Type your username to confirm
          <input value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} autoCapitalize="none" />
        </label>
        <button className="danger" disabled={confirmDelete !== me.username} onClick={deleteAccount}>Delete my account</button>
      </section>

      <CornerLink to="/" label="Home">{Icon.home}</CornerLink>
    </main>
  )
}

function Option({ label, values, value, onPick, swatch }: {
  label: string; values: string[]; value?: string; onPick: (v: string) => void; swatch?: (v: string) => string
}) {
  return (
    <div className="option">
      <span>{label}</span>
      <div className="option-values">
        {values.map((v) => (
          <button
            key={v}
            className={`opt ${value === v ? 'on' : ''} ${swatch ? 'swatch' : ''}`}
            style={swatch ? { background: swatch(v) } : undefined}
            onClick={() => onPick(v)}
            aria-label={`${label} ${v}`}
          >
            {swatch ? '' : v}
          </button>
        ))}
      </div>
    </div>
  )
}
