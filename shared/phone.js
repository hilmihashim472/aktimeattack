// Phone numbers are stored in international form, "+60123456789", which is
// what WhatsApp needs. Shared by the admin form and the server.

export const COUNTRIES = [
  { iso: 'MY', name: 'Malaysia', code: '60' },
  { iso: 'SG', name: 'Singapore', code: '65' },
  { iso: 'BN', name: 'Brunei', code: '673' },
  { iso: 'ID', name: 'Indonesia', code: '62' },
  { iso: 'TH', name: 'Thailand', code: '66' },
  { iso: 'PH', name: 'Philippines', code: '63' },
  { iso: 'VN', name: 'Vietnam', code: '84' },
  { iso: 'KH', name: 'Cambodia', code: '855' },
  { iso: 'MM', name: 'Myanmar', code: '95' },
  { iso: 'CN', name: 'China', code: '86' },
  { iso: 'HK', name: 'Hong Kong', code: '852' },
  { iso: 'TW', name: 'Taiwan', code: '886' },
  { iso: 'JP', name: 'Japan', code: '81' },
  { iso: 'KR', name: 'South Korea', code: '82' },
  { iso: 'IN', name: 'India', code: '91' },
  { iso: 'PK', name: 'Pakistan', code: '92' },
  { iso: 'BD', name: 'Bangladesh', code: '880' },
  { iso: 'LK', name: 'Sri Lanka', code: '94' },
  { iso: 'NP', name: 'Nepal', code: '977' },
  { iso: 'AE', name: 'United Arab Emirates', code: '971' },
  { iso: 'SA', name: 'Saudi Arabia', code: '966' },
  { iso: 'AU', name: 'Australia', code: '61' },
  { iso: 'NZ', name: 'New Zealand', code: '64' },
  { iso: 'GB', name: 'United Kingdom', code: '44' },
  { iso: 'DE', name: 'Germany', code: '49' },
  { iso: 'FR', name: 'France', code: '33' },
  { iso: 'US', name: 'United States / Canada', code: '1' },
]

export const DEFAULT_COUNTRY = 'MY'

// Longest codes first, so +673 (Brunei) wins over +6x.
const BY_CODE = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length)

export const countryByIso = (iso) => COUNTRIES.find((c) => c.iso === iso)

// Drop the trunk prefix: "0123456789" -> "123456789".
export const stripLeadingZeros = (digits) => digits.replace(/^0+/, '')

// Any way a number might be typed -> { iso, national }.
// iso is '' when the country code isn't in the list (national then holds the
// full international digits).
export function splitPhone(raw, fallbackIso = DEFAULT_COUNTRY) {
  const text = String(raw ?? '').trim()
  let digits = text.replace(/\D/g, '')
  if (!digits) return { iso: fallbackIso, national: '' }

  const international = text.startsWith('+') || text.startsWith('00')
  if (text.startsWith('00')) digits = digits.slice(2)

  const fallback = countryByIso(fallbackIso)
  // "60123456789" typed without the plus: already includes the country code.
  const looksPrefixed = !international && fallback && digits.startsWith(fallback.code) && digits.length >= 10 && !digits.startsWith('0')

  if (international || looksPrefixed) {
    const country = BY_CODE.find((c) => digits.startsWith(c.code))
    if (!country) return { iso: '', national: digits }
    return { iso: country.iso, national: stripLeadingZeros(digits.slice(country.code.length)) }
  }
  return { iso: fallbackIso, national: stripLeadingZeros(digits) }
}

export function joinPhone(iso, national) {
  const digits = stripLeadingZeros(String(national ?? '').replace(/\D/g, ''))
  if (!digits) return ''
  const country = countryByIso(iso)
  return `+${country ? country.code : ''}${digits}`
}

// "+60 12-345 6789", "0123456789" ... -> "+60123456789", or null if unusable.
export function canonicalPhone(raw, fallbackIso = DEFAULT_COUNTRY) {
  const { iso, national } = splitPhone(raw, fallbackIso)
  const phone = joinPhone(iso, national)
  const total = phone.length - 1
  return total >= 8 && total <= 15 && national.length >= 6 ? phone : null
}

// "+60123456789" -> "+60 123456789" for display.
export function formatPhone(phone) {
  const canonical = canonicalPhone(phone)
  if (!canonical) return phone ?? ''
  const { iso, national } = splitPhone(canonical)
  const country = countryByIso(iso)
  return country ? `+${country.code} ${national}` : canonical
}

// "+60123456789" -> "0123456789" (how a number is written at home), or
// "+6591234567" for other countries. Partial numbers work too, for search.
export function localDigits(raw) {
  const { iso, national } = splitPhone(raw)
  if (!national) return ''
  if (iso === 'MY') return `0${national}`
  const country = countryByIso(iso)
  return `${country ? country.code : ''}${national}`
}

export const VISIBLE_PHONE_DIGITS = 5

// "+60123456789" -> "01234*****": safe to show anyone.
export function maskPhone(phone) {
  const digits = localDigits(phone)
  if (!digits) return ''
  const shown = digits.slice(0, VISIBLE_PHONE_DIGITS)
  return `${digits.startsWith('0') ? '' : '+'}${shown}${'*'.repeat(digits.length - shown.length)}`
}
