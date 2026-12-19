import { EventEmitter } from 'node:events'
import { createClient } from '@supabase/supabase-js'
import { config } from './config.js'
import { forEvent, rankCategory } from '../shared/ranking.js'
import { eventCategories, eventDates, eventStatus, todayIn } from '../shared/events.js'
import { messageTemplates } from '../shared/messages.js'
import { maskPhone } from '../shared/phone.js'

// The service role key bypasses row level security. It lives only in this
// server process; browsers never receive it and never talk to Supabase.
const db = createClient(config.supabaseUrl, config.supabaseServiceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const ENTRY_COLUMNS = 'id, event_id, category, name, time, phone, created_at, link_sent_at, last_rank'
const EVENT_COLUMNS =
  'id, title, tagline, dates, starts_on, ends_on, venue, poster_url, contact_phone, categories, prizes, is_current, created_at'

let entries = []
let events = []
let settings = {}
let signature = ''
export const changes = new EventEmitter()
changes.setMaxListeners(0)

export const getEntries = () => entries
export const getEvents = () => events
export const getEvent = (id) => events.find((e) => e.id === id) ?? null

export const today = () => todayIn(config.timeZone)
export const statusOf = (event) => eventStatus(event, today())

// The event the public scoreboard shows: the one on today. If two overlap,
// the one that started last wins (the other is still in the results list).
export function getLiveEvent() {
  const live = events.filter((e) => statusOf(e) === 'live')
  live.sort(
    (a, b) =>
      String(b.starts_on ?? '').localeCompare(String(a.starts_on ?? '')) ||
      Number(b.is_current) - Number(a.is_current) ||
      String(b.created_at).localeCompare(String(a.created_at))
  )
  return live[0] ?? null
}

// Events start and end at midnight without anything changing in the
// database, so tell open pages when the day turns over.
let day = today()
setInterval(() => {
  if (today() !== day) {
    day = today()
    changes.emit('change')
  }
}, 60 * 1000).unref()

export const getMessageTemplates = () => messageTemplates(settings.messages)

async function run(query, action) {
  const { data, error } = await query
  if (error) throw new Error(`Could not ${action}: ${error.message}`)
  return data
}

// For /api/health: when the database last answered, and the last error.
const sync = { lastOkAt: null, lastError: null }
export const syncStatus = () => ({ ...sync })

export async function reload() {
  let entryRows, eventRows, settingRows
  try {
    ;[entryRows, eventRows, settingRows] = await Promise.all([
      run(db.from(config.table).select(ENTRY_COLUMNS), `read ${config.table}`),
      run(db.from(config.eventsTable).select(EVENT_COLUMNS).order('created_at', { ascending: false }), `read ${config.eventsTable}`),
      run(db.from(config.settingsTable).select('key, value'), `read ${config.settingsTable}`),
    ])
  } catch (err) {
    sync.lastError = err.message
    throw err
  }
  sync.lastOkAt = new Date().toISOString()
  sync.lastError = null
  // Notification bookkeeping columns don't count as a change to the board.
  // eslint-disable-next-line no-unused-vars
  const next = JSON.stringify([entryRows.map(({ link_sent_at, last_rank, ...row }) => row), eventRows])
  entries = entryRows
  events = eventRows
  settings = Object.fromEntries(settingRows.map((r) => [r.key, r.value]))
  if (next !== signature) {
    signature = next
    changes.emit('change')
  }
}

// ---------- Entries ----------

export async function insertEntry(fields) {
  const row = await run(db.from(config.table).insert(fields).select(ENTRY_COLUMNS).single(), 'add entry')
  await reload()
  return row
}

export async function updateEntry(id, fields) {
  const row = await run(
    db.from(config.table).update(fields).eq('id', id).select(ENTRY_COLUMNS).maybeSingle(),
    'update entry'
  )
  await reload()
  return row
}

export async function deleteEntry(id) {
  await run(db.from(config.table).delete().eq('id', id), 'delete entry')
  await reload()
}

// Bookkeeping writes from the notifier: they don't change what the public sees.
export async function markFields(id, fields) {
  await run(db.from(config.table).update(fields).eq('id', id), 'save notification state')
  const entry = entries.find((e) => e.id === id)
  if (entry) Object.assign(entry, fields)
}

// ---------- Events ----------

export async function insertEvent(fields) {
  const row = await run(db.from(config.eventsTable).insert(fields).select(EVENT_COLUMNS).single(), 'add event')
  await reload()
  return row
}

export async function updateEvent(id, fields) {
  const row = await run(
    db.from(config.eventsTable).update(fields).eq('id', id).select(EVENT_COLUMNS).maybeSingle(),
    'update event'
  )
  await reload()
  return row
}

export async function deleteEvent(id) {
  await run(db.from(config.eventsTable).delete().eq('id', id), 'delete event')
  await reload()
}

// ---------- Settings ----------

export async function saveSetting(key, value) {
  await run(
    db.from(config.settingsTable).upsert({ key, value, updated_at: new Date().toISOString() }),
    'save settings'
  )
  await reload()
}

// ---------- Notification log ----------

export async function logNotification(row) {
  const { error } = await db.from(config.logTable).insert(row)
  if (error) console.error(`[store] Could not write ${config.logTable}: ${error.message}`)
}

export async function listNotifications(limit = 50) {
  return run(
    db.from(config.logTable).select('*').order('created_at', { ascending: false }).limit(limit),
    'read notification log'
  )
}

// ---------- What anyone on the internet gets ----------
// Event details, names and times. Phone numbers only masked (first digits),
// no notification state.

export function publicEvent(event) {
  if (!event) return null
  return {
    id: event.id,
    title: event.title,
    tagline: event.tagline,
    dates: eventDates(event),
    startsOn: event.starts_on,
    endsOn: event.ends_on,
    status: statusOf(event),
    venue: event.venue,
    posterUrl: event.poster_url,
    contactPhone: event.contact_phone,
    prizes: event.prizes ?? {},
  }
}

// The live event, or the one asked for (its results page).
export function publicBoard(eventId) {
  const event = eventId ? getEvent(eventId) : getLiveEvent()
  const eventEntries = event ? forEvent(entries, event.id) : []
  return {
    updatedAt: new Date().toISOString(),
    event: publicEvent(event),
    categories: event
      ? eventCategories(event).map((cat) => ({
          id: cat.id,
          name: cat.name,
          note: cat.note ?? '',
          entries: rankCategory(eventEntries, cat.id).map(({ id, name, phone, time, rank, ms }) => ({
            id,
            name,
            phoneHint: phone ? maskPhone(phone) : '',
            time,
            rank,
            ms: Number.isFinite(ms) ? ms : null,
          })),
        }))
      : [],
  }
}

// Every event the public may browse: live now, coming up, and finished ones
// that had racers, each with its category winners.
// Entries of an event whose phone number is exactly `phone`. Lets a racer
// find themselves by number without the board ever holding full numbers.
export function findEntriesByPhone(eventId, phone) {
  const event = eventId ? getEvent(eventId) : getLiveEvent()
  if (!event || !phone) return []
  return forEvent(entries, event.id)
    .filter((e) => e.phone === phone)
    .map((e) => e.id)
}

export function publicEvents() {
  const order = { live: 0, upcoming: 1, ended: 2 }
  const endKey = (e) => e.ends_on ?? String(e.created_at).slice(0, 10)
  return events
    .map((event) => {
      const eventEntries = forEvent(entries, event.id)
      const winners = eventCategories(event)
        .map((cat) => {
          const top = rankCategory(eventEntries, cat.id)[0]
          return top?.rank ? { category: cat.name, name: top.name, time: top.time } : null
        })
        .filter(Boolean)
      return { ...publicEvent(event), racers: eventEntries.length, winners }
    })
    .filter((e) => e.status !== 'ended' || e.racers > 0)
    .sort((a, b) => {
      const byStatus = order[a.status] - order[b.status]
      if (byStatus) return byStatus
      // Soonest upcoming first; most recently finished first.
      if (a.status === 'upcoming') return String(a.startsOn).localeCompare(String(b.startsOn))
      const ea = events.find((e) => e.id === a.id)
      const eb = events.find((e) => e.id === b.id)
      return endKey(eb).localeCompare(endKey(ea))
    })
}
