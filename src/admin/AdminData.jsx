import { useMemo, useState } from 'react'
import { useAdmin } from './AdminContext'
import { useEntryActions } from './useEntryActions'
import { EditDialog } from './EntryForm'
import RowActions from './RowActions'
import LinkStatus from './LinkStatus'
import Icon from '../components/Icon'
import { EmptyState } from '../components/Bits'
import { forEvent, rankCategory } from '../../shared/ranking'
import { eventCategories } from '../../shared/events'
import { STATUS_SUFFIX } from './fields'
import { formatPhone } from '../../shared/phone'
import styles from './Admin.module.css'

function localDate(iso) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function csvField(value) {
  const str = String(value ?? '')
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
}

function downloadCsv(rows, eventTitle, categoryOf) {
  const lines = [['Event', 'Category', 'Position', 'Name', 'Time', 'Phone', 'Link sent', 'Registered'].join(',')]
  for (const r of rows) {
    lines.push(
      [
        eventTitle(r.event_id),
        categoryOf(r),
        r.rank ?? '',
        r.name,
        r.time,
        formatPhone(r.phone),
        r.link_sent_at ? new Date(r.link_sent_at).toLocaleString() : '',
        r.created_at ? new Date(r.created_at).toLocaleString() : '',
      ]
        .map(csvField)
        .join(',')
    )
  }
  // The byte order mark makes Excel read the file as UTF-8.
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: `time-attack-data-${new Date().toISOString().slice(0, 10)}.csv`,
  })
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export default function AdminData() {
  const { entries, events, currentEvent } = useAdmin()
  const { save, remove, sendLink } = useEntryActions()
  const [editing, setEditing] = useState(null)
  const [eventFilter, setEventFilter] = useState(() => currentEvent?.id ?? 'all')
  const [category, setCategory] = useState('all')
  const [date, setDate] = useState('')
  const [sort, setSort] = useState('ranking')
  const [search, setSearch] = useState('')

  const eventTitle = useMemo(() => {
    const titles = Object.fromEntries(events.map((e) => [e.id, e.title]))
    return (id) => titles[id] ?? 'No event'
  }, [events])
  // Newest event first when sorting by event.
  const eventOrder = useMemo(() => Object.fromEntries(events.map((e, i) => [e.id, i])), [events])

  // Each event has its own categories, so filter by category name: "Open"
  // matches the Open category of every event.
  const categoryOf = useMemo(() => {
    const names = {}
    for (const ev of events) for (const c of eventCategories(ev)) names[`${ev.id}/${c.id}`] = c.name
    return (entry) => names[`${entry.event_id}/${entry.category}`] ?? entry.category
  }, [events])
  const categoryNames = useMemo(() => {
    const shown = eventFilter === 'all' ? events : events.filter((e) => e.id === eventFilter)
    return [...new Set(shown.flatMap((ev) => eventCategories(ev).map((c) => c.name)))]
  }, [events, eventFilter])

  const rows = useMemo(() => {
    // Positions only make sense within one event and category.
    const ranked = events.flatMap((ev) => {
      const inEvent = forEvent(entries, ev.id)
      return eventCategories(ev).flatMap((c) => rankCategory(inEvent, c.id))
    })
    const q = search.trim().toLowerCase()
    // "012 345" should find "+6012345...", so ignore a leading 0.
    const digits = q.replace(/\D/g, '').replace(/^0+/, '')
    return ranked
      .filter((e) => eventFilter === 'all' || e.event_id === eventFilter)
      .filter((e) => category === 'all' || categoryOf(e) === category)
      .filter((e) => !date || localDate(e.created_at) === date)
      .filter(
        (e) => !q || e.name.toLowerCase().includes(q) || (digits && (e.phone ?? '').replace(/\D/g, '').includes(digits))
      )
      .sort((a, b) => {
        if (sort === 'created') return new Date(b.created_at) - new Date(a.created_at)
        const byTime = (a.ms - b.ms || 0) || a.category.localeCompare(b.category)
        if (sort === 'event') {
          return (eventOrder[a.event_id] ?? 1e9) - (eventOrder[b.event_id] ?? 1e9) || a.category.localeCompare(b.category) || (a.ms - b.ms || 0)
        }
        return byTime
      })
  }, [entries, events, eventFilter, category, date, sort, search, eventOrder, categoryOf])

  const filtered = eventFilter !== (currentEvent?.id ?? 'all') || category !== 'all' || date || search

  return (
    <div className={styles.dataPage}>
      <div className={styles.pageHead}>
        <div>
          <h1>All participant data</h1>
          <p className={styles.muted}>
            {rows.length} of {entries.length} entries. Phone numbers are only visible here.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => downloadCsv(rows, eventTitle, categoryOf)} disabled={!rows.length}>
          <Icon name="download" /> Export to Excel
        </button>
      </div>

      <div className={`panel ${styles.filters}`}>
        <label className={`field ${styles.filterSearch}`}>
          <span className="field-label">Search</span>
          <input
            className="input"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name or phone"
          />
        </label>
        <label className="field">
          <span className="field-label">Event</span>
          <select className="input" value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}>
            <option value="all">All events</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
                {STATUS_SUFFIX[ev.status] ?? ''}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Category</span>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {categoryNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Registered on</span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Sort</span>
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="ranking">Fastest time</option>
            <option value="created">Newest first</option>
            <option value="event">Event</option>
          </select>
        </label>
        {filtered && (
          <button
            type="button"
            className={`btn btn-ghost ${styles.clearBtn}`}
            onClick={() => {
              setEventFilter(currentEvent?.id ?? 'all')
              setCategory('all')
              setDate('')
              setSearch('')
            }}
          >
            <Icon name="close" /> Clear
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState title={entries.length ? 'Nothing matches these filters' : 'No entries yet'} />
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Pos</th>
                <th>Name</th>
                <th>Event</th>
                <th>Category</th>
                <th>Time</th>
                <th>Phone</th>
                <th>WhatsApp</th>
                <th>Registered</th>
                <th>
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td data-label="Pos" className="tabular">
                    {e.rank ? `P${e.rank}` : '-'}
                  </td>
                  <td data-label="Name" className={styles.cellName}>
                    {e.name}
                  </td>
                  <td data-label="Event" className={styles.cellEvent}>
                    {eventTitle(e.event_id)}
                  </td>
                  <td data-label="Category">{categoryOf(e)}</td>
                  <td data-label="Time" className="tabular">
                    {e.rank ? e.time : 'No time'}
                  </td>
                  <td data-label="Phone" className="tabular">
                    {formatPhone(e.phone) || '-'}
                  </td>
                  <td data-label="WhatsApp">
                    <LinkStatus entry={e} />
                  </td>
                  <td data-label="Registered" className={styles.cellMuted}>
                    {e.created_at ? new Date(e.created_at).toLocaleString() : '-'}
                  </td>
                  <td className={styles.cellActions}>
                    <RowActions entry={e} onEdit={setEditing} onRemove={remove} onSendLink={sendLink} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <EditDialog entry={editing} events={events} onClose={() => setEditing(null)} onSave={save} />
    </div>
  )
}
