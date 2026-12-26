import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { useVillage } from '../lib/session'
import { MAX_CONTACTS, MAX_REASON } from '../lib/rules'
import { Avatar } from '../components/Avatar'
import { CornerLink, ErrorNote, Icon } from '../components/ui'

/** Letters at your door: nobody can write to you until you've said yes. */
export function Invites() {
  const { invites, contacts, refresh } = useVillage()
  const [username, setUsername] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const incoming = invites.filter((i) => i.incoming)
  const outgoing = invites.filter((i) => !i.incoming)
  const used = contacts.length + outgoing.length

  async function send(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSent(null)
    setBusy(true)
    try {
      await api.sendInvite(username.trim().toLowerCase(), reason.trim())
      setSent(`Invite on its way to ${username.trim().toLowerCase()}.`)
      setUsername('')
      setReason('')
      await refresh()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const act = (fn: () => Promise<unknown>) => async () => {
    setError(null)
    try {
      await fn()
      await refresh()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <main className="screen invites">
      <header className="screen-head">
        <div>
          <h1>Invites</h1>
          <p className="muted">{used} of {MAX_CONTACTS} places in your village</p>
        </div>
      </header>
      <ErrorNote error={error} />

      {incoming.length > 0 && (
        <section>
          <h2>At your door</h2>
          <ul className="letters">
            {incoming.map((i) => (
              <li key={i.connection_id} className="letter card">
                <Avatar spec={i.avatar} size={48} />
                <div className="letter-body">
                  <strong>{i.username}</strong>
                  {i.reason && <span className="reason">“{i.reason}”</span>}
                </div>
                <div className="letter-actions">
                  <button className="primary" onClick={act(() => api.acceptInvite(i.connection_id))}>Let in</button>
                  <button className="link" onClick={act(() => api.removeConnection(i.connection_id))}>Decline</button>
                  <button className="danger-link" onClick={act(() => api.report(i.connection_id, '', true))}>Block</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>Invite someone</h2>
        <form className="card form" onSubmit={send}>
          <label>
            Their username
            <input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} autoCapitalize="none" autoCorrect="off" required />
          </label>
          <label>
            Why? <small>{MAX_REASON - reason.length} left</small>
            <input value={reason} onChange={(e) => setReason(e.target.value.slice(0, MAX_REASON))} placeholder="birthday party invite" />
          </label>
          {sent && <p className="note">{sent}</p>}
          <button className="primary" disabled={busy || used >= MAX_CONTACTS}>
            {used >= MAX_CONTACTS ? 'Your village is full' : 'Send invite'}
          </button>
        </form>
      </section>

      {outgoing.length > 0 && (
        <section>
          <h2>Waiting for an answer</h2>
          <ul className="letters">
            {outgoing.map((i) => (
              <li key={i.connection_id} className="letter card">
                <Avatar spec={i.avatar} size={40} />
                <div className="letter-body">
                  <strong>{i.username}</strong>
                  {i.reason && <span className="reason">“{i.reason}”</span>}
                </div>
                <button className="link" onClick={act(() => api.removeConnection(i.connection_id))}>Take back</button>
              </li>
            ))}
          </ul>
          <p className="muted">Unanswered invites fade after 21 days.</p>
        </section>
      )}

      <CornerLink to="/" label="Home">{Icon.home}</CornerLink>
    </main>
  )
}
