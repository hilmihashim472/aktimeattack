import { useEffect, useMemo, useRef, useState } from 'react'
import { isValidTime } from '../../shared/ranking'
import { eventCategories } from '../../shared/events'
import { STATUS_SUFFIX, blankFields, fieldsFromEntry } from './fields'
import Icon from '../components/Icon'
import LapTimeInput from './LapTimeInput'
import PhoneInput from './PhoneInput'
import { canonicalPhone, formatPhone } from '../../shared/phone'
import styles from './Admin.module.css'

function validate(f) {
  const errors = {}
  if (f.time.trim() && !isValidTime(f.time)) errors.time = 'Seconds go up to 59. Check the time.'
  if (f.phone && !canonicalPhone(f.phone)) errors.phone = 'That number looks too short or too long'
  return errors
}

// `events` gives each event's categories; `pickEvent` also lets staff move
// the entry to another event.
export default function EntryForm({
  initial,
  events = [],
  pickEvent = false,
  onSubmit,
  submitLabel,
  submitIcon = 'check',
  onCancel,
  idPrefix,
  keepCategory,
}) {
  const [fields, setFields] = useState(initial)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const nameRef = useRef(null)

  // Fall back to the event's first category when the chosen one isn't in it.
  const categories = eventCategories(events.find((e) => e.id === fields.event_id))
  const category = categories.some((c) => c.id === fields.category) ? fields.category : categories[0].id

  const set = (key) => (e) => {
    setFields((f) => ({ ...f, [key]: e.target.value }))
    if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const found = validate(fields)
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    const ok = await onSubmit({
      event_id: fields.event_id,
      category,
      name: fields.name.trim(),
      time: fields.time.trim(),
      phone: fields.phone.trim(),
    })
    setBusy(false)
    if (ok && keepCategory) {
      setFields(blankFields(fields.event_id, category))
      nameRef.current?.focus()
    }
  }

  const id = (name) => `${idPrefix}-${name}`

  return (
    <form onSubmit={handleSubmit} className={styles.form} noValidate>
      {pickEvent && events.length > 1 && (
        <div className="field">
          <label className="field-label" htmlFor={id('event')}>Event</label>
          <select id={id('event')} className="input" value={fields.event_id} onChange={set('event_id')}>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
                {STATUS_SUFFIX[ev.status] ?? ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {categories.length > 1 && (
        <div className="field">
          <span className="field-label" id={id('cat')}>Category</span>
          <div className="segmented" role="group" aria-labelledby={id('cat')}>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() => setFields((f) => ({ ...f, category: c.id }))}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="field">
        <label className="field-label" htmlFor={id('name')}>Player name</label>
        <input
          ref={nameRef}
          id={id('name')}
          className="input"
          value={fields.name}
          onChange={set('name')}
          maxLength={30}
          autoComplete="off"
          placeholder="e.g. Aiman"
        />
      </div>

      <div className="field">
        <label className="field-label" id={`${id('time')}-label`} htmlFor={id('time')}>
          Lap time
        </label>
        <LapTimeInput
          id={id('time')}
          value={fields.time}
          onChange={(time) => {
            setFields((f) => ({ ...f, time }))
            if (errors.time) setErrors((x) => ({ ...x, time: undefined }))
          }}
          invalid={Boolean(errors.time)}
          describedBy={id('time-hint')}
        />
        <span className={`field-hint ${errors.time ? styles.fieldError : ''}`} id={id('time-hint')}>
          {errors.time ?? 'Type the numbers, the cursor moves on by itself. Leave empty to add it later.'}
        </span>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={id('phone')}>Phone</label>
        <PhoneInput
          id={id('phone')}
          value={fields.phone}
          onChange={(phone) => {
            setFields((f) => ({ ...f, phone }))
            if (errors.phone) setErrors((x) => ({ ...x, phone: undefined }))
          }}
          invalid={Boolean(errors.phone)}
          describedBy={id('phone-hint')}
        />
        <span className={`field-hint ${errors.phone ? styles.fieldError : ''}`} id={id('phone-hint')}>
          {errors.phone ??
            (canonicalPhone(fields.phone)
              ? `WhatsApp goes to ${formatPhone(fields.phone)}. Private.`
              : 'Private. Gets the scoreboard link on WhatsApp.')}
        </span>
      </div>

      <div className={styles.formActions}>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          <Icon name={submitIcon} />
          {busy ? 'Saving' : submitLabel}
        </button>
      </div>
    </form>
  )
}

export function EditDialog({ entry, events, onClose, onSave }) {
  const dialog = useRef(null)
  const initial = useMemo(() => (entry ? fieldsFromEntry(entry) : null), [entry])

  useEffect(() => {
    if (entry && !dialog.current.open) dialog.current.showModal()
    else if (!entry && dialog.current.open) dialog.current.close()
  }, [entry])

  return (
    <dialog ref={dialog} className={styles.dialog} onClose={onClose} aria-labelledby="edit-title">
      {entry && initial && (
        <div className={styles.dialogBody}>
          <h2 id="edit-title">Edit entry</h2>
          <EntryForm
            key={entry.id}
            events={events}
            pickEvent
            idPrefix="edit"
            initial={initial}
            submitLabel="Save changes"
            onCancel={onClose}
            onSubmit={async (fields) => {
              const ok = await onSave(entry, fields)
              if (ok) onClose()
              return ok
            }}
          />
        </div>
      )}
    </dialog>
  )
}
