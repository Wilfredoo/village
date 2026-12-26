// Village's rules, mirrored from the database (supabase/migrations/0001_phase1.sql).
// The database is the source of truth; these exist so the app can explain limits before you hit them.
export const MAX_CONTACTS = 48
export const MAX_CORE = 5
export const MAX_MESSAGE = 221
export const MAX_REASON = 21
export const MAX_TAG_NAME = 21
export const DELIVERY_MS = 60 * 60 * 1000 // a message takes 1 hour to arrive
export const DAY_MS = 24 * 60 * 60 * 1000
export const MESSAGE_LIFE_DAYS = 21 // after arrival
export const QUIET_DAYS = 21 // quiet this long → outskirts
export const OUTSKIRTS_DAYS = 21 // in the outskirts this long → gone

// Same ranges the database rejects: pictographs, symbols & dingbats, arrows/stars, joiners, variation selector.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu
export const stripEmoji = (s: string) => s.replace(EMOJI, '')

export const USERNAME = /^[a-z0-9_]{3,20}$/
