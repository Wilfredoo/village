import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, type Contact, type Message } from '../lib/api'
import { useNow, useProfile, useVillage } from '../lib/session'
import { DAY_MS, MAX_CORE, MAX_MESSAGE, MESSAGE_LIFE_DAYS, stripEmoji } from '../lib/rules'
import { Avatar } from '../components/Avatar'
import { MessengerPath } from '../components/Messenger'
import { ErrorNote, Icon, Sheet } from '../components/ui'

const POLL_MS = 15_000

/** One conversation, and nothing else on screen. */
export function Chat() {
  const { connectionId } = useParams()
  const { contacts, loaded } = useVillage()
  const contact = contacts.find((c) => c.connection_id === connectionId)
  const back = useBack()

  if (!contact) {
    return (
      <main className="screen">
        {loaded && <p className="empty">This contact is no longer in your village.</p>}
        <button className="corner-btn" onClick={back} aria-label="Back">{Icon.back}</button>
      </main>
    )
  }
  return <Conversation contact={contact} />
}

function useBack() {
  const navigate = useNavigate()
  const location = useLocation()
  return () => (location.key === 'default' ? navigate('/') : navigate(-1))
}

function Conversation({ contact }: { contact: Contact }) {
  const me = useProfile()
  const { refresh } = useVillage()
  const back = useBack()
  const now = useNow(15_000)
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [important, setImportant] = useState(false)
  const [editing, setEditing] = useState<Message | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [menu, setMenu] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const id = contact.connection_id

  const load = useCallback(async () => {
    try {
      const ms = await api.messages(id)
      setMessages(ms)
      // Reading is private: only your own "last read" moves. They never see it.
      if (ms.some((m) => m.sender_id !== me.id)) {
        await api.markRead(id)
        if (contact.unread) refresh()
      }
    } catch (e) {
      setError((e as Error).message)
    }
  }, [id, me.id, contact.unread, refresh])

  useEffect(() => {
    load()
    const t = setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS)
    return () => clearInterval(t)
  }, [load])

  const arrived = messages.filter((m) => new Date(m.deliver_at).getTime() <= now)
  const walking = messages.filter((m) => m.sender_id === me.id && new Date(m.deliver_at).getTime() > now)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [arrived.length, walking.length])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setBusy(true)
    setError(null)
    try {
      if (editing) await api.edit(editing.id, body, important)
      else await api.send(id, body, important)
      setText('')
      setImportant(false)
      setEditing(null)
      await load()
      if (contact.outskirts) refresh()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function startEdit(m: Message) {
    setEditing(m)
    setText(m.body)
    setImportant(m.important)
  }

  async function callBack(m: Message) {
    try {
      await api.withdraw(m.id)
      if (editing?.id === m.id) {
        setEditing(null)
        setText('')
      }
      await load()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const left = MAX_MESSAGE - text.length

  return (
    <main className="screen chat">
      <header className="chat-head">
        <button className="icon-btn" onClick={back} aria-label="Back">{Icon.back}</button>
        <Avatar spec={contact.avatar} size={40} />
        <h1>{contact.username}</h1>
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label="Contact options">{Icon.more}</button>
      </header>

      <section className="thread" aria-live="polite">
        {arrived.length === 0 && walking.length === 0 && (
          <p className="empty">
            Nothing here yet. Messages take an hour to arrive and fade {MESSAGE_LIFE_DAYS} days later.
          </p>
        )}
        {arrived.map((m) => {
          const age = (now - new Date(m.deliver_at).getTime()) / DAY_MS
          const daysLeft = Math.max(0, Math.ceil(MESSAGE_LIFE_DAYS - age))
          return (
            <article
              key={m.id}
              className={`msg ${m.sender_id === me.id ? 'mine' : 'theirs'} ${m.important ? 'important' : ''}`}
              style={{ ['--fade' as string]: 1 - Math.min(age / MESSAGE_LIFE_DAYS, 1) * 0.55 }}
            >
              {m.important && <span className="msg-flag">important</span>}
              <p>{m.body}</p>
              <time title={new Date(m.deliver_at).toLocaleString()}>
                {daysLeft <= 7 ? `fades in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}` : formatDay(m.deliver_at)}
              </time>
            </article>
          )
        })}
        {walking.map((m) => (
          <article key={m.id} className={`msg mine walking ${editing?.id === m.id ? 'being-edited' : ''}`}>
            {m.important && <span className="msg-flag">important</span>}
            <p>{m.body}</p>
            <MessengerPath createdAt={m.created_at} deliverAt={m.deliver_at} now={now} />
            <div className="msg-actions">
              <button onClick={() => startEdit(m)}>Edit</button>
              <button onClick={() => callBack(m)}>Call back</button>
            </div>
          </article>
        ))}
        <div ref={endRef} />
      </section>

      <form className="composer" onSubmit={submit}>
        {editing && (
          <div className="editing-bar">
            Editing — the messenger keeps walking.
            <button type="button" className="link" onClick={() => { setEditing(null); setText(''); setImportant(false) }}>
              Cancel
            </button>
          </div>
        )}
        <ErrorNote error={error} />
        <textarea
          value={text}
          onChange={(e) => setText(stripEmoji(e.target.value).slice(0, MAX_MESSAGE))}
          placeholder={`Write to ${contact.username}… it arrives in an hour`}
          rows={3}
          maxLength={MAX_MESSAGE}
          aria-label="Message"
        />
        <div className="composer-row">
          <label className="toggle">
            <input type="checkbox" checked={important} onChange={(e) => setImportant(e.target.checked)} />
            Important
          </label>
          <span className={`counter ${left < 21 ? 'low' : ''}`}>{left}</span>
          <button className="primary" disabled={busy || !text.trim()}>
            {editing ? 'Save' : 'Send'}
          </button>
        </div>
      </form>

      {menu && <ContactMenu contact={contact} onClose={() => setMenu(false)} />}
    </main>
  )
}

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

function ContactMenu({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  const { tags, contacts, refresh } = useVillage()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [reporting, setReporting] = useState(false)
  const [reason, setReason] = useState('')
  const coreFull = contacts.filter((c) => c.in_core).length >= MAX_CORE

  const run = (fn: () => Promise<unknown>) => async () => {
    setError(null)
    try {
      await fn()
      await refresh()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const [armed, setArmed] = useState(false)
  // No popups: the first tap asks, the second tap does it.
  const remove = async () => {
    if (!armed) return setArmed(true)
    await run(() => api.removeConnection(contact.connection_id))()
    navigate('/contacts', { replace: true })
  }

  const report = async (block: boolean) => {
    await run(() => api.report(contact.connection_id, reason, block))()
    if (block) navigate('/contacts', { replace: true })
    else onClose()
  }

  return (
    <Sheet title={contact.username} onClose={onClose}>
      <ErrorNote error={error} />
      <div className="menu">
        <button
          className={`pick ${contact.in_core ? 'on' : ''}`}
          disabled={!contact.in_core && coreFull}
          onClick={run(() => api.setCore(contact.connection_id, !contact.in_core))}
        >
          <span className="core-orb small" />
          <span>{contact.in_core ? 'In your core' : coreFull ? 'Core is full' : 'Add to core'}</span>
          <span className="check">{contact.in_core ? '✓' : ''}</span>
        </button>

        <h3>Tags</h3>
        {tags.length === 0 && <p className="muted">Create tags from home with +.</p>}
        <div className="chips">
          {tags.map((t) => {
            const on = contact.tag_ids.includes(t.id)
            return (
              <button
                key={t.id}
                className={`chip tint-${t.color} ${on ? 'on' : ''}`}
                onClick={run(() => (on ? api.removeTag(t.id, contact.connection_id) : api.addTag(t.id, contact.connection_id)))}
              >
                {t.name}
              </button>
            )
          })}
        </div>

        <h3>Boundaries</h3>
        <button className="danger-link" onClick={remove}>
          {armed ? `Tap again: remove ${contact.username} and your conversation for both of you` : 'Remove from village'}
        </button>
        {!reporting ? (
          <button className="danger-link" onClick={() => setReporting(true)}>Report or block</button>
        ) : (
          <div className="form">
            <label>
              What happened? <small>optional for blocking</small>
              <textarea value={reason} onChange={(e) => setReason(e.target.value.slice(0, MAX_MESSAGE))} rows={3} />
            </label>
            <button className="danger" onClick={() => report(true)}>Block{reason.trim() ? ' and report' : ''}</button>
            {reason.trim() && (
              <button className="link" onClick={() => report(false)}>Report only</button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}
