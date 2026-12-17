import { readFileSync } from 'node:fs'
import path from 'node:path'
import express from 'express'
import { config, ROOT } from './config.js'
import { login, logout, isAdmin, requireAdmin } from './auth.js'
import { providerStatus } from './whatsapp.js'
import { rememberSiteUrl, sendWelcomeIfNeeded, startNotifier } from './notifier.js'
import { POSTER_TYPES, r2Ready, uploadPoster } from './r2.js'
import {
  changes, reload, syncStatus, getEntries, getEvents, getCurrentEvent, publicBoard,
  insertEntry, updateEntry, deleteEntry, listNotifications,
  insertEvent, updateEvent, deleteEvent, makeCurrent,
} from './store.js'
import { CATEGORY_IDS, EMPTY_NAME, EMPTY_TIME, isValidTime } from '../shared/ranking.js'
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

app.get('/api/board', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json(publicBoard())
})

// Live updates over Server-Sent Events: every open page gets the new board
// the moment anything changes.
app.get('/api/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  const send = () => res.write(`event: board\ndata: ${JSON.stringify(publicBoard())}\n\n`)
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
  return getEvents().some((e) => e.id === id)
}

function cleanEntry(body, { partial }) {
  const out = {}
  if (!partial || 'event_id' in body) {
    const eventId = body.event_id || getCurrentEvent()?.id
    if (!eventId) throw new InputError('Create an event first (Race Control, Events)')
    if (!eventExists(eventId)) throw new InputError('That event no longer exists')
    out.event_id = eventId
  }
  if (!partial || 'category' in body) {
    if (!CATEGORY_IDS.includes(body.category)) throw new InputError('Choose a valid category')
    out.category = body.category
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

function cleanPrizes(prizes) {
  const out = {}
  for (const id of CATEGORY_IDS) {
    const rows = Array.isArray(prizes?.[id]) ? prizes[id] : []
    out[id] = rows
      .slice(0, 10)
      .map((p) => ({ title: text(p?.title, 40), detail: text(p?.detail, 140) }))
      .filter((p) => p.title || p.detail)
  }
  return out
}

function cleanEvent(body, { partial }) {
  const out = {}
  if (!partial || 'title' in body) {
    out.title = text(body.title, 80)
    if (!out.title) throw new InputError('Give the event a name')
  }
  if ('tagline' in body) out.tagline = text(body.tagline, 140) || null
  if ('dates' in body) out.dates = text(body.dates, 60) || null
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
  if ('prizes' in body) out.prizes = cleanPrizes(body.prizes)
  return out
}

admin.get('/entries', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json({
    entries: getEntries(),
    events: getEvents(),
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
  const changes = cleanEntry(req.body ?? {}, { partial: true })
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
  // The first event becomes the one the public sees.
  if (!getCurrentEvent()) fields.is_current = true
  res.status(201).json({ event: await insertEvent(fields) })
})

admin.patch('/events/:id', async (req, res) => {
  if (!eventExists(req.params.id)) return res.status(404).json({ error: 'Event not found' })
  res.json({ event: await updateEvent(req.params.id, cleanEvent(req.body ?? {}, { partial: true })) })
})

admin.post('/events/:id/current', async (req, res) => {
  if (!eventExists(req.params.id)) return res.status(404).json({ error: 'Event not found' })
  await makeCurrent(req.params.id)
  res.json({ ok: true })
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
      res.json({ event: await updateEvent(req.params.id, { poster_url: url }) })
    } catch (err) {
      console.error(`[r2] ${err.message}`)
      res.status(502).json({ error: err.message })
    }
  }
)

admin.get('/notifications', async (req, res) => {
  res.json({ notifications: await listNotifications(100) })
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
    const poster = getCurrentEvent()?.poster_url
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
