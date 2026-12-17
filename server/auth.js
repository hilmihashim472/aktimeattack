import { createHmac, timingSafeEqual } from 'node:crypto'
import { config } from './config.js'

const COOKIE = 'akta_admin'
const SESSION_HOURS = 24 * 7
const MAX_ATTEMPTS = 8
const LOCK_MINUTES = 15

const attempts = new Map()

function sign(value) {
  return createHmac('sha256', config.sessionSecret).update(value).digest('base64url')
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a))
  const y = Buffer.from(String(b))
  return x.length === y.length && timingSafeEqual(x, y)
}

function readCookie(req, name) {
  const header = req.headers.cookie || ''
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return null
}

export function isAdmin(req) {
  const token = readCookie(req, COOKIE)
  if (!token) return false
  const [expires, signature] = token.split('.')
  return Boolean(signature) && safeEqual(signature, sign(expires)) && Number(expires) > Date.now()
}

function cookieFlags(req) {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https'
  return `Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`
}

export function login(req, res) {
  const ip = req.ip
  const record = attempts.get(ip) ?? { count: 0, until: 0 }
  if (record.until > Date.now()) {
    const minutes = Math.ceil((record.until - Date.now()) / 60000)
    return res.status(429).json({ error: `Too many attempts. Try again in ${minutes} min.` })
  }

  if (!safeEqual(req.body?.password ?? '', config.adminPassword)) {
    record.count += 1
    if (record.count >= MAX_ATTEMPTS) Object.assign(record, { count: 0, until: Date.now() + LOCK_MINUTES * 60000 })
    attempts.set(ip, record)
    return res.status(401).json({ error: 'Wrong password' })
  }

  attempts.delete(ip)
  const expires = String(Date.now() + SESSION_HOURS * 3600 * 1000)
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${expires}.${sign(expires)}; Max-Age=${SESSION_HOURS * 3600}; ${cookieFlags(req)}`
  )
  res.json({ ok: true })
}

export function logout(req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Max-Age=0; ${cookieFlags(req)}`)
  res.json({ ok: true })
}

export function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next()
  res.status(401).json({ error: 'Please log in' })
}
