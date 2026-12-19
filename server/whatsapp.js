import { config } from './config.js'
import { canonicalPhone } from '../shared/phone.js'

const wa = config.whatsapp

// "011-2629 5499", "+60 11..." and "+60011..." all become "601126295499".
export function normalizePhone(raw) {
  return canonicalPhone(raw, wa.defaultCountry)?.slice(1) ?? null
}

export function providerStatus() {
  const ready = {
    log: true,
    meta: Boolean(wa.meta.token && wa.meta.phoneNumberId && wa.meta.welcomeTemplate && wa.meta.rankTemplate),
    waha: Boolean(wa.waha.url),
  }
  return { provider: wa.provider, ready: ready[wa.provider] ?? false }
}

// Node's fetch only says "fetch failed"; the reason (DNS, refused, certificate)
// is in err.cause. Put it in the error so the message log shows it.
async function request(url, options, service) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(20000) })
  } catch (err) {
    const cause = err.cause?.code || err.cause?.message || err.message
    throw new Error(`Could not reach ${service} at ${new URL(url).origin}: ${cause}`, { cause: err })
  }
}

// `message` is { kind, text, params }. Plain-text providers send `text`;
// Meta sends an approved template filled with `params` in order.
export async function sendWhatsApp(phone, message) {
  const to = normalizePhone(phone)
  if (!to) throw new Error(`"${phone}" is not a usable phone number`)

  switch (wa.provider) {
    case 'log':
      console.log(`[whatsapp:test] to ${to} (${message.kind}):\n${message.text}\n`)
      return { to }
    case 'meta':
      return sendMeta(to, message)
    case 'waha':
      return sendWaha(to, message)
    default:
      throw new Error(`Unknown WHATSAPP_PROVIDER "${wa.provider}"`)
  }
}

async function sendMeta(to, { kind, params }) {
  const { token, phoneNumberId, apiVersion, language, welcomeTemplate, rankTemplate } = wa.meta
  const template = kind === 'welcome' ? welcomeTemplate : rankTemplate
  if (!token || !phoneNumberId || !template) {
    throw new Error('Meta WhatsApp is not fully configured (token, phone number id, templates)')
  }
  const res = await request(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: template,
        language: { code: language },
        components: [
          { type: 'body', parameters: params.map((text) => ({ type: 'text', text: String(text) })) },
        ],
      },
    }),
  }, 'Meta')
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error?.message || `Meta API responded ${res.status}`)
  return { to, id: body?.messages?.[0]?.id }
}

async function sendWaha(to, { text }) {
  const { url, apiKey, session } = wa.waha
  if (!url) throw new Error('WAHA_URL is not set')
  if (!/^https?:\/\//.test(url)) throw new Error(`WAHA_URL must start with https:// (it is "${url}")`)
  const res = await request(`${url}/api/sendText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'X-Api-Key': apiKey } : {}) },
    body: JSON.stringify({ session, chatId: `${to}@c.us`, text }),
  }, 'WAHA')
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`WAHA responded ${res.status} ${detail.slice(0, 200)}`)
  }
  return { to }
}
