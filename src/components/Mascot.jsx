import { useId } from 'react'
import styles from './Mascot.module.css'

const OUTLINE = '#173010'

// The Android King racer: a green droid in black shades, with a tilted crown,
// a checkered racing scarf and racing shoes. Variants:
//   flag   - waves the checkered flag
//   trophy - lifts the trophy
//   cool   - arms crossed, like the logo
export default function Mascot({ variant = 'flag', size = 160, className = '' }) {
  const id = useId().replace(/:/g, '')
  const skin = `skin-${id}`
  const checks = `checks-${id}`
  const gold = `gold-${id}`

  const raisedArm = variant === 'flag' || variant === 'trophy'

  return (
    <svg
      viewBox="0 0 160 190"
      width={size}
      height={(size * 190) / 160}
      className={`${styles.mascot} ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={skin} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8fdc66" />
          <stop offset="0.55" stopColor="#6cc24a" />
          <stop offset="1" stopColor="#4c9a32" />
        </linearGradient>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff1a6" />
          <stop offset="0.5" stopColor="#ffcf2e" />
          <stop offset="1" stopColor="#c98a00" />
        </linearGradient>
        <pattern id={checks} width="7" height="7" patternUnits="userSpaceOnUse">
          <rect width="7" height="7" fill="#f4f4f8" />
          <rect width="3.5" height="3.5" fill="#111" />
          <rect x="3.5" y="3.5" width="3.5" height="3.5" fill="#111" />
        </pattern>
      </defs>

      <ellipse className={styles.shadow} cx="80" cy="182" rx="38" ry="5.5" fill="#000" opacity="0.5" />

      <g className={styles.body}>
        {/* legs and racing shoes */}
        <rect x="61" y="144" width="14" height="28" rx="7" fill={`url(#${skin})`} stroke={OUTLINE} strokeWidth="2.5" />
        <rect x="85" y="144" width="14" height="28" rx="7" fill={`url(#${skin})`} stroke={OUTLINE} strokeWidth="2.5" />
        <path d="M54 172a6 6 0 0 1 6-6h17v9H56a2 2 0 0 1-2-2Z" fill="#f4f4f8" stroke={OUTLINE} strokeWidth="2" />
        <path d="M106 172a6 6 0 0 0-6-6H83v9h21a2 2 0 0 0 2-2Z" fill="#f4f4f8" stroke={OUTLINE} strokeWidth="2" />
        <path d="M58 172h18M84 172h18" stroke="#ff2e88" strokeWidth="2.5" />

        {/* resting arm (hidden when arms are crossed) */}
        {variant !== 'cool' && (
          <rect x="33" y="98" width="12" height="38" rx="6" fill={`url(#${skin})`} stroke={OUTLINE} strokeWidth="2.5" />
        )}

        {/* torso */}
        <path
          d="M47 96h66v40a14 14 0 0 1-14 14H61a14 14 0 0 1-14-14Z"
          fill={`url(#${skin})`}
          stroke={OUTLINE}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* checkered racing scarf */}
        <g className={styles.scarf}>
          <path d="M96 98l14 22-9 3-11-21Z" fill={`url(#${checks})`} stroke={OUTLINE} strokeWidth="2" strokeLinejoin="round" />
        </g>
        <rect x="45" y="91" width="70" height="10" rx="5" fill={`url(#${checks})`} stroke={OUTLINE} strokeWidth="2" />

        {variant === 'cool' && (
          <g stroke={OUTLINE} strokeWidth="2.5">
            <rect x="40" y="108" width="62" height="13" rx="6.5" fill="#5fb23f" transform="rotate(-9 71 114)" />
            <rect x="58" y="117" width="62" height="13" rx="6.5" fill="#6cc24a" transform="rotate(9 89 123)" />
          </g>
        )}

        {raisedArm && (
          <g className={variant === 'flag' ? styles.flagArm : styles.trophyArm}>
            {variant === 'flag' ? (
              <>
                <path d="M127 96V14" stroke="#d9d9e3" strokeWidth="3.5" strokeLinecap="round" />
                <g className={styles.flag}>
                  <path
                    d="M128 15c11-5 20 5 32-1v26c-12 6-21-4-32 1Z"
                    fill={`url(#${checks})`}
                    stroke="#111"
                    strokeWidth="1"
                  />
                </g>
              </>
            ) : (
              <g className={styles.trophy}>
                <path d="M116 50h22v7a11 11 0 0 1-22 0Z" fill={`url(#${gold})`} stroke="#8a5d00" strokeWidth="1.5" />
                <path d="M116 52h-5a5 5 0 0 0 5 8M138 52h5a5 5 0 0 1-5 8" stroke="#ffcf2e" strokeWidth="2.5" fill="none" />
                <rect x="124.5" y="67" width="5" height="7" fill="#c98a00" />
                <rect x="118" y="73" width="18" height="5" rx="1.5" fill={`url(#${gold})`} />
                <path className={styles.sparkle} d="M146 38l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff" />
                <path className={styles.sparkle2} d="M108 40l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4Z" fill="#ffd400" />
              </g>
            )}
            <rect
              x="115"
              y="70"
              width="12"
              height="38"
              rx="6"
              fill={`url(#${skin})`}
              stroke={OUTLINE}
              strokeWidth="2.5"
              transform="rotate(22 121 100)"
            />
          </g>
        )}
        {!raisedArm && variant !== 'cool' && (
          <rect x="115" y="98" width="12" height="38" rx="6" fill={`url(#${skin})`} stroke={OUTLINE} strokeWidth="2.5" />
        )}

        {/* head */}
        <g className={styles.head}>
          <rect x="52" y="44" width="9" height="15" rx="4.5" fill={`url(#${skin})`} stroke={OUTLINE} strokeWidth="2.5" transform="rotate(-24 56 52)" />
          <rect x="99" y="44" width="9" height="15" rx="4.5" fill={`url(#${skin})`} stroke={OUTLINE} strokeWidth="2.5" transform="rotate(24 104 52)" />
          <path d="M46 88a34 34 0 0 1 68 0Z" fill={`url(#${skin})`} stroke={OUTLINE} strokeWidth="2.5" strokeLinejoin="round" />

          {/* black shades */}
          <path
            d="M50 67h60v3h-2c0 7-4 11-11 11h-5c-6 0-9-4-10-9h-4c-1 5-4 9-10 9h-5c-7 0-11-4-11-11h-2Z"
            fill="#0b0b10"
            stroke="#0b0b10"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <g className={styles.glint}>
            <path d="M58 71l6-0.2-4 7h-5Z" fill="#fff" opacity="0.55" />
            <path d="M90 71l6-0.2-4 7h-5Z" fill="#fff" opacity="0.55" />
          </g>
          <path d="M72 84q8 4 16 0" stroke={OUTLINE} strokeWidth="2.5" strokeLinecap="round" fill="none" />

          {/* crown */}
          <g className={styles.crown}>
            <path
              d="M84 46l2-14 7 7 6-9 5 9 7-5-2 14Z"
              fill={`url(#${gold})`}
              stroke="#8a5d00"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="98" cy="42" r="2.2" fill="#ff2e88" />
          </g>
        </g>
      </g>
    </svg>
  )
}
