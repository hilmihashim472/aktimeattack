import { readFileSync } from 'node:fs'
import path from 'node:path'
import express from 'express'
import { config, ROOT } from './config.js'
import { login, logout, isAdmin, requireAdmin } from './auth.js'
import { providerStatus } from './whatsapp.js'
import { rememberSiteUrl, sendWelcomeIfNeeded, startNotifier } from './notifier.js'
import { POSTER_TYPES, r2Ready, uploadPoster } from './r2.js'
import {
  changes, reload, syncStatus, getEntries, getEvents, getEvent, getLiveEvent, statusOf, today,
  publicBoard, publicEvents, findEntriesByPhone, insertEntry, updateEntry, deleteEntry, listNotifications,
  insertEvent, updateEvent, deleteEvent, getMessageTemplates, saveSetting,
} from './store.js'
import { EMPTY_NAME, EMPTY_TIME, isValidTime } from '../shared/ranking.js'
import { CATEGORY_ID_RE, MAX_CATEGORIES, eventCategories, eventDates, isValidDate } from '../shared/events.js'
import { DEFAULT_MESSAGES, MAX_MESSAGE_LENGTH, MESSAGE_KINDS } from '../shared/messages.js'
import { canonicalPhone } from '../shared/phone.js'

const app = express()
app.set('trust proxy', true)
app.disable('x-powered-by')
app.use(express.json({ limit: '20kb' }))

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('X-Frame-Options', 'SAMEORIGIN')
  next()
})

const origin = (req) => `${req.protocol}://${req.get('host')}`

// ---------- Public ----------

// Health check for Coolify / Docker. It answers 200 whenever the server is
// running, even if Supabase is briefly unreachable: the page can still serve
// the last known standings, and an "unhealthy" container would be taken out
// of the proxy entirely. The database state is reported for information.
const startedAt = new Date().toISOString()
app.get('/api/health', (req, res) => {
  const { lastOkAt, lastError } = syncStatus()
  const staleSeconds = lastOkAt ? Math.round((Date.now() - Date.parse(lastOkAt)) / 1000) : null
  res.setHeader('Cache-Control', 'no-store')
  res.json({
    ok: true,
    startedAt,
    database: {
      ok: !lastError && staleSeconds !== null && staleSeconds < config.syncSeconds * 3,
      lastSyncAt: lastOkAt,
      secondsSinceSync: staleSeconds,
      // Only the kind of problem, not table details, since this route is public.
      error: lastError ? 'Database unreachable or refusing access. See the server log.' : null,
    },
  })
})

// ?event=<id> asks for one event's board (its results page); without it,
// the event that is on today.
function boardEventId(req, res) {
  const id = typeof req.query.event === 'string' ? req.query.event : ''
  if (id && !getEvent(id)) {
    res.status(404).json({ error: 'Event not found' })
    return false
  }
  return id || null
}

app.get('/api/board', (req, res) => {
  const eventId = boardEventId(req, res)
  if (eventId === false) return
  res.setHeader('Cache-Control', 'no-store')
  res.json(publicBoard(eventId))
})

// Racers can look themselves up by phone number. Only an exact, full number
// matches, and each visitor gets a limited number of tries, so the masked
// numbers on the board can't be guessed digit by digit.
const lookups = new Map()
const LOOKUP_LIMIT = 30
const LOOKUP_WINDOW_MS = 60_000
setInterval(() => {
  const cutoff = Date.now() - LOOKUP_WINDOW_MS
  for (const [ip, hit] of lookups) if (hit.start < cutoff) lookups.delete(ip)
}, LOOKUP_WINDOW_MS).unref()

app.get('/api/board/find', (req, res) => {
  const eventId = boardEventId(req, res)
  if (eventId === false) return
  res.setHeader('Cache-Control', 'no-store')
  const now = Date.now()
  const hit = lookups.get(req.ip)
  if (!hit || now - hit.start > LOOKUP_WINDOW_MS) lookups.set(req.ip, { start: now, count: 1 })
  else if (++hit.count > LOOKUP_LIMIT) return res.status(429).json({ error: 'Too many searches. Try again in a minute.' })
  const raw = typeof req.query.phone === 'string' ? req.query.phone.slice(0, 30) : ''
  const phone = canonicalPhone(raw, config.whatsapp.defaultCountry)
  res.json({ ids: phone ? findEntriesByPhone(eventId, phone) : [] })
})

app.get('/api/events', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json({ events: publicEvents() })
})

// Live updates over Server-Sent Events: every open page gets the new board
// the moment anything changes.
app.get('/api/stream', (req, res) => {
  const eventId = boardEventId(req, res)
  if (eventId === false) return
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  const send = () => res.write(`event: board\ndata: ${JSON.stringify(publicBoard(eventId))}\n\n`)
  const ping = setInterval(() => res.write(': ping\n\n'), 25000)
  send()
  changes.on('change', send)
  req.on('close', () => {
    clearInterval(ping)
    changes.off('change', send)
  })
})

// ---------- Admin ----------

app.get('/api/admin/session', (req, res) => res.json({ admin: isAdmin(req) }))
app.post('/api/admin/login', login)
app.post('/api/admin/logout', logout)

const admin = express.Router()
admin.use(requireAdmin)
admin.use((req, res, next) => {
  rememberSiteUrl(origin(req))
  next()
})

class InputError extends Error {}

function sendWelcomeInBackground(entry) {
  sendWelcomeIfNeeded(entry).catch((err) => console.error(`[notifier] ${err.message}`))
}

const text = (value, max) => String(value ?? '').trim().slice(0, max)
const PHONE_RE = /^[+\d][\d\s-]{6,19}$/

function eventExists(id) {
  return Boolean(getEvent(id))
}

// `before` is the entry being edited, if any.
function cleanEntry(body, { partial, before }) {
  const out = {}
  if (!partial || 'event_id' in body) {
    const eventId = body.event_id || getLiveEvent()?.id
    if (!eventId) throw new InputError('Create an event first (Race Control, Events)')
    if (!eventExists(eventId)) throw new InputError('That event no longer exists')
    out.event_id = eventId
  }
  const eventId = out.event_id ?? before?.event_id
  if (!partial || 'category' in body || eventId !== before?.event_id) {
    const category = 'category' in body ? body.category : before?.category
    if (!eventCategories(getEvent(eventId)).some((c) => c.id === category)) {
      throw new InputError('Choose one of the categories of this event')
    }
    out.category = category
  }
  if (!partial || 'name' in body) {
    const name = String(body.name ?? '').trim().slice(0, 30)
    out.name = name || EMPTY_NAME
  }
  if (!partial || 'time' in body) {
    const time = String(body.time ?? '').trim()
    if (time && !isValidTime(time)) throw new InputError('Time must look like 1:23.456')
    out.time = time || EMPTY_TIME
  }
  if (!partial || 'phone' in body) {
    const phone = String(body.phone ?? '').trim().slice(0, 20)
    // Stored as "+60123456789": country code, no leading 0, ready for WhatsApp.
    const canonical = phone ? canonicalPhone(phone, config.whatsapp.defaultCountry) : null
    if (phone && !canonical) throw new InputError('Phone number looks wrong')
    out.phone = canonical
  }
  return out
}

function cleanCategories(list) {
  if (!Array.isArray(list) || list.length === 0) throw new InputError('Add at least one category')
  if (list.length > MAX_CATEGORIES) throw new InputError(`An event can have up to ${MAX_CATEGORIES} categories`)
  const ids = new Set()
  const names = new Set()
  return list.map((c) => {
    const id = String(c?.id ?? '')
    if (!CATEGORY_ID_RE.test(id) || ids.has(id)) throw new InputError('The category list is not valid. Reload and try again.')
    ids.add(id)
    const name = text(c?.name, 30)
    if (!name) throw new InputError('Give every category a name')
    if (names.has(name.toLowerCase())) throw new InputError(`Two categories are called "${name}"`)
    names.add(name.toLowerCase())
    return { id, name, note: text(c?.note, 120) }
  })
}

function cleanPrizes(prizes, categories) {
  const out = {}
  for (const { id } of categories) {
    const rows = Array.isArray(prizes?.[id]) ? prizes[id] : []
    out[id] = rows
      .slice(0, 10)
      .map((p) => ({ title: text(p?.title, 40), detail: text(p?.detail, 140) }))
      .filter((p) => p.title || p.detail)
  }
  return out
}

function cleanEvent(body, { partial, before }) {
  const out = {}
  if (!partial || 'title' in body) {
    out.title = text(body.title, 80)
    if (!out.title) throw new InputError('Give the event a name')
  }
  if (!partial || 'starts_on' in body || 'ends_on' in body) {
    const start = text(body.starts_on, 10)
    const end = text(body.ends_on, 10) || start
    if (!isValidDate(start)) throw new InputError('Choose the date the event starts')
    if (!isValidDate(end)) throw new InputError('Choose the date the event ends')
    if (end < start) throw new InputError('The event cannot end before it starts')
    out.starts_on = start
    out.ends_on = end
  }
  if (!partial || 'categories' in body) out.categories = cleanCategories(body.categories)
  if ('tagline' in body) out.tagline = text(body.tagline, 140) || null
  if ('venue' in body) out.venue = text(body.venue, 100) || null
  if ('contact_phone' in body) {
    const phone = text(body.contact_phone, 20)
    if (phone && !PHONE_RE.test(phone)) throw new InputError('Contact number looks wrong')
    out.contact_phone = phone || null
  }
  if ('poster_url' in body) {
    const url = text(body.poster_url, 500)
    if (url && !/^(https?:\/\/|\/)/.test(url)) throw new InputError('Poster link must start with https://')
    out.poster_url = url || null
  }
  if ('prizes' in body) out.prizes = cleanPrizes(body.prizes, out.categories ?? eventCategories(before))
  return out
}

// What staff see for each event: its status today, the dates to show, and
// whether it is the one on the public board.
function adminEvent(event) {
  return { ...event, status: statusOf(event), display_dates: eventDates(event), is_public: getLiveEvent()?.id === event.id }
}

admin.get('/entries', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json({
    entries: getEntries(),
    events: getEvents().map(adminEvent),
    today: today(),
    whatsapp: providerStatus(),
    posterUpload: r2Ready(),
  })
})

admin.post('/entries', async (req, res) => {
  const row = await insertEntry(cleanEntry(req.body ?? {}, { partial: false }))
  res.status(201).json({ entry: row })
  sendWelcomeInBackground(row)
})

admin.patch('/entries/:id', async (req, res) => {
  const before = getEntries().find((e) => e.id === req.params.id)
  if (!before) return res.status(404).json({ error: 'Entry not found' })
  const changes = cleanEntry(req.body ?? {}, { partial: true, before })
  // A new or changed phone number gets its own copy of the link.
  if ('phone' in changes && changes.phone !== before.phone) changes.link_sent_at = null
  // Positions in another event aren't comparable, so start fresh there.
  if ('event_id' in changes && changes.event_id !== before.event_id) changes.last_rank = null
  const row = await updateEntry(req.params.id, changes)
  res.json({ entry: row })
  sendWelcomeInBackground(row)
})

admin.delete('/entries/:id', async (req, res) => {
  await deleteEntry(req.params.id)
  res.json({ ok: true })
})

admin.post('/entries/:id/send-link', async (req, res) => {
  const entry = getEntries().find((e) => e.id === req.params.id)
  if (!entry) return res.status(404).json({ error: 'Entry not found' })
  if (!entry.phone) return res.status(400).json({ error: 'This entry has no phone number' })
  const ok = await sendWelcomeIfNeeded(entry, { force: true })
  if (!ok) return res.status(502).json({ error: 'WhatsApp message failed. See the message log.' })
  res.json({ ok: true })
})

// ---------- Events ----------

admin.post('/events', async (req, res) => {
  const fields = cleanEvent(req.body ?? {}, { partial: false })
  res.status(201).json({ event: adminEvent(await insertEvent(fields)) })
})

admin.patch('/events/:id', async (req, res) => {
  const before = getEvent(req.params.id)
  if (!before) return res.status(404).json({ error: 'Event not found' })
  const fields = cleanEvent(req.body ?? {}, { partial: true, before })
  if (fields.categories) {
    // A category can only go once nobody is racing in it.
    const kept = new Set(fields.categories.map((c) => c.id))
    for (const cat of eventCategories(before)) {
      const count = getEntries().filter((e) => e.event_id === before.id && e.category === cat.id).length
      if (count && !kept.has(cat.id)) {
        throw new InputError(`${cat.name} still has ${count} ${count === 1 ? 'racer' : 'racers'}. Move or delete them first.`)
      }
    }
  }
  // Once it has real dates, the old "current" flag no longer decides anything.
  if (fields.starts_on) fields.is_current = false
  res.json({ event: adminEvent(await updateEvent(req.params.id, fields)) })
})

admin.delete('/events/:id', async (req, res) => {
  if (!eventExists(req.params.id)) return res.status(404).json({ error: 'Event not found' })
  const count = getEntries().filter((e) => e.event_id === req.params.id).length
  if (count) {
    return res.status(409).json({ error: `This event still has ${count} ${count === 1 ? 'entry' : 'entries'}. Delete or move them first.` })
  }
  await deleteEvent(req.params.id)
  res.json({ ok: true })
})

admin.post(
  '/events/:id/poster',
  express.raw({ type: POSTER_TYPES, limit: '10mb' }),
  async (req, res) => {
    if (!eventExists(req.params.id)) return res.status(404).json({ error: 'Event not found' })
    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      return res.status(400).json({ error: 'Poster must be a JPG, PNG or WebP image' })
    }
    try {
      const url = await uploadPoster(req.params.id, req.get('content-type'), req.body)
      res.json({ event: adminEvent(await updateEvent(req.params.id, { poster_url: url })) })
    } catch (err) {
      console.error(`[r2] ${err.message}`)
      res.status(502).json({ error: err.message })
    }
  }
)

admin.get('/notifications', async (req, res) => {
  res.json({ notifications: await listNotifications(100) })
})

// ---------- WhatsApp message wording ----------

admin.get('/settings/messages', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json({ messages: getMessageTemplates(), defaults: DEFAULT_MESSAGES, brand: config.whatsapp.brand })
})

admin.put('/settings/messages', async (req, res) => {
  const body = req.body ?? {}
  const messages = {}
  for (const { id, label } of MESSAGE_KINDS) {
    const value = String(body[id] ?? '').replace(/\r\n/g, '\n').trim()
    if (!value) throw new InputError(`The ${label.toLowerCase()} message is empty`)
    if (value.length > MAX_MESSAGE_LENGTH) {
      throw new InputError(`The ${label.toLowerCase()} message is over ${MAX_MESSAGE_LENGTH} characters`)
    }
    messages[id] = value
  }
  await saveSetting('messages', messages)
  res.json({ messages: getMessageTemplates() })
})

app.use('/api/admin', admin)

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  if (err instanceof InputError) return res.status(400).json({ error: err.message })
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That file is too big (10 MB max)' })
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Bad request' })
  console.error(`[server] ${req.method} ${req.path}: ${err.message}`)
  res.status(500).json({ error: 'Something went wrong. Please try again.' })
})

// ---------- Pages ----------

if (config.isDev) {
  const { createServer } = await import('vite')
  const vite = await createServer({ root: ROOT, server: { middlewareMode: true }, appType: 'spa' })
  app.use(vite.middlewares)
} else {
  const dist = path.join(ROOT, 'dist')
  const indexHtml = readFileSync(path.join(dist, 'index.html'), 'utf8')
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }))
  app.use(express.static(dist, { index: false, maxAge: '1h' }))
  app.use((req, res) => {
    res.setHeader('Cache-Control', 'no-cache')
    const site = config.siteUrl || origin(req)
    // Share previews for an event's results page use that event's poster.
    const shared = req.path.match(/^\/event\/([^/]+)$/)
    const poster = (shared ? getEvent(shared[1]) : getLiveEvent())?.poster_url
    const posterUrl = poster ? (poster.startsWith('/') ? site + poster : poster) : `${site}/apple-touch-icon.png`
    res.type('html').send(indexHtml.replaceAll('__SITE_URL__', site).replaceAll('__POSTER_URL__', posterUrl))
  })
}

// ---------- Start ----------

try {
  await reload()
} catch (err) {
  console.error(`[server] ${err.message}`)
  if (/permission denied/i.test(err.message)) {
    console.error('[server] The table exists but the service_role key may not use it. Run the latest')
    console.error('[server] supabase/schema.sql in the Supabase SQL Editor (it grants access), and check that')
    console.error('[server] SUPABASE_SERVICE_ROLE_KEY is the secret / service_role key, not the publishable one.')
  } else {
    console.error('[server] Did you run supabase/schema.sql in the Supabase SQL Editor?')
  }
  process.exit(1)
}
setInterval(() => reload().catch((err) => console.error(`[sync] ${err.message}`)), config.syncSeconds * 1000)
startNotifier()

const { provider, ready } = providerStatus()
app.listen(config.port, () => {
  console.log(`[server] Time Attack running on http://localhost:${config.port}`)
  console.log(`[server] WhatsApp provider: ${provider}${ready ? '' : ' (NOT fully configured)'}`)
})
