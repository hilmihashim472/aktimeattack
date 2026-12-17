import { createHash, createHmac, randomBytes } from 'node:crypto'
import { config } from './config.js'

const r2 = config.r2

export function r2Ready() {
  return Boolean(r2.accountId && r2.accessKeyId && r2.secretAccessKey && r2.bucket && r2.publicUrl)
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const hmac = (key, data) => createHmac('sha256', key).update(data).digest()
const encodeKey = (key) => key.split('/').map((part) => encodeURIComponent(part)).join('/')

// Signs an S3 request (AWS Signature Version 4), which R2 accepts.
// Exported with an injectable clock and credentials so it can be checked
// against a reference implementation.
export function signS3Request({ method, host, path, headers, body, accessKeyId, secretAccessKey, region = 'auto', now = new Date() }) {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const day = amzDate.slice(0, 8)
  const payloadHash = sha256(body)
  const all = { ...headers, host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate }
  const names = Object.keys(all).map((n) => n.toLowerCase()).sort()
  const lower = Object.fromEntries(Object.entries(all).map(([k, v]) => [k.toLowerCase(), String(v).trim()]))
  const signedHeaders = names.join(';')
  const canonical = [method, path, '', names.map((n) => `${n}:${lower[n]}\n`).join(''), signedHeaders, payloadHash].join('\n')
  const scope = `${day}/${region}/s3/aws4_request`
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n')
  const key = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, day), region), 's3'), 'aws4_request')
  const signature = createHmac('sha256', key).update(toSign).digest('hex')
  return {
    ...all,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  }
}

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const POSTER_TYPES = Object.keys(EXTENSIONS)

// Uploads a poster image and returns its public URL.
export async function uploadPoster(eventId, contentType, body) {
  if (!r2Ready()) throw new Error('Cloudflare R2 is not set up. Paste a poster URL instead.')
  const ext = EXTENSIONS[contentType]
  if (!ext) throw new Error('Poster must be a JPG, PNG or WebP image')

  const key = `posters/${eventId}-${Date.now()}-${randomBytes(3).toString('hex')}.${ext}`
  const host = `${r2.accountId}.r2.cloudflarestorage.com`
  const path = `/${encodeURIComponent(r2.bucket)}/${encodeKey(key)}`
  const headers = signS3Request({
    method: 'PUT',
    host,
    path,
    headers: { 'content-type': contentType, 'cache-control': 'public, max-age=31536000, immutable' },
    body,
    accessKeyId: r2.accessKeyId,
    secretAccessKey: r2.secretAccessKey,
  })
  delete headers.host

  const res = await fetch(`https://${host}${path}`, { method: 'PUT', headers, body })
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).match(/<Message>(.*?)<\/Message>/)?.[1]
    throw new Error(`R2 upload failed (${res.status})${detail ? `: ${detail}` : ''}`)
  }
  return `${r2.publicUrl}/${encodeKey(key)}`
}
