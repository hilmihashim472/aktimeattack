import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Local development reads .env; on Coolify the variables come from the
// environment settings instead.
const envFile = path.join(ROOT, '.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

const env = process.env

function required(name, ...fallbacks) {
  for (const key of [name, ...fallbacks]) {
    if (env[key]) return env[key]
  }
  console.error(`[config] Missing required environment variable ${name}. See .env.example.`)
  process.exit(1)
}

export const config = {
  isDev: process.argv.includes('--dev'),
  port: Number(env.PORT) || 3000,

  supabaseUrl: required('SUPABASE_URL', 'VITE_SUPABASE_URL'),
  supabaseServiceKey: required('SUPABASE_SERVICE_ROLE_KEY'),
  table: env.SUPABASE_TABLE || 'akta_leaderboard',
  logTable: env.SUPABASE_LOG_TABLE || 'akta_notifications',
  eventsTable: env.SUPABASE_EVENTS_TABLE || 'akta_events',
  settingsTable: env.SUPABASE_SETTINGS_TABLE || 'akta_settings',

  // Decides when an event starts and ends: from midnight on its first day to
  // midnight after its last day, in this time zone.
  timeZone: env.TIMEZONE || 'Asia/Kuala_Lumpur',

  adminPassword: required('ADMIN_PASSWORD'),
  sessionSecret: required('SESSION_SECRET'),

  // The public link sent to players. Falls back to the request host.
  siteUrl: (env.PUBLIC_SITE_URL || '').replace(/\/+$/, ''),

  // How often to re-read the table, to pick up edits made directly in Supabase.
  syncSeconds: Number(env.SYNC_INTERVAL_SECONDS) || 20,
  // Wait this long after a change before sending position alerts, so a typo
  // that is fixed straight away doesn't message anyone.
  rankAlertDelaySeconds: Number(env.RANK_ALERT_DELAY_SECONDS ?? 30),

  whatsapp: {
    provider: (env.WHATSAPP_PROVIDER || 'log').toLowerCase(),
    // Country assumed for numbers typed without a country code.
    defaultCountry: (env.WHATSAPP_DEFAULT_COUNTRY || 'MY').toUpperCase(),
    brand: env.BRAND_NAME || 'Android King Time Attack',
    meta: {
      token: env.WHATSAPP_META_TOKEN,
      phoneNumberId: env.WHATSAPP_META_PHONE_NUMBER_ID,
      apiVersion: env.WHATSAPP_META_API_VERSION || 'v21.0',
      language: env.WHATSAPP_META_TEMPLATE_LANGUAGE || 'en',
      welcomeTemplate: env.WHATSAPP_META_TEMPLATE_WELCOME,
      rankTemplate: env.WHATSAPP_META_TEMPLATE_RANK_CHANGE,
    },
    waha: {
      url: (env.WAHA_URL || '').replace(/\/+$/, ''),
      apiKey: env.WAHA_API_KEY,
      session: env.WAHA_SESSION || 'default',
    },
  },

  // Cloudflare R2 for event posters. Optional: without it, paste a poster URL instead.
  r2: {
    accountId: env.R2_ACCOUNT_ID,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    bucket: env.R2_BUCKET,
    publicUrl: (env.R2_PUBLIC_URL || '').replace(/\/+$/, ''),
  },
}

try {
  new Intl.DateTimeFormat('en-CA', { timeZone: config.timeZone })
} catch {
  console.error(`[config] TIMEZONE "${config.timeZone}" is not a time zone. Use a name like Asia/Kuala_Lumpur.`)
  process.exit(1)
}
