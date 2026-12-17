import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useAdmin } from './AdminContext'
import Icon from '../components/Icon'
import { EmptyState, StartLights } from '../components/Bits'
import { formatPhone } from '../../shared/phone'
import styles from './Admin.module.css'

const KIND = {
  welcome: 'Scoreboard link',
  rank_change: 'Position alert',
}

export default function AdminMessages() {
  const { whatsapp, toast } = useAdmin()
  const [items, setItems] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    () =>
      api('/api/admin/notifications')
        .then(
          (data) => setItems(data.notifications),
          (err) => {
            toast(err.message, 'error')
            setItems((x) => x ?? [])
          }
        )
        .finally(() => setBusy(false)),
    [toast]
  )

  useEffect(() => {
    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [load])

  return (
    <div className={styles.dataPage}>
      <div className={styles.pageHead}>
        <div>
          <h1>WhatsApp messages</h1>
          <p className={styles.muted}>
            Racers get the scoreboard link when they are added with a phone number. Anyone in P1 to P3 gets an
            alert when their position changes. Provider: <strong>{whatsapp?.provider ?? '-'}</strong>
          </p>
        </div>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            load()
          }}
        >
          <Icon name="refresh" /> Refresh
        </button>
      </div>

      {!items ? (
        <StartLights label="Loading messages" />
      ) : items.length === 0 ? (
        <EmptyState title="No messages yet">They will show here as soon as one is sent.</EmptyState>
      ) : (
        <ul className={styles.messageList}>
          {items.map((m) => (
            <li key={m.id} className={`panel ${styles.message}`}>
              <div className={styles.messageHead}>
                <span className={`badge ${m.status === 'sent' ? 'badge-green' : 'badge-red'}`}>
                  <Icon name={m.status === 'sent' ? 'check' : 'alert'} strokeWidth={2.5} />
                  {m.status === 'sent' ? 'Sent' : 'Failed'}
                </span>
                <span className="badge badge-muted">{KIND[m.kind] ?? m.kind}</span>
                <strong className={styles.messageName}>{m.player_name}</strong>
                <span className={`${styles.cellMuted} tabular`}>{formatPhone(m.phone)}</span>
                <span className={`${styles.cellMuted} ${styles.messageTime}`}>
                  {new Date(m.created_at).toLocaleString()}
                </span>
              </div>
              {m.error && <p className={styles.messageError}>{m.error}</p>}
              <pre className={styles.messageText}>{m.message}</pre>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
