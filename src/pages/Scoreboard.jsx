import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useBoard, useRankDeltas } from '../lib/useBoard'
import { useEvents } from '../lib/useEvents'
import { EventGroups } from '../components/EventList'
import Icon from '../components/Icon'
import Mascot from '../components/Mascot'
import Podium from '../components/Podium'
import TimingTower from '../components/TimingTower'
import RaceStreak from '../components/RaceStreak'
import { EmptyState, Medal, StartLights } from '../components/Bits'
import styles from './Scoreboard.module.css'

// "011-2629 5499" -> "601126295499" for a wa.me link.
function waLink(phone) {
  let digits = String(phone).replace(/\D/g, '')
  if (digits.startsWith('0')) digits = `60${digits.slice(1)}`
  return `https://wa.me/${digits}`
}

function Prizes({ prizes, category }) {
  if (!prizes?.length) return null
  return (
    <section className={`panel ${styles.prizes}`} aria-labelledby="prizes-title">
      <div className={styles.sideHead}>
        <Icon name="gift" />
        <h2 id="prizes-title">Prizes</h2>
        <span className={styles.sideTag}>{category.name}</span>
      </div>
      <ol>
        {prizes.map((prize, i) => (
          <li key={i} className={styles.prize}>
            {i < 3 ? <Medal rank={i + 1} size={34} /> : <span className={`${styles.place} tabular`}>{i + 1}</span>}
            <div>
              {prize.title && <strong className="tabular">{prize.title}</strong>}
              {prize.detail && <span>{prize.detail}</span>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

// Coming-up and past events, shown when nothing is on today.
function OtherEvents() {
  const events = useEvents()
  if (!events?.length) return null
  return (
    <div className={styles.otherEvents}>
      <EventGroups events={events} skipLive />
    </div>
  )
}

const STATUS_NOTE = {
  ended: { icon: 'flag', text: 'Final results. This event has ended.' },
  upcoming: { icon: 'calendar', text: 'This event has not started yet.' },
}

// `eventId` shows one event's board (its results page); without it, the
// event that is on today.
export default function Scoreboard({ eventId }) {
  const { board, missing } = useBoard(eventId)
  const [categoryId, setCategoryId] = useState(null)
  const [query, setQuery] = useState('')
  const [posterOpen, setPosterOpen] = useState(false)
  const firstMatch = useRef(null)
  const posterRef = useRef(null)

  const event = board?.event
  const allEntries = useMemo(() => board?.categories.flatMap((c) => c.entries) ?? null, [board])
  const deltas = useRankDeltas(allEntries)

  const categories = board?.categories ?? []
  const category = categories.find((c) => c.id === categoryId) ?? categories[0] ?? null
  const entries = category?.entries ?? []
  const statusNote = eventId && event ? STATUS_NOTE[event.status] : null
  const timed = entries.filter((e) => e.rank)
  const onGrid = entries.filter((e) => !e.rank)

  const q = query.trim().toLowerCase()
  const matchesHere = q ? entries.filter((e) => e.name.toLowerCase().includes(q)) : []
  const otherCategory =
    q && matchesHere.length === 0
      ? categories.find((c) => c.id !== category?.id && c.entries.some((e) => e.name.toLowerCase().includes(q)))
      : null

  useEffect(() => {
    if (!q) return
    const t = setTimeout(() => firstMatch.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350)
    return () => clearTimeout(t)
  }, [q, category?.id])

  useEffect(() => {
    const dialog = posterRef.current
    if (!dialog) return
    if (posterOpen && !dialog.open) dialog.showModal()
    if (!posterOpen && dialog.open) dialog.close()
  }, [posterOpen])

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <Link to="/" aria-label="Live scoreboard">
          <img src="/androidkinglogo.png" alt="Android King" className={styles.logo} width="1080" height="360" />
        </Link>
        <nav className={styles.topLinks} aria-label="Pages">
          {eventId && (
            <Link to="/" className="btn btn-ghost btn-sm">
              <Icon name="stopwatch" /> Live
            </Link>
          )}
          <Link to="/results" className="btn btn-ghost btn-sm">
            <Icon name="flag" /> {eventId ? 'Results' : 'Past results'}
          </Link>
        </nav>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroText}>
          {event?.title && <p className={styles.eventName}>{event.title}</p>}
          <h1 className={styles.title}>
            <span>Time</span>
            <span className={styles.titleAccent}>Attack</span>
          </h1>
          {event?.tagline && <p className={styles.tagline}>{event.tagline}</p>}
          {(event?.dates || event?.venue || statusNote) && (
            <div className={styles.chips}>
              {statusNote && (
                <span className={`${styles.chip} ${styles.statusChip}`}>
                  <Icon name={statusNote.icon} /> {statusNote.text}
                </span>
              )}
              {event.dates && (
                <span className={styles.chip}>
                  <Icon name="calendar" /> {event.dates}
                </span>
              )}
              {event.venue && (
                <span className={styles.chip}>
                  <Icon name="pin" /> {event.venue}
                </span>
              )}
            </div>
          )}
        </div>
        <div className={styles.heroMascot}>
          <Mascot variant="flag" size={150} />
        </div>
        <div className={styles.heroStreak}>
          <RaceStreak />
        </div>
      </section>

      {missing ? (
        <div className={styles.noEvent}>
          <EmptyState title="Event not found">It may have been removed. See all results instead.</EmptyState>
          <Link to="/results" className="btn btn-primary">
            <Icon name="flag" /> All results
          </Link>
        </div>
      ) : board && !event ? (
        <>
          <div className={styles.noEvent}>
            <EmptyState title="No event running right now">Check back when the next Time Attack starts.</EmptyState>
          </div>
          <OtherEvents />
        </>
      ) : (
        <>
          {categories.length > 1 && (
            <div className={styles.tabsBar}>
              <div className="segmented" role="tablist" aria-label="Category">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={c.id === category?.id}
                    onClick={() => setCategoryId(c.id)}
                  >
                    {c.name}
                    <span className="count tabular">{c.entries.length}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={styles.layout}>
            <main className={styles.main} role={categories.length > 1 ? 'tabpanel' : undefined} aria-label={category?.name}>
              {!board || !category ? (
                <StartLights />
              ) : (
                <>
                  {(categories.length === 1 || category.note) && (
                    <div className={styles.categoryInfo}>
                      {categories.length === 1 && <h2>{category.name}</h2>}
                      {category.note && <p>{category.note}</p>}
                    </div>
                  )}

                  <section className={styles.podiumWrap} aria-label="Top three">
                    <Podium entries={entries} />
                  </section>

                  <section aria-labelledby="standings-title" className={styles.standings}>
                    <div className={styles.standingsHead}>
                      <h2 id="standings-title">Standings</h2>
                      <span className={styles.muted}>
                        {entries.length} {entries.length === 1 ? 'racer' : 'racers'}, {timed.length} timed
                      </span>
                    </div>

                    <label className={styles.search}>
                      <Icon name="search" />
                      <span className="visually-hidden">Find your name</span>
                      <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Find your name"
                        autoComplete="off"
                        enterKeyHint="search"
                      />
                      {query && (
                        <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                          <Icon name="close" />
                        </button>
                      )}
                    </label>

                    {q && matchesHere.length === 0 && (
                      <p className={styles.searchNote} role="status">
                        No one called "{query.trim()}" in {category.name}.
                        {otherCategory && (
                          <>
                            {' '}
                            <button type="button" onClick={() => setCategoryId(otherCategory.id)}>
                              Found in {otherCategory.name}
                            </button>
                          </>
                        )}
                      </p>
                    )}

                    {timed.length === 0 ? (
                      <EmptyState title="No laps timed yet">The first racer to set a time takes P1.</EmptyState>
                    ) : (
                      <TimingTower entries={entries} deltas={deltas} query={query} firstMatchRef={firstMatch} />
                    )}

                    {onGrid.length > 0 && (
                      <div className={styles.grid}>
                        <h3>
                          <Icon name="stopwatch" /> Waiting for a time
                        </h3>
                        <ul>
                          {onGrid.map((e) => (
                            <li key={e.id} className={q && e.name.toLowerCase().includes(q) ? styles.gridMatch : ''}>
                              {e.name}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>
                </>
              )}
            </main>

            {event && category && (
              <aside className={styles.side}>
                <Prizes prizes={event.prizes?.[category.id]} category={category} />

                {event.posterUrl && (
                  <button type="button" className={`panel ${styles.posterCard}`} onClick={() => setPosterOpen(true)}>
                    <img src={event.posterUrl} alt="" loading="lazy" />
                    <span className={styles.posterLabel}>
                      <Icon name="image" /> View event poster
                    </span>
                  </button>
                )}

                {event.contactPhone && event.status !== 'ended' && (
                  <a className={`panel ${styles.contact}`} href={waLink(event.contactPhone)} target="_blank" rel="noreferrer">
                    <span className={styles.contactIcon}>
                      <Icon name="chat" />
                    </span>
                    <span>
                      <strong>Want to race?</strong>
                      <span className={styles.muted}>WhatsApp Android King {event.contactPhone}</span>
                    </span>
                    <Icon name="external" className={styles.contactArrow} />
                  </a>
                )}
              </aside>
            )}
          </div>
        </>
      )}

      <footer className={styles.footer}>
        <div className="checker" />
        <p>Android King Time Attack</p>
      </footer>

      {event?.posterUrl && (
        <dialog
          ref={posterRef}
          className={styles.posterDialog}
          onClose={() => setPosterOpen(false)}
          onClick={(e) => e.target === e.currentTarget && setPosterOpen(false)}
          aria-label="Event poster"
        >
          <img src={event.posterUrl} alt={`${event.title} poster`} />
          <button type="button" className="btn btn-icon" onClick={() => setPosterOpen(false)} aria-label="Close poster">
            <Icon name="close" />
          </button>
        </dialog>
      )}
    </div>
  )
}
