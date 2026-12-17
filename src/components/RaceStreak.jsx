import styles from './RaceStreak.module.css'

function Wheel({ cx }) {
  return (
    <g className={styles.wheel} style={{ transformOrigin: `${cx}px 47px` }}>
      <circle cx={cx} cy="47" r="10" fill="#0b0b10" stroke="#2c2c3e" strokeWidth="3" />
      <circle cx={cx} cy="47" r="4.5" fill="#ffd400" />
      <path d={`M${cx - 7} 47h14M${cx} 40v14`} stroke="#ffd400" strokeWidth="1.6" opacity="0.7" />
    </g>
  )
}

// A low-slung race car that blasts across the hero now and then.
export default function RaceStreak() {
  return (
    <div className={styles.track} aria-hidden="true">
      <div className={styles.car}>
        <svg viewBox="0 0 210 62" width="210" height="62" focusable="false">
          <g className={styles.speed}>
            <path d="M0 22h46M10 32h40M0 42h30" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <path
            d="M52 44c0-7 4-11 12-13l26-12c6-3 12-4 19-4h28c7 0 12 2 17 6l12 10 20 3c6 1 10 5 10 10v4H52Z"
            fill="#ff2e88"
          />
          <path d="M104 18h30c5 0 9 2 12 5l6 7h-54Z" fill="#0b0b14" />
          <path d="M108 21h22l8 9h-30Z" fill="#22d3ee" opacity="0.4" />
          <path d="M52 41h146" stroke="#ffd400" strokeWidth="3" />
          <path d="M50 22h12l-3 10h-9Z" fill="#ffd400" />
          <rect x="44" y="18" width="20" height="4" rx="2" fill="#ff2e88" />
          <circle cx="120" cy="34" r="6.5" fill="#f4f4f8" />
          <text x="120" y="37" textAnchor="middle" fontFamily="Chakra Petch, sans-serif" fontWeight="700" fontSize="8" fill="#0b0b10">
            1
          </text>
          <Wheel cx={78} />
          <Wheel cx={172} />
        </svg>
      </div>
      <div className={styles.road} />
    </div>
  )
}
