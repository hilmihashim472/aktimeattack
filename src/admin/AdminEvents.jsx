import { useRef, useState } from 'react'
import { useAdmin } from './AdminContext'
import Icon from '../components/Icon'
import { EmptyState, Medal } from '../components/Bits'
import { MAX_CATEGORIES, eventCategories, newCategoryId } from '../../shared/events'
import styles from './Admin.module.css'

const MAX_POSTER_MB = 10
const POSTER_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const blankPrizes = () => [1, 2, 3].map(() => ({ title: '', detail: '' }))

// A new event starts with the categories of the latest one (staff usually
// run the same ones again), or a single Open category.
function toForm(event, latest) {
  const source = event ?? latest
  const categories = source ? eventCategories(source).map((c) => ({ id: c.id, name: c.name, note: c.note ?? '' })) : [{ id: 'open', name: 'Open', note: '' }]
  const prizes = Object.fromEntries(
    categories.map((c) => [c.id, event?.prizes?.[c.id]?.length ? event.prizes[c.id].map((p) => ({ ...p })) : blankPrizes()])
  )
  return {
    title: event?.title ?? '',
    tagline: event?.tagline ?? '',
    starts_on: event?.starts_on ?? '',
    ends_on: event?.ends_on ?? '',
    venue: event?.venue ?? '',
    contact_phone: event?.contact_phone ?? '',
    poster_url: event?.poster_url ?? '',
    categories,
    prizes,
  }
}

function validate(form) {
  if (!form.title.trim()) return 'Give the event a name'
  if (!form.starts_on) return 'Choose the date the event starts'
  if (!form.ends_on) return 'Choose the date the event ends'
  if (form.ends_on < form.starts_on) return 'The event cannot end before it starts'
  if (form.categories.some((c) => !c.name.trim())) return 'Give every category a name'
  const names = form.categories.map((c) => c.name.trim().toLowerCase())
  if (new Set(names).size !== names.length) return 'Two categories have the same name'
  return null
}

function CategoryEditor({ categories, counts, onChange }) {
  const setCat = (i, key, value) => onChange(categories.map((c, j) => (j === i ? { ...c, [key]: value } : c)))

  return (
    <fieldset className={styles.categoryEditor}>
      <legend className="field-label">Categories</legend>
      <p className="field-hint">
        Racers are timed and ranked within their category. One category is fine; the public page then shows a
        single leaderboard.
      </p>
      <ol className={styles.categoryRows}>
        {categories.map((cat, i) => {
          const racers = counts[cat.id] ?? 0
          return (
            <li key={cat.id} className={styles.categoryRow}>
              <input
                className="input"
                value={cat.name}
                onChange={(e) => setCat(i, 'name', e.target.value)}
                placeholder={i === 0 ? 'Open' : 'Ladies & Kids'}
                maxLength={30}
                aria-label={`Category ${i + 1} name`}
              />
              <input
                className="input"
                value={cat.note}
                onChange={(e) => setCat(i, 'note', e.target.value)}
                placeholder="Who it is for, e.g. Ladies and kids under 12"
                maxLength={120}
                aria-label={`Category ${i + 1}: who it is for`}
              />
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => onChange(categories.filter((_, j) => j !== i))}
                disabled={categories.length === 1 || racers > 0}
                title={racers > 0 ? `${racers} ${racers === 1 ? 'racer is' : 'racers are'} in this category` : undefined}
                aria-label={`Remove category ${cat.name || i + 1}`}
              >
                <Icon name="close" />
              </button>
              {racers > 0 && (
                <span className={styles.categoryCount}>
                  {racers} {racers === 1 ? 'racer' : 'racers'}, can't be removed
                </span>
              )}
            </li>
          )
        })}
      </ol>
      {categories.length < MAX_CATEGORIES && (
        <div className={styles.prizeActions}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onChange([...categories, { id: newCategoryId(), name: '', note: '' }])}
          >
            <Icon name="plus" /> Add category
          </button>
        </div>
      )}
    </fieldset>
  )
}

function PrizeEditor({ categories, prizes, onChange }) {
  const [picked, setPicked] = useState(null)
  const cat = categories.find((c) => c.id === picked)?.id ?? categories[0].id
  const rows = prizes[cat] ?? []
  const label = (c, i) => c.name.trim() || `Category ${i + 1}`

  const setRows = (next) => onChange({ ...prizes, [cat]: next })
  const setRow = (i, key, value) => setRows(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)))

  return (
    <fieldset className={styles.prizeEditor}>
      <legend className="field-label">Prizes</legend>
      {categories.length > 1 && (
        <div className="segmented" role="tablist" aria-label="Prize category">
          {categories.map((c, i) => (
            <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setPicked(c.id)}>
              {label(c, i)}
            </button>
          ))}
        </div>
      )}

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
              onClick={() => setRows(rows.filter((_, j) => j !== i))}
              aria-label={`Remove place ${i + 1}`}
            >
              <Icon name="close" />
            </button>
          </li>
        ))}
      </ol>

      <div className={styles.prizeActions}>
        {rows.length < 10 && (
          <button type="button" className="btn btn-sm" onClick={() => setRows([...rows, { title: '', detail: '' }])}>
            <Icon name="plus" /> Add place
          </button>
        )}
        {categories.length > 1 && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() =>
              onChange(Object.fromEntries(categories.map((c) => [c.id, rows.map((r) => ({ ...r }))])))
            }
          >
            Copy to all categories
          </button>
        )}
      </div>
    </fieldset>
  )
}

function EventEditor({ event, onDone }) {
  const { actions, posterUpload, toast, events, entries } = useAdmin()
  const [form, setForm] = useState(() => toForm(event, events[0]))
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
    const problem = validate(form)
    if (problem) return toast(problem, 'error')
    setBusy(true)
    const saved = event ? await actions.updateEvent(event.id, form) : await actions.createEvent(form)
    if (saved && pendingFile) await actions.uploadPoster(saved.id, pendingFile)
    setBusy(false)
    if (saved) onDone()
  }

  const posterSrc = preview || form.poster_url
  const counts = {}
  if (event) for (const e of entries) if (e.event_id === event.id) counts[e.category] = (counts[e.category] ?? 0) + 1

  function setCategories(categories) {
    setForm((f) => ({
      ...f,
      categories,
      prizes: Object.fromEntries(categories.map((c) => [c.id, f.prizes[c.id] ?? blankPrizes()])),
    }))
  }

  function setStart(e) {
    const starts_on = e.target.value
    // A one-day event is the common case: keep the end date in step.
    setForm((f) => ({ ...f, starts_on, ends_on: !f.ends_on || f.ends_on < starts_on ? starts_on : f.ends_on }))
  }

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
              <span className="field-label">First day</span>
              <input className="input" type="date" value={form.starts_on} onChange={setStart} required />
            </label>
            <label className="field">
              <span className="field-label">Last day</span>
              <input className="input" type="date" value={form.ends_on} min={form.starts_on || undefined} onChange={set('ends_on')} required />
            </label>
          </div>
          <p className={`field-hint ${styles.dateHint}`}>
            The public scoreboard shows this event from the first day until the end of the last day. After that it
            moves to Past results.
            {event?.dates && !event.starts_on && ` It was saved before dates existed, as "${event.dates}". Set them to keep it in order.`}
          </p>
          <label className="field">
            <span className="field-label">Venue</span>
            <input className="input" value={form.venue} onChange={set('venue')} maxLength={100} placeholder="Rooftop Level 7, MyTown KL" />
          </label>
          <label className="field">
            <span className="field-label">Contact WhatsApp</span>
            <input className="input tabular" type="tel" value={form.contact_phone} onChange={set('contact_phone')} maxLength={20} placeholder="011-2629 5499" />
            <span className="field-hint">Shown on the public page so people can ask to race. Leave blank to hide.</span>
          </label>

          <CategoryEditor categories={form.categories} counts={counts} onChange={setCategories} />

          <PrizeEditor
            categories={form.categories}
            prizes={form.prizes}
            onChange={(prizes) => setForm((f) => ({ ...f, prizes }))}
          />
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

const STATUS_BADGE = {
  live: { label: 'On today', badge: 'badge-green' },
  upcoming: { label: 'Coming up', badge: 'badge-yellow' },
  ended: { label: 'Ended', badge: 'badge-muted' },
}

function sortKey(event) {
  return event.starts_on ?? String(event.created_at).slice(0, 10)
}

export default function AdminEvents() {
  const { events, entries, actions, confirm } = useAdmin()
  const [editing, setEditing] = useState(null) // null, 'new' or an event id

  if (editing) {
    const event = editing === 'new' ? null : events.find((e) => e.id === editing)
    return <EventEditor key={editing} event={event} onDone={() => setEditing(null)} />
  }

  const count = (id) => entries.filter((e) => e.event_id === id).length
  // Latest dates first.
  const sorted = [...events].sort((a, b) => sortKey(b).localeCompare(sortKey(a)))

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
          <p className={styles.muted}>
            The public scoreboard shows the event that is on today. When it ends, it moves to Past results.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          <Icon name="plus" /> New event
        </button>
      </div>

      {events.length === 0 ? (
        <EmptyState title="No events yet">Create one to start taking times.</EmptyState>
      ) : (
        <ul className={styles.eventList}>
          {sorted.map((event) => {
            const status = STATUS_BADGE[event.status] ?? STATUS_BADGE.ended
            const n = count(event.id)
            return (
              <li key={event.id} className={`panel ${styles.eventCard} ${event.is_public ? styles.eventCurrent : ''}`}>
                <div className={styles.eventThumb}>
                  {event.poster_url ? <img src={event.poster_url} alt="" loading="lazy" /> : <Icon name="image" />}
                </div>
                <div className={styles.eventInfo}>
                  <div className={styles.eventTitleRow}>
                    <strong>{event.title}</strong>
                    {event.is_public ? (
                      <span className="badge badge-yellow">On the public board</span>
                    ) : (
                      <span className={`badge ${status.badge}`}>{status.label}</span>
                    )}
                    {!event.starts_on && <span className="badge badge-red">No dates set</span>}
                  </div>
                  <span className={styles.muted}>
                    {[event.display_dates, event.venue].filter(Boolean).join(', ') || 'No date or venue yet'}
                  </span>
                  <span className={styles.muted}>
                    {eventCategories(event)
                      .map((c) => c.name)
                      .join(' · ')}
                    {' · '}
                    {n} {n === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
                <div className={styles.eventActions}>
                  <button type="button" className="btn btn-sm" onClick={() => setEditing(event.id)}>
                    <Icon name="edit" /> Edit
                  </button>
                  <a className="btn btn-sm btn-ghost" href={`/event/${event.id}`} target="_blank" rel="noreferrer">
                    <Icon name="external" /> Public page
                  </a>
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
            )
          })}
        </ul>
      )}
    </div>
  )
}
