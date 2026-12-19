import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAdmin } from './AdminContext'
import EntryForm, { EditDialog } from './EntryForm'
import { STATUS_SUFFIX, blankFields } from './fields'
import { useEntryActions } from './useEntryActions'
import RowActions from './RowActions'
import LinkStatus from './LinkStatus'
import Icon from '../components/Icon'
import { EmptyState } from '../components/Bits'
import { forEvent, rankCategory } from '../../shared/ranking'
import { eventCategories, formatDate } from '../../shared/events'
import styles from './Admin.module.css'

function boardNote(event) {
  if (!event) return ''
  if (event.is_public) return 'Shows on the public board straight away.'
  if (event.status === 'upcoming') return `Goes on the public board on ${formatDate(event.starts_on)}.`
  if (event.status === 'live') return 'Another event that is on today has the public board. This one is in Results.'
  return 'This event has ended. Changes show in its past results.'
}

export default function AdminEntries() {
  const { entries, events, currentEvent, actions } = useAdmin()
  const { save, remove, sendLink } = useEntryActions()
  const [view, setView] = useState(null)
  const [editing, setEditing] = useState(null)
  const [pickedEvent, setPickedEvent] = useState(null)

  // Follow the current event unless staff picked another one.
  const eventId = events.some((e) => e.id === pickedEvent) ? pickedEvent : currentEvent?.id ?? events[0]?.id
  const event = events.find((e) => e.id === eventId)
  const categories = eventCategories(event)
  const viewId = categories.some((c) => c.id === view) ? view : categories[0].id
  const initial = useMemo(() => blankFields(eventId), [eventId])

  const eventEntries = useMemo(() => (eventId ? forEvent(entries, eventId) : []), [entries, eventId])
  const ranked = rankCategory(eventEntries, viewId)
  const counts = Object.fromEntries(categories.map((c) => [c.id, eventEntries.filter((e) => e.category === c.id).length]))

  if (!events.length) {
    return (
      <div className={`panel ${styles.noEvent}`}>
        <EmptyState title="Create an event first">Racers and times belong to an event.</EmptyState>
        <Link to="/admin/events" className="btn btn-primary">
          <Icon name="plus" /> New event
        </Link>
      </div>
    )
  }

  return (
    <div className={styles.entriesLayout}>
      <section className={`panel ${styles.addCard}`} aria-labelledby="add-title">
        <div className={styles.cardHead}>
          <span className={styles.cardIcon}>
            <Icon name="stopwatch" />
          </span>
          <div>
            <h1 id="add-title">Add a racer</h1>
            <p className={styles.muted}>{boardNote(event)}</p>
          </div>
        </div>
        <EntryForm
          key={eventId}
          idPrefix="add"
          events={events}
          initial={initial}
          submitLabel="Add to board"
          submitIcon="plus"
          keepCategory
          onSubmit={(fields) => actions.add({ ...fields, event_id: eventId })}
        />
      </section>

      <section className={styles.listCard} aria-labelledby="list-title">
        {events.length > 1 && (
          <label className={`field ${styles.eventPicker}`}>
            <span className="field-label">Event</span>
            <select className="input" value={eventId} onChange={(e) => setPickedEvent(e.target.value)}>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                  {STATUS_SUFFIX[ev.status] ?? ''}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className={styles.listHead}>
          <h2 id="list-title">Standings</h2>
          {categories.length > 1 ? (
            <div className="segmented" role="tablist" aria-label="Category">
              {categories.map((c) => (
                <button key={c.id} type="button" role="tab" aria-selected={viewId === c.id} onClick={() => setView(c.id)}>
                  {c.name} <span className="count tabular">{counts[c.id]}</span>
                </button>
              ))}
            </div>
          ) : (
            <span className="badge badge-muted">
              {categories[0].name} · {counts[categories[0].id]}
            </span>
          )}
        </div>

        {ranked.length === 0 ? (
          <EmptyState title="No racers yet">Add the first one with the form.</EmptyState>
        ) : (
          <ol className={styles.entryList}>
            {ranked.map((entry) => (
              <li key={entry.id} className={`${styles.entryRow} ${entry.rank && entry.rank <= 3 ? styles[`top${entry.rank}`] : ''}`}>
                <span className={`${styles.entryPos} tabular`}>{entry.rank ?? '-'}</span>
                <div className={styles.entryMain}>
                  <span className={styles.entryName}>{entry.name}</span>
                  <span className={styles.entryMeta}>
                    <span className="tabular">{entry.rank ? entry.time : 'No time yet'}</span>
                    <LinkStatus entry={entry} />
                  </span>
                </div>
                <RowActions entry={entry} onEdit={setEditing} onRemove={remove} onSendLink={sendLink} />
              </li>
            ))}
          </ol>
        )}
      </section>

      <EditDialog entry={editing} events={events} onClose={() => setEditing(null)} onSave={save} />
    </div>
  )
}
