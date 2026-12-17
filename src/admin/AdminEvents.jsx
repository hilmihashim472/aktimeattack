import { useRef, useState } from 'react'
import { useAdmin } from './AdminContext'
import Icon from '../components/Icon'
import { EmptyState, Medal } from '../components/Bits'
import { CATEGORIES } from '../../shared/ranking'
import styles from './Admin.module.css'

const MAX_POSTER_MB = 10
const POSTER_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function emptyPrizes() {
  return Object.fromEntries(CATEGORIES.map((c) => [c.id, [1, 2, 3].map(() => ({ title: '', detail: '' }))]))
}

function toForm(event) {
  const prizes = emptyPrizes()
  for (const c of CATEGORIES) {
    if (event?.prizes?.[c.id]?.length) prizes[c.id] = event.prizes[c.id].map((p) => ({ ...p }))
  }
  return {
    title: event?.title ?? '',
    tagline: event?.tagline ?? '',
    dates: event?.dates ?? '',
    venue: event?.venue ?? '',
    contact_phone: event?.contact_phone ?? '',
    poster_url: event?.poster_url ?? '',
    prizes,
  }
}

function PrizeEditor({ prizes, onChange }) {
  const [cat, setCat] = useState(CATEGORIES[0].id)
  const rows = prizes[cat]
  const other = CATEGORIES.find((c) => c.id !== cat)

  const setRow = (i, key, value) =>
    onChange({ ...prizes, [cat]: rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)) })

  return (
    <fieldset className={styles.prizeEditor}>
      <legend className="field-label">Prizes</legend>
      <div className="segmented" role="tablist" aria-label="Prize category">
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)}>
            {c.short}
          </button>
        ))}
      </div>

      <ol className={styles.prizeRows}>
        {rows.map((row, i) => (
          <li key={i} className={styles.prizeRow}>
            {i < 3 ? <Medal rank={i + 1} size={30} /> : <span className={`${styles.prizePlace} tabular`}>{i + 1}</span>}
            <input
              className="input"
              value={row.title}
              onChange={(e) => setRow(i, 'title', e.target.value)}
              placeholder="RM300"
              maxLength={40}
              aria-label={`Place ${i + 1} main prize`}
            />
            <input
              className="input"
              value={row.detail}
              onChange={(e) => setRow(i, 'detail', e.target.value)}
              placeholder="Voucher RM200 + merchandise"
              maxLength={140}
              aria-label={`Place ${i + 1} extras`}
            />
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              onClick={() => onChange({ ...prizes, [cat]: rows.filter((_, j) => j !== i) })}
              aria-label={`Remove place ${i + 1}`}
            >
              <Icon name="close" />
            </button>
          </li>
        ))}
      </ol>

      <div className={styles.prizeActions}>
        {rows.length < 10 && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onChange({ ...prizes, [cat]: [...rows, { title: '', detail: '' }] })}
          >
            <Icon name="plus" /> Add place
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => onChange({ ...prizes, [other.id]: rows.map((r) => ({ ...r })) })}
        >
          Copy to {other.short}
        </button>
      </div>
    </fieldset>
  )
}

function EventEditor({ event, onDone }) {
  const { actions, posterUpload, toast } = useAdmin()
  const [form, setForm] = useState(() => toForm(event))
  const [pendingFile, setPendingFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef(null)

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function pickFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!POSTER_TYPES.includes(file.type)) return toast('Poster must be a JPG, PNG or WebP image', 'error')
    if (file.size > MAX_POSTER_MB * 1024 * 1024) return toast(`Poster must be under ${MAX_POSTER_MB} MB`, 'error')
    if (preview) URL.revokeObjectURL(preview)
    setPendingFile(file)
    setPreview(URL.createObjectURL(file))
  }

  async function submit(e) {
    e.preventDefault()
    if (!form.title.trim()) return toast('Give the event a name', 'error')
    setBusy(true)
    const saved = event ? await actions.updateEvent(event.id, form) : await actions.createEvent(form)
    if (saved && pendingFile) await actions.uploadPoster(saved.id, pendingFile)
    setBusy(false)
    if (saved) onDone()
  }

  const posterSrc = preview || form.poster_url

  return (
    <form className={`panel ${styles.eventEditor}`} onSubmit={submit} noValidate>
      <div className={styles.editorHead}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>
          <Icon name="down" className={styles.backIcon} /> Events
        </button>
        <h1>{event ? 'Edit event' : 'New event'}</h1>
      </div>

      <div className={styles.editorGrid}>
        <div className={styles.editorFields}>
          <label className="field">
            <span className="field-label">Event name</span>
            <input className="input" value={form.title} onChange={set('title')} maxLength={80} placeholder="MotorManiac Festival 2026" required />
          </label>
          <label className="field">
            <span className="field-label">Tagline</span>
            <input className="input" value={form.tagline} onChange={set('tagline')} maxLength={140} placeholder="Simulator Competition. Race it. Beat it. Win it." />
          </label>
          <div className={styles.formRow}>
            <label className="field">
              <span className="field-label">Dates</span>
              <input className="input" value={form.dates} onChange={set('dates')} maxLength={60} placeholder="5 & 6 Sept 2026" />
            </label>
            <label className="field">
              <span className="field-label">Venue</span>
              <input className="input" value={form.venue} onChange={set('venue')} maxLength={100} placeholder="Rooftop Level 7, MyTown KL" />
            </label>
          </div>
          <label className="field">
            <span className="field-label">Contact WhatsApp</span>
            <input className="input tabular" type="tel" value={form.contact_phone} onChange={set('contact_phone')} maxLength={20} placeholder="011-2629 5499" />
            <span className="field-hint">Shown on the public page so people can ask to race. Leave blank to hide.</span>
          </label>

          <PrizeEditor prizes={form.prizes} onChange={(prizes) => setForm((f) => ({ ...f, prizes }))} />
        </div>

        <div className={styles.posterField}>
          <span className="field-label">Poster</span>
          <div className={styles.posterPreview}>
            {posterSrc ? <img src={posterSrc} alt="Poster preview" /> : <span>No poster</span>}
          </div>
          {posterUpload ? (
            <>
              <input
                ref={fileInput}
                type="file"
                accept={POSTER_TYPES.join(',')}
                onChange={pickFile}
                className="visually-hidden"
                tabIndex={-1}
              />
              <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
                <Icon name="image" /> {posterSrc ? 'Replace poster' : 'Upload poster'}
              </button>
              <span className="field-hint">
                {pendingFile ? `${pendingFile.name} uploads when you save.` : `JPG, PNG or WebP, up to ${MAX_POSTER_MB} MB.`}
              </span>
            </>
          ) : (
            <span className="field-hint">Uploading needs Cloudflare R2 set up on the server. Paste a link instead:</span>
          )}
          <label className="field">
            <span className="field-label">Poster link</span>
            <input
              className="input"
              value={form.poster_url}
              onChange={(e) => {
                setPendingFile(null)
                setPreview(null)
                setForm((f) => ({ ...f, poster_url: e.target.value }))
              }}
              maxLength={500}
              placeholder="https://..."
            />
          </label>
        </div>
      </div>

      <div className={styles.formActions}>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          <Icon name="check" /> {busy ? 'Saving' : event ? 'Save event' : 'Create event'}
        </button>
      </div>
    </form>
  )
}

export default function AdminEvents() {
  const { events, entries, actions, confirm } = useAdmin()
  const [editing, setEditing] = useState(null) // null, 'new' or an event id

  if (editing) {
    const event = editing === 'new' ? null : events.find((e) => e.id === editing)
    return <EventEditor key={editing} event={event} onDone={() => setEditing(null)} />
  }

  const count = (id) => entries.filter((e) => e.event_id === id).length

  async function makeCurrent(event) {
    const ok = await confirm({
      title: `Show ${event.title}?`,
      body: 'The public scoreboard and the big screen switch to this event straight away.',
      confirmLabel: 'Show this event',
    })
    if (ok) await actions.setCurrentEvent(event.id)
  }

  async function remove(event) {
    const ok = await confirm({
      title: `Delete ${event.title}?`,
      body: 'This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (ok) await actions.deleteEvent(event.id)
  }

  return (
    <div className={styles.dataPage}>
      <div className={styles.pageHead}>
        <div>
          <h1>Events</h1>
          <p className={styles.muted}>The public scoreboard shows the current event. Older events keep their results.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          <Icon name="plus" /> New event
        </button>
      </div>

      {events.length === 0 ? (
        <EmptyState title="No events yet">Create one to start taking times.</EmptyState>
      ) : (
        <ul className={styles.eventList}>
          {events.map((event) => (
            <li key={event.id} className={`panel ${styles.eventCard} ${event.is_current ? styles.eventCurrent : ''}`}>
              <div className={styles.eventThumb}>
                {event.poster_url ? <img src={event.poster_url} alt="" loading="lazy" /> : <Icon name="image" />}
              </div>
              <div className={styles.eventInfo}>
                <div className={styles.eventTitleRow}>
                  <strong>{event.title}</strong>
                  {event.is_current && <span className="badge badge-yellow">On the public board</span>}
                </div>
                <span className={styles.muted}>{[event.dates, event.venue].filter(Boolean).join(', ') || 'No date or venue yet'}</span>
                <span className={styles.muted}>
                  {count(event.id)} {count(event.id) === 1 ? 'entry' : 'entries'}
                </span>
              </div>
              <div className={styles.eventActions}>
                {!event.is_current && (
                  <button type="button" className="btn btn-sm" onClick={() => makeCurrent(event)}>
                    <Icon name="monitor" /> Show publicly
                  </button>
                )}
                <button type="button" className="btn btn-sm" onClick={() => setEditing(event.id)}>
                  <Icon name="edit" /> Edit
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-icon btn-danger"
                  onClick={() => remove(event)}
                  aria-label={`Delete ${event.title}`}
                >
                  <Icon name="trash" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
