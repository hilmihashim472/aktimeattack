import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useAdmin } from './AdminContext'
import Icon from '../components/Icon'
import { EmptyState, StartLights } from '../components/Bits'
import { formatPhone } from '../../shared/phone'
import { eventCategories } from '../../shared/events'
import { MAX_MESSAGE_LENGTH, MESSAGE_KINDS, PLACEHOLDER_HELP, renderMessage } from '../../shared/messages'
import styles from './Admin.module.css'

const KIND = Object.fromEntries(MESSAGE_KINDS.map((k) => [k.id, k.label]))

function MessageEditor({ kind, value, fallback, sample, onChange }) {
  const area = useRef(null)

  // Put {word} where the cursor is.
  function insert(key) {
    const el = area.current
    const token = `{${key}}`
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    onChange(value.slice(0, start) + token + value.slice(end))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + token.length, start + token.length)
    })
  }

  const id = `msg-${kind.id}`
  const tooLong = value.length > MAX_MESSAGE_LENGTH

  return (
    <div className={styles.wording}>
      <div className={styles.wordingHead}>
        <div>
          <label className="field-label" htmlFor={id}>
            {kind.label}
          </label>
          <span className="field-hint">{kind.when}</span>
        </div>
        {value !== fallback && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(fallback)}>
            <Icon name="refresh" /> Default wording
          </button>
        )}
      </div>
      <div className={styles.wordingGrid}>
        <div className={styles.wordingEdit}>
          <textarea
            ref={area}
            id={id}
            className={`input ${styles.textarea}`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            rows={9}
            aria-invalid={tooLong || !value.trim()}
            aria-describedby={`${id}-hint`}
          />
          <span id={`${id}-hint`} className={`field-hint ${tooLong || !value.trim() ? styles.fieldError : ''}`}>
            {!value.trim()
              ? 'The message cannot be empty.'
              : `${value.length} / ${MAX_MESSAGE_LENGTH}. *Bold* and _italic_ work in WhatsApp.${
                  value.includes('{link}') ? '' : ' Tip: keep {link} so racers can open the scoreboard.'
                }`}
          </span>
          <div className={styles.placeholders} role="group" aria-label="Insert a detail">
            {kind.placeholders.map((key) => (
              <button key={key} type="button" className={styles.placeholder} onClick={() => insert(key)} title={PLACEHOLDER_HELP[key]}>
                {`{${key}}`}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.wordingPreview}>
          <span className="field-label">Preview</span>
          <pre className={styles.messageText}>{renderMessage(value, sample)}</pre>
        </div>
      </div>
    </div>
  )
}

// The wording of the WhatsApp messages, editable by staff.
function MessageWording() {
  const { whatsapp, currentEvent, toast } = useAdmin()
  const [saved, setSaved] = useState(null)
  const [draft, setDraft] = useState(null)
  const [defaults, setDefaults] = useState(null)
  const [brand, setBrand] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api('/api/admin/settings/messages').then(
      (data) => {
        setSaved(data.messages)
        setDraft(data.messages)
        setDefaults(data.defaults)
        setBrand(data.brand)
      },
      (err) => toast(err.message, 'error')
    )
  }, [toast])

  if (!draft) return null

  const changed = MESSAGE_KINDS.some((k) => draft[k.id] !== saved[k.id])
  const invalid = MESSAGE_KINDS.some((k) => !draft[k.id].trim() || draft[k.id].length > MAX_MESSAGE_LENGTH)
  const sample = {
    name: 'Aiman',
    event: currentEvent?.title || 'MotorManiac Festival 2026',
    category: eventCategories(currentEvent)[0].name,
    result: 'P2 with 1:02.345',
    link: `${window.location.origin}/event/${currentEvent?.id ?? 'example'}`,
    brand,
    old_position: 'P1',
    new_position: 'P2',
    headline: 'Someone just changed the podium.',
  }

  async function save() {
    setBusy(true)
    try {
      const data = await api('/api/admin/settings/messages', { method: 'PUT', body: draft })
      setSaved(data.messages)
      setDraft(data.messages)
      toast('Message wording saved')
    } catch (err) {
      toast(err.message, 'error')
    }
    setBusy(false)
  }

  return (
    <details className={`panel ${styles.wordingPanel}`}>
      <summary>
        <Icon name="edit" />
        <span>
          <strong>Message wording</strong>
          <span className={styles.muted}>Change what racers receive, e.g. add a line about prize collection.</span>
        </span>
        {changed && <span className="badge badge-yellow">Not saved</span>}
      </summary>

      {whatsapp?.provider === 'meta' && (
        <p className={styles.wordingNote}>
          <Icon name="alert" /> You are sending with the Meta WhatsApp API. Meta only sends the wording of the
          templates approved in WhatsApp Manager, so changes here only change the copy kept in the message log.
          Edit the templates in WhatsApp Manager to change what racers get.
        </p>
      )}

      {MESSAGE_KINDS.map((kind) => (
        <MessageEditor
          key={kind.id}
          kind={kind}
          value={draft[kind.id]}
          fallback={defaults[kind.id]}
          sample={sample}
          onChange={(text) => setDraft((d) => ({ ...d, [kind.id]: text }))}
        />
      ))}

      <div className={styles.formActions}>
        {changed && (
          <button type="button" className="btn btn-ghost" onClick={() => setDraft(saved)}>
            Undo changes
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={save} disabled={busy || !changed || invalid}>
          <Icon name="check" /> {busy ? 'Saving' : 'Save wording'}
        </button>
      </div>
    </details>
  )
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

      <MessageWording />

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
