import { Crown, Medal } from './Bits'
import Mascot from './Mascot'
import { formatGap } from '../../shared/ranking'
import styles from './Podium.module.css'

const ORDER = [2, 1, 3]

export default function Podium({ entries, size = 'md' }) {
  const ranked = entries.filter((e) => e.rank)
  const leaderMs = ranked[0]?.ms

  return (
    <div className={`${styles.podium} ${styles[size]}`}>
      {ORDER.map((rank) => {
        const entry = ranked[rank - 1]
        return (
          <div key={rank} className={`${styles.col} ${styles[`p${rank}`]}`}>
            {/* Keyed by entry so a new holder replays the arrival animation. */}
            <div key={entry?.id ?? 'empty'} className={`${styles.card} ${entry ? '' : styles.cardEmpty}`}>
              {rank === 1 && entry && (
                <div className={styles.topper}>
                  {size === 'lg' ? <Mascot variant="trophy" size={78} /> : <Crown size={36} className={styles.crown} />}
                </div>
              )}
              <Medal rank={rank} size={size === 'lg' ? 40 : 34} />
              <div className={styles.name} title={entry?.name}>
                {entry ? entry.name : 'Open slot'}
              </div>
              <div className={`${styles.time} tabular`}>{entry ? entry.time : '-:--.---'}</div>
              {entry && <div className={`${styles.gap} tabular`}>{formatGap(entry.ms - leaderMs)}</div>}
            </div>
            <div className={styles.block}>
              <span className={styles.blockLabel}>P{rank}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
