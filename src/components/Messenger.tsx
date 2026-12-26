import { DELIVERY_MS } from '../lib/rules'

/**
 * A message on its way: a little messenger walking from your house to theirs.
 * Withdrawing a message is "calling the messenger back".
 */
export function MessengerPath({ createdAt, deliverAt, now }: { createdAt: string; deliverAt: string; now: number }) {
  const start = new Date(createdAt).getTime()
  const end = new Date(deliverAt).getTime()
  const progress = Math.min(1, Math.max(0, (now - start) / (end - start || DELIVERY_MS)))
  const minsLeft = Math.max(0, Math.ceil((end - now) / 60_000))
  return (
    <div className="messenger" aria-label={`Arrives in ${minsLeft} minutes`}>
      <div className="messenger-track">
        <House />
        <div className="messenger-road">
          <div className="messenger-walker" style={{ left: `${progress * 100}%` }}>
            <Walker />
          </div>
        </div>
        <House far />
      </div>
      <span className="messenger-eta">
        {minsLeft > 0 ? `arrives in ${minsLeft} min` : 'arriving…'}
      </span>
    </div>
  )
}

function House({ far }: { far?: boolean }) {
  return (
    <svg className="messenger-house" width="22" height="20" viewBox="0 0 22 20" aria-hidden>
      <path d="M2 9 11 2l9 7v9H2z" fill={far ? '#d9c6a5' : '#e6d6b8'} stroke="#8b7a63" strokeWidth="1.2" />
      <rect x="8.5" y="12" width="5" height="6" fill="#8b7a63" />
    </svg>
  )
}

function Walker() {
  return (
    <svg width="18" height="24" viewBox="0 0 18 24" aria-hidden>
      <circle cx="9" cy="5" r="3.6" fill="#e8b991" />
      <path d="M4.5 17 C4.5 11 6.5 9.5 9 9.5 C11.5 9.5 13.5 11 13.5 17 Z" fill="#6f8f55" />
      <rect x="11.5" y="10.5" width="5" height="4" rx="0.8" fill="#f4eee2" stroke="#8b7a63" strokeWidth="0.8" />
      <g className="legs">
        <path className="leg-a" d="M7 17 v5" stroke="#2f2a24" strokeWidth="1.6" strokeLinecap="round" />
        <path className="leg-b" d="M11 17 v5" stroke="#2f2a24" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  )
}
