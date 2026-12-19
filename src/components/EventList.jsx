import { Link } from 'react-router-dom'
import Icon from './Icon'
import styles from './EventList.module.css'

const STATUS = {
  live: { label: 'Live now', badge: 'badge-green' },
  upcoming: { label: 'Coming up', badge: 'badge-yellow' },
  ended: { label: 'Final results', badge: 'badge-muted' },
}

function EventCard({ event }) {
  const status = STATUS[event.status] ?? STATUS.ended
  return (
    <li>
      <Link to={`/event/${event.id}`} className={`panel ${styles.card}`}>
        <div className={styles.thumb}>
          {event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" /> : <Icon name="flag" />}
        </div>
        <div className={styles.info}>
          <span className={`badge ${status.badge}`}>{status.label}</span>
          <strong className={styles.title}>{event.title}</strong>
          <span className={styles.meta}>
            {event.dates && (
              <span>
                <Icon name="calendar" /> {event.dates}
              </span>
            )}
            {event.venue && (
              <span>
                <Icon name="pin" /> {event.venue}
              </span>
            )}
          </span>
          {event.winners.length > 0 && (
            <ul className={styles.winners}>
              {event.winners.map((w) => (
                <li key={w.category}>
                  <span className={styles.winnerCat}>{w.category}</span>
                  <strong>{w.name}</strong>
                  <span className="tabular">{w.time}</span>
                </li>
              ))}
            </ul>
          )}
          {event.status !== 'upcoming' && (
            <span className={styles.racers}>
              {event.racers} {event.racers === 1 ? 'racer' : 'racers'}
            </span>
          )}
        </div>
        <Icon name="down" className={styles.arrow} />
      </Link>
    </li>
  )
}

// Events grouped as live, coming up and past. `skipLive` hides the live
// group (the scoreboard already shows it).
export function EventGroups({ events, skipLive = false }) {
  const groups = [
    !skipLive && { id: 'live', title: 'Live now' },
    { id: 'upcoming', title: 'Coming up' },
    { id: 'ended', title: 'Past results' },
  ].filter(Boolean)

  return groups.map((group) => {
    const list = events.filter((e) => e.status === group.id)
    if (!list.length) return null
    return (
      <section key={group.id} className={styles.group} aria-labelledby={`group-${group.id}`}>
        <h2 id={`group-${group.id}`}>{group.title}</h2>
        <ul className={styles.list}>
          {list.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </ul>
      </section>
    )
  })
}

