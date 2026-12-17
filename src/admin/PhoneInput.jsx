import { useState } from 'react'
import { COUNTRIES, DEFAULT_COUNTRY, countryByIso, joinPhone, splitPhone, stripLeadingZeros } from '../../shared/phone'
import styles from './PhoneInput.module.css'

// Country code picker plus the number. A leading 0 is dropped as you type
// ("012..." becomes "12..."), so the saved value is "+60123456789", the form
// WhatsApp needs. Pasting a full "+65 9123 4567" switches the country too.
export default function PhoneInput({ id, value, onChange, invalid, describedBy }) {
  const [parts, setParts] = useState(() => splitPhone(value))
  const [emitted, setEmitted] = useState(value)

  // The form cleared or replaced the value. Keep the chosen country on a clear.
  if (value !== emitted) {
    setEmitted(value)
    setParts((p) => (value ? splitPhone(value) : { ...p, national: '' }))
  }

  function update(next) {
    setParts(next)
    const joined = joinPhone(next.iso, next.national)
    setEmitted(joined)
    onChange(joined)
  }

  function handleNumber(raw) {
    // A full international number typed or pasted into the box.
    if (/^\s*(\+|00)/.test(raw)) return update(splitPhone(raw, parts.iso || DEFAULT_COUNTRY))
    update({ ...parts, national: stripLeadingZeros(raw.replace(/\D/g, '')).slice(0, 14) })
  }

  const country = countryByIso(parts.iso)

  return (
    <div className={`${styles.wrap} ${invalid ? styles.invalid : ''}`}>
      <label className={styles.country}>
        <span className="visually-hidden">Country code</span>
        <span className={`${styles.countryText} tabular`} aria-hidden="true">
          {country ? (
            <>
              <span className={styles.iso}>{country.iso}</span> +{country.code}
            </>
          ) : (
            '+'
          )}
        </span>
        <select value={parts.iso} onChange={(e) => update({ ...parts, iso: e.target.value })}>
          {COUNTRIES.map((c) => (
            <option key={c.iso} value={c.iso}>
              {c.name} (+{c.code})
            </option>
          ))}
          <option value="">Other (type the full number with its code)</option>
        </select>
        <svg viewBox="0 0 24 24" className={styles.chevron} aria-hidden="true">
          <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </label>
      <input
        id={id}
        className={`${styles.number} tabular`}
        type="tel"
        inputMode="tel"
        value={parts.national}
        onChange={(e) => handleNumber(e.target.value)}
        autoComplete="off"
        placeholder={country ? '12 345 6789' : 'Country code and number'}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
    </div>
  )
}
