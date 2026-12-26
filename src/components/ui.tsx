import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from './Avatar'
import type { Contact } from '../lib/api'
import { OUTSKIRTS_DAYS, QUIET_DAYS } from '../lib/rules'

/** A contact as a block. No message previews — only who, and a ring that says whether they wrote. */
export function ContactBlock({ contact, to }: { contact: Contact; to: string }) {
  const ring = contact.important_unread ? 'ring-important' : contact.unread ? 'ring-written' : ''
  // Fading: a quiet contact slowly loses colour; in the outskirts they're faint.
  const quiet = Math.min(contact.days_quiet, QUIET_DAYS)
  const opacity = contact.outskirts ? 0.45 : 1 - (quiet / QUIET_DAYS) * 0.4
  const gone = OUTSKIRTS_DAYS + QUIET_DAYS - contact.days_quiet
  return (
    <Link
      to={to}
      className={`block contact-block ${ring} ${contact.outskirts ? 'outskirts' : ''}`}
      style={{ ['--fade' as string]: opacity }}
      aria-label={`${contact.username}${contact.unread ? ', has written' : ''}${contact.important_unread ? ', important' : ''}`}
    >
      <Avatar spec={contact.avatar} size={64} />
      <span className="block-name">{contact.username}</span>
      {contact.in_core && <span className="core-dot" title="In your core" />}
      {contact.outskirts && <span className="block-note">fades in {gone} {gone === 1 ? 'day' : 'days'}</span>}
    </Link>
  )
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function CornerLink({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <Link to={to} className="corner-btn" aria-label={label} title={label}>
      {children}
    </Link>
  )
}

export function ErrorNote({ error }: { error: string | null }) {
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null
}

// Small line icons, drawn to match the village style.
export const Icon = {
  home: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11 12 4l9 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M10 20v-5h4v5" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </svg>
  ),
  back: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  ),
  fire: (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2.5-5 .5 1.5 1.5 2 2 2 0-2.5-.5-4.5.5-7z" />
      <path d="M5 21h14" />
    </svg>
  ),
  tag: (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12V4h8l10 10-8 8z" />
      <circle cx="7.5" cy="8.5" r="1.4" />
    </svg>
  ),
  people: (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="8" r="3" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M2.5 20c0-4 2.5-6 5.5-6s5.5 2 5.5 6" />
      <path d="M14.5 14.5c.8-.4 1.6-.5 2.5-.5 2.5 0 4.5 1.8 4.5 5.5" />
    </svg>
  ),
  door: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20h16" />
      <path d="M6 20V4h12v16" />
      <circle cx="14.5" cy="12" r=".9" fill="currentColor" />
    </svg>
  ),
  more: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  ),
}
