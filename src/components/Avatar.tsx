// Villagers are drawn, not photographed. The same little figure will walk around the verse later.

export type AvatarSpec = {
  color?: string
  skin?: string
  hat?: string
  face?: string
}

export const AVATAR_COLORS: Record<string, string> = {
  moss: '#6f8f55',
  clay: '#c06a4b',
  sky: '#6a93b8',
  amber: '#d9a441',
  dusk: '#8a74a8',
  rose: '#c97a8c',
  slate: '#5d6b75',
  pine: '#3f6b5a',
}
export const AVATAR_SKINS: Record<string, string> = {
  s1: '#f6d7bd',
  s2: '#e8b991',
  s3: '#c98e62',
  s4: '#9a6440',
  s5: '#6b4129',
}
export const AVATAR_HATS = ['none', 'cap', 'beanie', 'flower', 'straw', 'band'] as const
export const AVATAR_FACES = ['smile', 'calm', 'grin', 'wink'] as const

export function randomAvatar(): AvatarSpec {
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]
  return {
    color: pick(Object.keys(AVATAR_COLORS)),
    skin: pick(Object.keys(AVATAR_SKINS)),
    hat: pick(AVATAR_HATS),
    face: pick(AVATAR_FACES),
  }
}

export function Avatar({ spec, size = 56, title }: { spec: AvatarSpec; size?: number; title?: string }) {
  const body = AVATAR_COLORS[spec.color ?? 'moss'] ?? AVATAR_COLORS.moss
  const skin = AVATAR_SKINS[spec.skin ?? 's2'] ?? AVATAR_SKINS.s2
  const ink = '#2f2a24'
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title ?? 'avatar'}>
      {title && <title>{title}</title>}
      {/* body */}
      <path d="M14 62 C14 44 22 38 32 38 C42 38 50 44 50 62 Z" fill={body} />
      {/* head */}
      <circle cx="32" cy="25" r="13" fill={skin} />
      {/* face */}
      {spec.face === 'wink' ? (
        <>
          <circle cx="27" cy="24" r="1.6" fill={ink} />
          <path d="M35 24 h4" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : spec.face === 'calm' ? (
        <>
          <path d="M25.5 24.5 q1.5 -1.5 3 0" stroke={ink} strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M35.5 24.5 q1.5 -1.5 3 0" stroke={ink} strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="27" cy="24" r="1.6" fill={ink} />
          <circle cx="37" cy="24" r="1.6" fill={ink} />
        </>
      )}
      {spec.face === 'grin' ? (
        <path d="M27 29 q5 5 10 0 z" fill={ink} />
      ) : (
        <path d="M28 29.5 q4 3 8 0" stroke={ink} strokeWidth="1.5" fill="none" strokeLinecap="round" />
      )}
      {/* hat */}
      {spec.hat === 'cap' && (
        <>
          <path d="M19.5 21 a12.5 11 0 0 1 25 0 Z" fill={body} />
          <path d="M40 21 h9 a2 2 0 0 1 0 3 h-9 Z" fill={body} />
        </>
      )}
      {spec.hat === 'beanie' && (
        <>
          <path d="M19 22 a13 13 0 0 1 26 0 Z" fill="#b9524a" />
          <rect x="18" y="19.5" width="28" height="4" rx="2" fill="#e7ddd0" />
          <circle cx="32" cy="9.5" r="3" fill="#e7ddd0" />
        </>
      )}
      {spec.hat === 'flower' && (
        <g transform="translate(41 14)">
          {[0, 72, 144, 216, 288].map((r) => (
            <ellipse key={r} rx="2.4" ry="4" transform={`rotate(${r}) translate(0 -3.5)`} fill="#f3d36b" />
          ))}
          <circle r="2.2" fill="#c06a4b" />
        </g>
      )}
      {spec.hat === 'straw' && (
        <>
          <ellipse cx="32" cy="16" rx="20" ry="4" fill="#d8b56a" />
          <path d="M23 16 q0 -9 9 -9 q9 0 9 9 Z" fill="#e2c37f" />
          <rect x="23" y="12.5" width="18" height="3" fill="#a5523f" />
        </>
      )}
      {spec.hat === 'band' && <rect x="19" y="15.5" width="26" height="4" rx="2" fill={body} />}
    </svg>
  )
}
