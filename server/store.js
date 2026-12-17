import { EventEmitter } from 'node:events'
import { createClient } from '@supabase/supabase-js'
import { config } from './config.js'
import { CATEGORIES, forEvent, rankCategory } from '../shared/ranking.js'

// The service role key bypasses row level security. It lives only in this
// server process; browsers never receive it and never talk to Supabase.
const db = createClient(config.supabaseUrl, config.supabaseServiceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const ENTRY_COLUMNS = 'id, event_id, category, name, time, phone, created_at, link_sent_at, last_rank'
const EVENT_COLUMNS = 'id, title, tagline, dates, venue, poster_url, contact_phone, prizes, is_current, created_at'

let entries = []
let events = []
let signature = ''
export const changes = new EventEmitter()
changes.setMaxListeners(0)

export const getEntries = () => entries
export const getEvents = () => events
export const getCurrentEvent = () => events.find((e) => e.is_current) ?? null

async function run(query, action) {
  const { data, error } = await query
  if (error) throw new Error(`Could not ${action}: ${error.message}`)
  return data
}

// For /api/health: when the database last answered, and the last error.
const sync = { lastOkAt: null, lastError: null }
export const syncStatus = () => ({ ...sync })

export async function reload() {
  let entryRows, eventRows
  try {
    ;[entryRows, eventRows] = await Promise.all([
      run(db.from(config.table).select(ENTRY_COLUMNS), `read ${config.table}`),
      run(db.from(config.eventsTable).select(EVENT_COLUMNS).order('created_at', { ascending: false }), `read ${config.eventsTable}`),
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

export async function makeCurrent(id) {
  // Two steps because only one event may be current at a time.
  await run(db.from(config.eventsTable).update({ is_current: false }).eq('is_current', true), 'change current event')
  await run(db.from(config.eventsTable).update({ is_current: true }).eq('id', id), 'change current event')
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
// Event details, names and times. No phone numbers, no notification state.

export function publicEvent(event) {
  if (!event) return null
  return {
    id: event.id,
    title: event.title,
    tagline: event.tagline,
    dates: event.dates,
    venue: event.venue,
    posterUrl: event.poster_url,
    contactPhone: event.contact_phone,
    prizes: event.prizes ?? {},
  }
}

export function publicBoard() {
  const event = getCurrentEvent()
  const eventEntries = event ? forEvent(entries, event.id) : []
  return {
    updatedAt: new Date().toISOString(),
    event: publicEvent(event),
    categories: CATEGORIES.map((cat) => ({
      ...cat,
      entries: rankCategory(eventEntries, cat.id).map(({ id, name, time, rank, ms }) => ({
        id,
        name,
        time,
        rank,
        ms: Number.isFinite(ms) ? ms : null,
      })),
    })),
  }
}
