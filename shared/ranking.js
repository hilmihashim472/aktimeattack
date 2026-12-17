// Shared by the server (notifications, public API) and the browser (display).

export const CATEGORIES = [
  { id: 'open', label: 'Open Category', short: 'Open' },
  { id: 'ladies-kids', label: 'Ladies & Kids Category', short: 'Ladies & Kids' },
]

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id)

export const EMPTY_NAME = '---'
export const EMPTY_TIME = '0:00.000'

export function categoryLabel(id) {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id
}

const TIME_RE = /^(?:(\d+):)?(\d{1,2})(?:\.(\d{1,3}))?$/

export function isValidTime(time) {
  const m = String(time ?? '').trim().match(TIME_RE)
  // With minutes given, seconds must be 0-59 ("1:75.000" is a typo).
  return Boolean(m) && !(m[1] !== undefined && Number(m[2]) > 59)
}

// Milliseconds for a lap time like "1:23.456". Blank, malformed and the
// 0:00.000 placeholder all mean "not timed yet" and return Infinity.
export function parseTimeToMs(time) {
  if (!time) return Infinity
  const match = String(time).trim().match(TIME_RE)
  if (!match) return Infinity
  const [, min, sec, ms] = match
  const totalMs =
    ((min ? parseInt(min, 10) : 0) * 60 + parseInt(sec, 10)) * 1000 +
    (ms ? parseInt(ms.padEnd(3, '0'), 10) : 0)
  return totalMs === 0 ? Infinity : totalMs
}

export function formatGap(ms) {
  if (!Number.isFinite(ms)) return ''
  if (ms === 0) return 'Leader'
  const s = ms / 1000
  return s >= 60 ? `+${Math.floor(s / 60)}:${(s % 60).toFixed(3).padStart(6, '0')}` : `+${s.toFixed(3)}`
}

export function forEvent(entries, eventId) {
  return entries.filter((e) => e.event_id === eventId)
}

// Sort one category fastest-first (pass entries of a single event); ties go to whoever set the time first.
// Each entry gets `rank` (1-based, or null when it has no time yet) and `ms`.
export function rankCategory(entries, category) {
  const rows = entries
    .filter((e) => e.category === category)
    .map((e) => ({ ...e, ms: parseTimeToMs(e.time) }))
    .sort((a, b) => a.ms - b.ms || String(a.created_at).localeCompare(String(b.created_at)))

  let position = 0
  return rows.map((e) => ({ ...e, rank: Number.isFinite(e.ms) ? ++position : null }))
}
