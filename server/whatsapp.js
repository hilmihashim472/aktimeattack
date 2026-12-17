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
  const res = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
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
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error?.message || `Meta API responded ${res.status}`)
  return { to, id: body?.messages?.[0]?.id }
}

async function sendWaha(to, { text }) {
  const { url, apiKey, session } = wa.waha
  if (!url) throw new Error('WAHA_URL is not set')
  const res = await fetch(`${url}/api/sendText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'X-Api-Key': apiKey } : {}) },
    body: JSON.stringify({ session, chatId: `${to}@c.us`, text }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`WAHA responded ${res.status} ${detail.slice(0, 200)}`)
  }
  return { to }
}
