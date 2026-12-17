import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAdmin } from './AdminContext'
import EntryForm, { EditDialog } from './EntryForm'
import { blankFields } from './fields'
import { useEntryActions } from './useEntryActions'
import RowActions from './RowActions'
import LinkStatus from './LinkStatus'
import Icon from '../components/Icon'
import { EmptyState } from '../components/Bits'
import { CATEGORIES, forEvent, rankCategory } from '../../shared/ranking'
import styles from './Admin.module.css'

export default function AdminEntries() {
  const { entries, events, currentEvent, actions } = useAdmin()
  const { save, remove, sendLink } = useEntryActions()
  const [view, setView] = useState(CATEGORIES[0].id)
  const [editing, setEditing] = useState(null)
  const [pickedEvent, setPickedEvent] = useState(null)

  // Follow the current event unless staff picked another one.
  const eventId = events.some((e) => e.id === pickedEvent) ? pickedEvent : currentEvent?.id ?? events[0]?.id
  const event = events.find((e) => e.id === eventId)
  const initial = useMemo(() => blankFields(eventId), [eventId])

  const eventEntries = useMemo(() => (eventId ? forEvent(entries, eventId) : []), [entries, eventId])
  const ranked = useMemo(() => rankCategory(eventEntries, view), [eventEntries, view])
  const counts = useMemo(
    () => Object.fromEntries(CATEGORIES.map((c) => [c.id, eventEntries.filter((e) => e.category === c.id).length])),
    [eventEntries]
  )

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
            <p className={styles.muted}>
              {event?.is_current ? 'Shows on the public board straight away.' : 'This event is not on the public board.'}
            </p>
          </div>
        </div>
        <EntryForm
          key={eventId}
          idPrefix="add"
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
                  {ev.is_current ? ' (current)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className={styles.listHead}>
          <h2 id="list-title">Standings</h2>
          <div className="segmented" role="tablist" aria-label="Category">
            {CATEGORIES.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={view === c.id} onClick={() => setView(c.id)}>
                {c.short} <span className="count tabular">{counts[c.id]}</span>
              </button>
            ))}
          </div>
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
