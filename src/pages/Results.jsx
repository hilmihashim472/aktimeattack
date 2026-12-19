import { Link } from 'react-router-dom'
import { useEvents } from '../lib/useEvents'
import Icon from '../components/Icon'
import { EventGroups } from '../components/EventList'
import { EmptyState, StartLights } from '../components/Bits'
import styles from './Results.module.css'

export default function Results() {
  const events = useEvents()

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <Link to="/" aria-label="Live scoreboard">
          <img src="/androidkinglogo.png" alt="Android King" className={styles.logo} width="1080" height="360" />
        </Link>
        <Link to="/" className="btn btn-ghost btn-sm">
          <Icon name="stopwatch" /> Live board
        </Link>
      </header>

      <div className={styles.head}>
        <h1>
          <span>Event</span> <em>Results</em>
        </h1>
        <p>Every Time Attack, with the final standings of each category.</p>
      </div>

      {!events ? (
        <StartLights label="Loading events" />
      ) : events.length === 0 ? (
        <EmptyState title="No results yet">Results show here once the first event has racers.</EmptyState>
      ) : (
        <EventGroups events={events} />
      )}

      <footer className={styles.footer}>
        <div className="checker" />
        <p>Android King Time Attack</p>
      </footer>
    </div>
  )
}
