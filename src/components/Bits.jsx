import styles from './Bits.module.css'

// Five red lights fill in one by one, then all go out: lights out and away.
export function StartLights({ label = 'Loading live results' }) {
  return (
    <div className={styles.lightsWrap} role="status">
      <div className={styles.lights} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={styles.light} style={{ '--i': i }} />
        ))}
      </div>
      <span className={styles.lightsLabel}>{label}</span>
    </div>
  )
}

const MEDAL = {
  1: ['#fff3b0', '#ffd23f', '#b88400'],
  2: ['#ffffff', '#d3dae6', '#7d8796'],
  3: ['#ffd7b8', '#e8935a', '#8f4a1c'],
}

export function Medal({ rank, size = 40 }) {
  const [hi, mid, lo] = MEDAL[rank] ?? MEDAL[3]
  const id = `medal-${rank}`
  return (
    <svg viewBox="0 0 40 44" width={size} height={(size * 44) / 40} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={hi} />
          <stop offset="0.5" stopColor={mid} />
          <stop offset="1" stopColor={lo} />
        </linearGradient>
      </defs>
      <path d="M20 2 37 11.5v21L20 42 3 32.5v-21Z" fill={`url(#${id})`} />
      <path d="M20 7 32.5 14v16L20 37 7.5 30V14Z" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="1.5" />
      <text
        x="20"
        y="28.5"
        textAnchor="middle"
        fontFamily="Chakra Petch, sans-serif"
        fontWeight="700"
        fontSize="17"
        fill="#16110a"
      >
        {rank}
      </text>
    </svg>
  )
}

export function Crown({ size = 34, className = '' }) {
  return (
    <svg viewBox="0 0 48 34" width={size} height={(size * 34) / 48} className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="crown-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.6" stopColor="#ffd23f" />
          <stop offset="1" stopColor="#c98a00" />
        </linearGradient>
      </defs>
      <path d="M4 10 14 19 24 3l10 16 10-9-4 20H8Z" fill="url(#crown-grad)" stroke="#8a5d00" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="4" cy="10" r="3" fill="#ffd23f" />
      <circle cx="24" cy="3" r="3" fill="#ffd23f" />
      <circle cx="44" cy="10" r="3" fill="#ffd23f" />
      <circle cx="24" cy="22" r="2.6" fill="#ff2e88" />
    </svg>
  )
}

export function EmptyState({ title, children }) {
  return (
    <div className={styles.empty}>
      <svg viewBox="0 0 64 40" width="64" aria-hidden="true" focusable="false">
        <path d="M2 30h60" stroke="rgba(255,255,255,0.15)" strokeWidth="2" strokeDasharray="6 6" />
        <path
          d="M12 28c0-5 4-7 9-8l7-6c2-2 4-2 7-2h6c3 0 5 1 7 3l5 5c3 0 5 2 5 5v3Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="21" cy="29" r="4.5" fill="#07070d" stroke="currentColor" strokeWidth="2" />
        <circle cx="45" cy="29" r="4.5" fill="#07070d" stroke="currentColor" strokeWidth="2" />
      </svg>
      <strong>{title}</strong>
      {children && <span>{children}</span>}
    </div>
  )
}
