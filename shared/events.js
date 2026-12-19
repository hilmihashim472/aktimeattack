// Event dates, status and categories. Shared by the server and the browser.

// Events made before categories could be chosen per event used these two.
export const DEFAULT_CATEGORIES = [
  { id: 'open', name: 'Open', note: '' },
  { id: 'ladies-kids', name: 'Ladies & Kids', note: '' },
]

export const MAX_CATEGORIES = 4
export const CATEGORY_ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/

export function eventCategories(event) {
  return Array.isArray(event?.categories) && event.categories.length ? event.categories : DEFAULT_CATEGORIES
}

export function categoryName(event, id) {
  return eventCategories(event).find((c) => c.id === id)?.name ?? id
}

export function newCategoryId() {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

// Today's date as "YYYY-MM-DD" in the event's time zone.
export function todayIn(timeZone, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isValidDate(value) {
  if (!DATE_RE.test(String(value ?? ''))) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

// 'upcoming', 'live' or 'ended'. An event is live from the start of its first
// day to the end of its last day. Events saved before dates existed have no
// dates: the one marked current stays live until it is given dates.
export function eventStatus(event, today) {
  if (!event) return 'ended'
  if (!event.starts_on || !event.ends_on) return event.is_current ? 'live' : 'ended'
  if (today < event.starts_on) return 'upcoming'
  if (today > event.ends_on) return 'ended'
  return 'live'
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function parts(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return { y, m: MONTHS[m - 1], d }
}

// "5 Sep 2026", "5 - 6 Sep 2026", "30 Sep - 2 Oct 2026", "30 Dec 2026 - 2 Jan 2027"
export function formatDateRange(start, end) {
  if (!start) return ''
  const a = parts(start)
  if (!end || end === start) return `${a.d} ${a.m} ${a.y}`
  const b = parts(end)
  if (a.y !== b.y) return `${a.d} ${a.m} ${a.y} - ${b.d} ${b.m} ${b.y}`
  if (a.m !== b.m) return `${a.d} ${a.m} - ${b.d} ${b.m} ${b.y}`
  return `${a.d} - ${b.d} ${b.m} ${b.y}`
}

export function formatDate(iso) {
  return iso ? formatDateRange(iso, iso) : ''
}

// The dates to show for an event: from its start and end, or the free text
// typed before events had real dates.
export function eventDates(event) {
  if (event?.starts_on) return formatDateRange(event.starts_on, event.ends_on)
  return event?.dates ?? ''
}
