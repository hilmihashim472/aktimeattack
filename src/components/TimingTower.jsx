import { useLayoutEffect, useRef } from 'react'
import Icon from './Icon'
import { formatGap } from '../../shared/ranking'
import styles from './TimingTower.module.css'

function Delta({ value }) {
  if (value === 'new') return <span className={`${styles.delta} ${styles.deltaNew}`}>New</span>
  if (!value) return null
  const up = value > 0
  return (
    <span className={`${styles.delta} ${up ? styles.deltaUp : styles.deltaDown}`}>
      <Icon name={up ? 'up' : 'down'} strokeWidth={3} />
      {Math.abs(value)}
      <span className="visually-hidden">{up ? 'places up' : 'places down'}</span>
    </span>
  )
}

function highlightName(name, query) {
  if (!query) return name
  const at = name.toLowerCase().indexOf(query.toLowerCase())
  if (at < 0) return name
  return (
    <>
      {name.slice(0, at)}
      <mark>{name.slice(at, at + query.length)}</mark>
      {name.slice(at + query.length)}
    </>
  )
}

// `isMatch` (optional) marks rows found by a search; `highlight` is the
// part of the name to mark. `showPhone` adds the masked phone number.
export default function TimingTower({
  entries,
  deltas = {},
  isMatch,
  highlight = '',
  showPhone = false,
  offset = 0,
  limit,
  size = 'md',
  firstMatchRef,
}) {
  const ranked = entries.filter((e) => e.rank)
  const rows = ranked.slice(offset, limit)
  const leaderMs = ranked[0]?.ms
  const q = highlight.trim()
  const searching = Boolean(isMatch)

  // FLIP: when the order changes, slide each row from where it was.
  const nodes = useRef(new Map())
  const lastTops = useRef(new Map())
  useLayoutEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const tops = new Map()
    nodes.current.forEach((el, id) => {
      const top = el.offsetTop
      tops.set(id, top)
      const before = lastTops.current.get(id)
      if (!reduce && before !== undefined && before !== top) {
        el.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], {
          duration: 750,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        })
      }
    })
    lastTops.current = tops
  })

  const firstMatchId = searching ? rows.find(isMatch)?.id : undefined

  return (
    <ol className={`${styles.tower} ${styles[size]}`}>
      {rows.map((entry) => {
        const matches = searching && isMatch(entry)
        const delta = deltas[entry.id]
        return (
          <li
            key={entry.id}
            ref={(el) => {
              if (el) nodes.current.set(entry.id, el)
              else nodes.current.delete(entry.id)
              if (entry.id === firstMatchId && firstMatchRef) firstMatchRef.current = el
            }}
            className={[
              styles.row,
              entry.rank <= 3 ? styles[`top${entry.rank}`] : '',
              searching ? (matches ? styles.match : styles.dim) : '',
              delta ? styles.changed : '',
            ].join(' ')}
          >
            <span className={`${styles.pos} tabular`}>{entry.rank}</span>
            <span className={styles.who}>
              <span className={styles.name}>{highlightName(entry.name, q)}</span>
              {showPhone && entry.phoneHint && <span className={`${styles.phone} tabular`}>{entry.phoneHint}</span>}
            </span>
            <Delta value={delta} />
            <span className={styles.timing}>
              <span className={`${styles.time} tabular`}>{entry.time}</span>
              <span className={`${styles.gap} tabular`}>{formatGap(entry.ms - leaderMs)}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
