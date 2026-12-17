import { useRef, useState } from 'react'
import styles from './LapTimeInput.module.css'

const EMPTY = { min: '', sec: '', ms: '' }

// "1:23.456" -> { min: '1', sec: '23', ms: '456' }. Also accepts "83.456" and "1.23.456".
function split(value) {
  const m = String(value ?? '').trim().match(/^(?:(\d{1,2})[:.\s])?(\d{1,2})(?:[.:,](\d{1,3}))?$/)
  if (!m || value === '0:00.000') return EMPTY
  return { min: m[1] ?? '0', sec: m[2], ms: m[3] ?? '' }
}

// What the form stores: "" while empty, otherwise "m:ss.mmm".
function join({ min, sec, ms }) {
  if (!min && !sec && !ms) return ''
  return `${Number(min || 0)}:${(sec || '0').padStart(2, '0')}.${(ms || '0').padEnd(3, '0')}`
}

const FIELDS = [
  { key: 'min', max: 1, label: 'Minutes', placeholder: '0' },
  { key: 'sec', max: 2, label: 'Seconds', placeholder: '00' },
  { key: 'ms', max: 3, label: 'Milliseconds', placeholder: '000' },
]

// Lap time as three number boxes: min : sec . ms. Each box opens the number
// pad and jumps to the next one when full. ":" "." or space also jump ahead,
// Backspace in an empty box goes back, and pasting "1:23.456" fills all three.
export default function LapTimeInput({ id, value, onChange, invalid, describedBy }) {
  const [parts, setParts] = useState(() => split(value))
  const [emitted, setEmitted] = useState(value)
  const refs = useRef([])

  // The form cleared or replaced the value (e.g. after adding a racer).
  if (value !== emitted) {
    setEmitted(value)
    setParts(split(value))
  }

  function update(next) {
    setParts(next)
    const joined = join(next)
    setEmitted(joined)
    onChange(joined)
  }

  const focus = (i) => {
    const el = refs.current[i]
    if (el) {
      el.focus()
      el.select()
    }
  }

  function handleChange(i, raw) {
    const { key, max } = FIELDS[i]
    // A separator typed at the end means "next box".
    if (/[:.,\s]$/.test(raw) && i < 2) return focus(i + 1)
    const digits = raw.replace(/\D/g, '').slice(0, max)
    update({ ...parts, [key]: digits })
    if (digits.length === max && i < 2) focus(i + 1)
  }

  function handleKeyDown(i, e) {
    const el = e.currentTarget
    if (e.key === 'Backspace' && !el.value && i > 0) {
      e.preventDefault()
      focus(i - 1)
    } else if (e.key === 'ArrowLeft' && el.selectionStart === 0 && i > 0) {
      e.preventDefault()
      focus(i - 1)
    } else if (e.key === 'ArrowRight' && el.selectionEnd === el.value.length && i < 2) {
      e.preventDefault()
      focus(i + 1)
    }
  }

  function handlePaste(e) {
    const text = e.clipboardData.getData('text')
    const pasted = split(text)
    if (pasted === EMPTY || !/[:.]/.test(text)) return
    e.preventDefault()
    update(pasted)
    focus(2)
  }

  const secTooBig = Number(parts.sec) > 59

  return (
    <div className={`${styles.wrap} ${invalid || secTooBig ? styles.invalid : ''}`} role="group" aria-labelledby={`${id}-label`} aria-describedby={describedBy}>
      {FIELDS.map((f, i) => (
        <div key={f.key} className={`${styles.cell} ${styles[f.key]}`}>
          {i > 0 && (
            <span className={styles.sep} aria-hidden="true">
              {i === 1 ? ':' : '.'}
            </span>
          )}
          <input
            ref={(el) => (refs.current[i] = el)}
            id={i === 0 ? id : undefined}
            className={`${styles.box} tabular`}
            value={parts[f.key]}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.target.select()}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            placeholder={f.placeholder}
            aria-label={f.label}
            aria-invalid={f.key === 'sec' && secTooBig ? true : undefined}
          />
          <span className={styles.unit} aria-hidden="true">
            {f.key}
          </span>
        </div>
      ))}
      {(parts.min || parts.sec || parts.ms) && (
        <button
          type="button"
          className={styles.clear}
          onClick={() => {
            update(EMPTY)
            focus(0)
          }}
          aria-label="Clear lap time"
        >
          Clear
        </button>
      )}
    </div>
  )
}
