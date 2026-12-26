import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useVillage } from '../lib/session'
import { api } from '../lib/api'
import { MAX_TAG_NAME } from '../lib/rules'
import { CornerLink, ErrorNote, Icon, Sheet } from '../components/ui'
import { Avatar } from '../components/Avatar'

export const TAG_COLORS = ['moss', 'amber', 'clay', 'sky', 'dusk', 'rose', 'slate', 'pine'] as const
const VIEW_KEY = 'village.homeView'

/**
 * Home: your tags (or campfires) as blocks, with the town square in the middle —
 * Core, the tags/campfires switch, and everyone.
 */
export function Home() {
  const { contacts, tags, invites, error } = useVillage()
  const [view, setView] = useState<'tags' | 'campfires'>(
    () => (localStorage.getItem(VIEW_KEY) as 'tags' | 'campfires') ?? 'tags',
  )
  const [creating, setCreating] = useState(false)
  const incoming = invites.filter((i) => i.incoming).length
  const live = contacts.filter((c) => !c.outskirts)
  const coreWritten = live.some((c) => c.in_core && c.unread)

  const toggle = () => {
    const next = view === 'tags' ? 'campfires' : 'tags'
    setView(next)
    localStorage.setItem(VIEW_KEY, next)
  }

  const blocks =
    view === 'tags'
      ? [
          ...tags.map((tag) => {
            const members = live.filter((c) => c.tag_ids.includes(tag.id))
            const written = members.some((c) => c.unread)
            const important = members.some((c) => c.important_unread)
            return (
              <Link
                key={tag.id}
                to={`/tag/${tag.id}`}
                className={`block tag-block tint-${tag.color} ${important ? 'ring-important' : written ? 'ring-written' : ''}`}
              >
                <span className="tag-name">{tag.name}</span>
                <span className="tag-faces">
                  {members.slice(0, 4).map((m) => (
                    <Avatar key={m.connection_id} spec={m.avatar} size={30} />
                  ))}
                </span>
                <span className="tag-count">{members.length || 'empty'}</span>
              </Link>
            )
          }),
          <button key="new" className="block add-block" onClick={() => setCreating(true)} aria-label="New tag">
            +
          </button>,
        ]
      : [
          <div key="soon" className="block campfire-soon">
            <span className="campfire-art">{Icon.fire}</span>
            <span>Campfires are being built.</span>
            <small>Groups of 3–12 that burn for 21 days. Coming next.</small>
          </div>,
        ]

  // split into whole rows above and below the town square
  const cols = useColumns()
  const half = Math.ceil(Math.ceil(blocks.length / cols) / 2) * cols

  return (
    <main className="screen home">
      <header className="home-head">
        <h1 className="wordmark small">Village</h1>
        {incoming > 0 && (
          <Link to="/invites" className="doorstep">
            {Icon.door} {incoming} {incoming === 1 ? 'letter' : 'letters'} at your door
          </Link>
        )}
      </header>
      <ErrorNote error={error} />

      <section className="block-grid home-grid">{blocks.slice(0, half)}</section>

      <nav className="square" aria-label="Town square">
        <button className="square-btn" onClick={toggle} aria-label={view === 'tags' ? 'Show campfires' : 'Show tags'}>
          {view === 'tags' ? Icon.fire : Icon.tag}
          <span>{view === 'tags' ? 'Campfires' : 'Tags'}</span>
        </button>
        <Link to="/core" className={`square-btn core ${coreWritten ? 'ring-written' : ''}`}>
          <span className="core-orb" />
          <span>Core</span>
        </Link>
        <Link to="/contacts" className="square-btn">
          {Icon.people}
          <span>Everyone</span>
        </Link>
      </nav>

      <section className="block-grid home-grid">{blocks.slice(half)}</section>

      <CornerLink to="/settings" label="Settings">
        {Icon.settings}
      </CornerLink>

      {creating && <NewTag onClose={() => setCreating(false)} />}
    </main>
  )
}

export function NewTag({ onClose }: { onClose: () => void }) {
  const { refresh } = useVillage()
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>('moss')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      await api.createTag(name, color)
      await refresh()
      onClose()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <Sheet title="New tag" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_TAG_NAME} placeholder="family, film, climbing…" autoFocus required />
        </label>
        <ColorPicker value={color} onChange={setColor} />
        <ErrorNote error={error} />
        <button className="primary">Create</button>
      </form>
    </Sheet>
  )
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Colour">
      {TAG_COLORS.map((c) => (
        <button
          type="button"
          key={c}
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          className={`swatch tint-${c} ${value === c ? 'on' : ''}`}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  )
}

function useColumns() {
  const query = '(min-width: 720px)'
  const [wide, setWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide ? 3 : 2
}
