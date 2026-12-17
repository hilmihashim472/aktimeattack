import { config } from './config.js'
import { sendWhatsApp } from './whatsapp.js'
import { changes, getEntries, getEvents, markFields, logNotification } from './store.js'
import { CATEGORIES, EMPTY_NAME, forEvent, rankCategory } from '../shared/ranking.js'

let requestSiteUrl = ''

// Used when PUBLIC_SITE_URL isn't set: the address the admin is browsing on.
export function rememberSiteUrl(url) {
  if (!config.siteUrl && url) requestSiteUrl = url
}

function siteUrl() {
  return config.siteUrl || requestSiteUrl || `http://localhost:${config.port}`
}

function shortCategory(id) {
  return CATEGORIES.find((c) => c.id === id)?.short ?? id
}

function displayName(entry) {
  return entry.name && entry.name !== EMPTY_NAME ? entry.name : 'racer'
}

function position(rank) {
  return rank ? `P${rank}` : 'not ranked yet'
}

function findRanked(entry) {
  const sameEvent = forEvent(getEntries(), entry.event_id)
  return rankCategory(sameEvent, entry.category).find((e) => e.id === entry.id) ?? null
}

function eventTitle(entry) {
  return getEvents().find((e) => e.id === entry.event_id)?.title
}

async function deliver(entry, message) {
  try {
    await sendWhatsApp(entry.phone, message)
    await logNotification({
      entry_id: entry.id, kind: message.kind, player_name: entry.name,
      phone: entry.phone, message: message.text, status: 'sent',
    })
    return true
  } catch (err) {
    console.error(`[notifier] ${message.kind} to ${entry.name} failed: ${err.message}`)
    await logNotification({
      entry_id: entry.id, kind: message.kind, player_name: entry.name,
      phone: entry.phone, message: message.text, status: 'failed', error: err.message,
    })
    return false
  }
}

// Template parameters, in order, for Meta:
//   welcome:     {{1}} name, {{2}} event, {{3}} category, {{4}} result, {{5}} link
//   rank_change: {{1}} name, {{2}} category, {{3}} old position, {{4}} new position, {{5}} link
function welcomeMessage(entry) {
  const ranked = findRanked(entry) ?? entry
  const result = ranked.rank ? `${position(ranked.rank)} with ${ranked.time}` : 'registered, waiting for your run'
  const event = eventTitle(entry) || config.whatsapp.brand
  const params = [displayName(entry), event, shortCategory(entry.category), result, siteUrl()]
  const text = [
    `Hi ${params[0]}, thanks for racing in the ${config.whatsapp.brand} at *${params[1]}* (${params[2]} category).`,
    '',
    `Your result: *${params[3]}*`,
    '',
    'Follow the live scoreboard and see where you stand:',
    params[4],
  ].join('\n')
  return { kind: 'welcome', text, params }
}

function rankChangeMessage(entry, oldRank, newRank) {
  const params = [displayName(entry), shortCategory(entry.category), position(oldRank), position(newRank), siteUrl()]
  const lead = newRank && newRank < oldRank ? 'You moved up!' : 'Someone just changed the podium.'
  const text = [
    `Position update for ${params[0]} (${params[1]} category). ${lead}`,
    '',
    `You were *${params[2]}*, you are now *${params[3]}*.`,
    '',
    'See the live scoreboard:',
    params[4],
  ].join('\n')
  return { kind: 'rank_change', text, params }
}

// Sends the scoreboard link once per entry, as soon as it has a phone number.
export async function sendWelcomeIfNeeded(entry, { force = false } = {}) {
  if (!entry?.phone || (entry.link_sent_at && !force)) return false
  const ok = await deliver(entry, welcomeMessage(entry))
  if (ok) await markFields(entry.id, { link_sent_at: new Date().toISOString() })
  return ok
}

// Position alerts: anyone who was P1-P3 and whose position has since changed
// gets a message. last_rank remembers the position we last saw for each entry.
let timer = null
let running = false
let rerun = false

export function scheduleRankCheck() {
  clearTimeout(timer)
  timer = setTimeout(runRankCheck, config.rankAlertDelaySeconds * 1000)
}

async function runRankCheck() {
  if (running) {
    rerun = true
    return
  }
  running = true
  try {
    const eventIds = new Set(getEntries().map((e) => e.event_id))
    for (const eventId of eventIds) {
      const eventEntries = forEvent(getEntries(), eventId)
      for (const cat of CATEGORIES) {
        for (const entry of rankCategory(eventEntries, cat.id)) {
          const oldRank = entry.last_rank ?? null
          const newRank = entry.rank
          if (oldRank === newRank) continue
          if (oldRank !== null && oldRank <= 3 && entry.phone) {
            await deliver(entry, rankChangeMessage(entry, oldRank, newRank))
          }
          await markFields(entry.id, { last_rank: newRank })
        }
      }
    }
  } catch (err) {
    console.error(`[notifier] Position check failed: ${err.message}`)
  } finally {
    running = false
    if (rerun) {
      rerun = false
      scheduleRankCheck()
    }
  }
}

export function startNotifier() {
  changes.on('change', scheduleRankCheck)
  scheduleRankCheck()
}
