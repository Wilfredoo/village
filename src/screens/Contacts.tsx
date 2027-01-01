import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useVillage } from '../lib/session'
import { api, type Contact } from '../lib/api'
import { MAX_CONTACTS, MAX_CORE, MAX_TAG_NAME } from '../lib/rules'
import { ContactBlock, CornerLink, ErrorNote, Icon, Sheet } from '../components/ui'
import { Avatar } from '../components/Avatar'
import { ColorPicker } from './Home'

type Mode = { kind: 'all' } | { kind: 'core' } | { kind: 'tag'; tagId: string }

export function AllContacts() {
  return <ContactsScreen mode={{ kind: 'all' }} />
}
export function CoreContacts() {
  return <ContactsScreen mode={{ kind: 'core' }} />
}
export function TagContacts() {
  const { tagId } = useParams()
  return <ContactsScreen mode={{ kind: 'tag', tagId: tagId! }} />
}

function ContactsScreen({ mode }: { mode: Mode }) {
  const { contacts, tags, invites, loaded, error } = useVillage()
  const [picking, setPicking] = useState(false)
  const [editingTag, setEditingTag] = useState(false)
  const tag = mode.kind === 'tag' ? tags.find((t) => t.id === mode.tagId) : undefined

  const live = contacts.filter((c) => !c.outskirts)
  const outskirts = contacts.filter((c) => c.outskirts)
  const shown =
    mode.kind === 'all'
      ? live
      : mode.kind === 'core'
        ? live.filter((c) => c.in_core)
        : live.filter((c) => c.tag_ids.includes(mode.tagId))

  const outgoing = invites.filter((i) => !i.incoming).length
  const title = mode.kind === 'all' ? 'Everyone' : mode.kind === 'core' ? 'Your core' : (tag?.name ?? '')
  const subtitle =
    mode.kind === 'all'
      ? `${contacts.length + outgoing} of ${MAX_CONTACTS}`
      : mode.kind === 'core'
        ? `${shown.length} of ${MAX_CORE}`
        : `${shown.length} ${shown.length === 1 ? 'villager' : 'villagers'}`

  if (loaded && mode.kind === 'tag' && !tag) {
    return (
      <main className="screen">
        <p className="empty">This tag no longer exists.</p>
        <CornerLink to="/" label="Home">{Icon.home}</CornerLink>
      </main>
    )
  }

  return (
    <main className={`screen contacts ${tag ? `page-tint-${tag.color}` : ''}`}>
      <header className="screen-head">
        <div>
          <h1>{title}</h1>
          <p className="muted">{subtitle}</p>
        </div>
        {mode.kind === 'tag' && (
          <button className="icon-btn" onClick={() => setEditingTag(true)} aria-label="Edit tag">
            {Icon.more}
          </button>
        )}
        {mode.kind === 'all' && (
          <Link to="/invites" className="pill">
            Invites{invites.some((i) => i.incoming) ? ` · ${invites.filter((i) => i.incoming).length}` : ''}
          </Link>
        )}
      </header>
      <ErrorNote error={error} />

      <section className="block-grid contacts-grid">
        {shown.map((c) => (
          <ContactBlock key={c.connection_id} contact={c} to={`/chat/${c.connection_id}`} />
        ))}
        {mode.kind === 'all' ? (
          <Link to="/invites" className="block add-block" aria-label="Invite someone">+</Link>
        ) : (
          <button className="block add-block" onClick={() => setPicking(true)} aria-label="Add villagers">+</button>
        )}
      </section>

      {loaded && shown.length === 0 && (
        <p className="empty">
          {mode.kind === 'all'
            ? 'Your village is quiet. Invite someone you actually talk to.'
            : mode.kind === 'core'
              ? 'Your core is for the five people closest to you.'
              : 'Nobody here yet.'}
        </p>
      )}

      {mode.kind === 'all' && outskirts.length > 0 && (
        <section className="outskirts-section">
          <h2>The outskirts</h2>
          <p className="muted">Quiet for 21 days. Write to bring them back — otherwise they fade away.</p>
          <div className="block-grid contacts-grid">
            {outskirts.map((c) => (
              <ContactBlock key={c.connection_id} contact={c} to={`/chat/${c.connection_id}`} />
            ))}
          </div>
        </section>
      )}

      <CornerLink to="/" label="Home">{Icon.home}</CornerLink>

      {picking && mode.kind !== 'all' && (
        <Picker mode={mode} contacts={live} onClose={() => setPicking(false)} />
      )}
      {editingTag && tag && <EditTag tagId={tag.id} onClose={() => setEditingTag(false)} />}
    </main>
  )
}

/** Choose who belongs in the core, or in a tag. */
function Picker({ mode, contacts, onClose }: { mode: Exclude<Mode, { kind: 'all' }>; contacts: Contact[]; onClose: () => void }) {
  const { refresh } = useVillage()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const isIn = (c: Contact) => (mode.kind === 'core' ? c.in_core : c.tag_ids.includes(mode.tagId))

  async function toggle(c: Contact) {
    setBusy(c.connection_id)
    setError(null)
    try {
      if (mode.kind === 'core') await api.setCore(c.connection_id, !c.in_core)
      else if (isIn(c)) await api.removeTag(mode.tagId, c.connection_id)
      else await api.addTag(mode.tagId, c.connection_id)
      await refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Sheet title={mode.kind === 'core' ? `Your core (up to ${MAX_CORE})` : 'Who belongs here?'} onClose={onClose}>
      <ErrorNote error={error} />
      {contacts.length === 0 && <p className="muted">No contacts yet.</p>}
      <ul className="pick-list">
        {contacts.map((c) => (
          <li key={c.connection_id}>
            <button className={`pick ${isIn(c) ? 'on' : ''}`} onClick={() => toggle(c)} disabled={busy === c.connection_id}>
              <Avatar spec={c.avatar} size={36} />
              <span>{c.username}</span>
              <span className="check" aria-hidden>{isIn(c) ? '✓' : ''}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

function EditTag({ tagId, onClose }: { tagId: string; onClose: () => void }) {
  const { tags, refresh } = useVillage()
  const navigate = useNavigate()
  const tag = tags.find((t) => t.id === tagId)!
  const [name, setName] = useState(tag.name)
  const [color, setColor] = useState(tag.color)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    try {
      await api.updateTag(tagId, { name: name.trim(), color })
      await refresh()
      onClose()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const [armed, setArmed] = useState(false)
  // No popups: the first tap asks, the second tap does it.
  async function remove() {
    if (!armed) return setArmed(true)
    try {
      await api.deleteTag(tagId)
      await refresh()
      navigate('/')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Sheet title="Edit tag" onClose={onClose}>
      <div className="form">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_TAG_NAME} />
        </label>
        <ColorPicker value={color} onChange={setColor} />
        <ErrorNote error={error} />
        <button className="primary" onClick={save}>Save</button>
        <button className="danger-link" onClick={remove}>
          {armed ? 'Tap again to delete (your contacts stay)' : 'Delete tag'}
        </button>
      </div>
    </Sheet>
  )
}
