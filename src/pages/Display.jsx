import { useCallback, useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { useBoard, useRankDeltas } from '../lib/useBoard'
import Icon from '../components/Icon'
import Mascot from '../components/Mascot'
import Podium from '../components/Podium'
import TimingTower from '../components/TimingTower'
import { EmptyState, Medal, StartLights } from '../components/Bits'
import styles from './Display.module.css'

function useQrCode(url) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0b0b10', light: '#ffffff' } })
      .then((svg) => setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`))
      .catch(() => setSrc(''))
  }, [url])
  return src
}

function useFullscreen() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const sync = () => setOn(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggle = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.()
  }, [])
  return [on, toggle]
}

// What each place in a category wins, along the bottom of its board.
function PrizeStrip({ prizes }) {
  const list = (prizes ?? []).filter((p) => p.title || p.detail)
  if (!list.length) return null
  return (
    <div className={styles.prizes}>
      <span className={styles.prizesTitle}>
        <Icon name="gift" /> Prizes
      </span>
      <ol>
        {(prizes ?? []).map((prize, i) =>
          prize.title || prize.detail ? (
            <li key={i}>
              {i < 3 ? <Medal rank={i + 1} size={30} /> : <span className={`${styles.place} tabular`}>{i + 1}</span>}
              <div>
                {prize.title && <strong className="tabular">{prize.title}</strong>}
                {prize.detail && <span>{prize.detail}</span>}
              </div>
            </li>
          ) : null
        )}
      </ol>
    </div>
  )
}

// Big-screen view for the event TV: every category at once, plus a QR code
// so people in the crowd can open the live board on their phones.
export default function Display() {
  const { board } = useBoard()
  const event = board?.event
  const [fullscreen, toggleFullscreen] = useFullscreen()
  const siteUrl = window.location.origin
  const qr = useQrCode(siteUrl)

  const allEntries = useMemo(() => board?.categories.flatMap((c) => c.entries) ?? null, [board])
  const deltas = useRankDeltas(allEntries)

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <img src="/androidkinglogo.png" alt="Android King" className={styles.logo} />
        <div className={styles.headTitle}>
          {event?.title && <span className={styles.eventName}>{event.title}</span>}
          <h1>
            Time <em>Attack</em> Standings
          </h1>
        </div>
        <div className={styles.mascot}>
          <Mascot variant="flag" size={58} />
        </div>
        <button
          type="button"
          className={`btn btn-ghost btn-icon ${styles.fsBtn}`}
          onClick={toggleFullscreen}
          aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          title={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
        >
          <Icon name={fullscreen ? 'shrink' : 'expand'} />
        </button>
      </header>

      <div className={styles.body} style={{ '--cols': Math.max(board?.categories.length || 0, 1) }}>
        {!board ? (
          <div className={styles.loading}>
            <StartLights />
          </div>
        ) : !event ? (
          <div className={styles.loading}>
            <EmptyState title="No event running right now" />
          </div>
        ) : (
          board.categories.map((cat) => {
            const timed = cat.entries.filter((e) => e.rank).length
            return (
              <section key={cat.id} className={`panel ${styles.board}`} aria-label={cat.name}>
                <div className={styles.boardHead}>
                  <h2>{cat.name}</h2>
                  <span className={`${styles.count} tabular`}>
                    {cat.entries.length} {cat.entries.length === 1 ? 'racer' : 'racers'}
                  </span>
                </div>
                <div className={styles.podium}>
                  <Podium entries={cat.entries} size="lg" />
                </div>
                <div className={styles.tower}>
                  {timed === 0 ? (
                    <EmptyState title="Waiting for the first lap" />
                  ) : (
                    <TimingTower entries={cat.entries} deltas={deltas} offset={3} limit={10} size="lg" />
                  )}
                </div>
                <PrizeStrip prizes={event.prizes?.[cat.id]} />
              </section>
            )
          })
        )}

        <aside className={styles.side}>
          <div className={`panel ${styles.qrCard}`}>
            <span className={styles.qrTitle}>Scan for live results</span>
            {qr && <img src={qr} alt={`QR code for ${siteUrl}`} className={styles.qr} />}
            <span className={styles.qrUrl}>{siteUrl.replace(/^https?:\/\//, '')}</span>
          </div>
          {event?.posterUrl && (
            <div className={styles.poster}>
              <img src={event.posterUrl} alt={`${event.title} poster`} />
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
