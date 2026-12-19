import { config } from './config.js'
import { sendWhatsApp } from './whatsapp.js'
import { changes, getEntries, getEvent, getEvents, getMessageTemplates, markFields, logNotification } from './store.js'
import { EMPTY_NAME, forEvent, rankCategory } from '../shared/ranking.js'
import { categoryName, eventCategories } from '../shared/events.js'
import { renderMessage } from '../shared/messages.js'

let requestSiteUrl = ''

// Used when PUBLIC_SITE_URL isn't set: the address the admin is browsing on.
export function rememberSiteUrl(url) {
  if (!config.siteUrl && url) requestSiteUrl = url
}

function siteUrl() {
  return config.siteUrl || requestSiteUrl || `http://localhost:${config.port}`
}

// Each event has its own results page, which keeps working after it ends.
function eventLink(entry) {
  return entry.event_id ? `${siteUrl()}/event/${entry.event_id}` : siteUrl()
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
// Other providers send the wording set in Race Control -> Messages.
function welcomeMessage(entry) {
  const event = getEvent(entry.event_id)
  const ranked = findRanked(entry) ?? entry
  const values = {
    name: displayName(entry),
    event: event?.title || config.whatsapp.brand,
    category: categoryName(event, entry.category),
    result: ranked.rank ? `${position(ranked.rank)} with ${ranked.time}` : 'registered, waiting for your run',
    link: eventLink(entry),
    brand: config.whatsapp.brand,
  }
  return {
    kind: 'welcome',
    text: renderMessage(getMessageTemplates().welcome, values),
    params: [values.name, values.event, values.category, values.result, values.link],
  }
}

function rankChangeMessage(entry, oldRank, newRank) {
  const event = getEvent(entry.event_id)
  const values = {
    name: displayName(entry),
    event: event?.title || config.whatsapp.brand,
    category: categoryName(event, entry.category),
    old_position: position(oldRank),
    new_position: position(newRank),
    headline: newRank && newRank < oldRank ? 'You moved up!' : 'Someone just changed the podium.',
    link: eventLink(entry),
    brand: config.whatsapp.brand,
  }
  return {
    kind: 'rank_change',
    text: renderMessage(getMessageTemplates().rank_change, values),
    params: [values.name, values.category, values.old_position, values.new_position, values.link],
  }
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
    for (const event of getEvents()) {
      const eventEntries = forEvent(getEntries(), event.id)
      for (const cat of eventCategories(event)) {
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
