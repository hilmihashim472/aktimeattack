import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon'
import styles from './Admin.module.css'

// Small toasts in the corner, read out by screen readers.
export function useToasts() {
  const [toasts, setToasts] = useState([])
  const nextId = useRef(0)

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback(
    (message, tone = 'ok') => {
      const id = ++nextId.current
      setToasts((t) => [...t.slice(-3), { id, message, tone }])
      setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 4000)
    },
    [dismiss]
  )

  const view = (
    <div className={styles.toasts} aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`${styles.toast} ${t.tone === 'error' ? styles.toastError : ''}`}>
          <Icon name={t.tone === 'error' ? 'alert' : 'check'} />
          <span>{t.message}</span>
          <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss">
            <Icon name="close" />
          </button>
        </div>
      ))}
    </div>
  )

  return [toast, view]
}

// confirm({ title, body, confirmLabel, danger }) resolves to true or false.
export function useConfirm() {
  const [request, setRequest] = useState(null)
  const dialog = useRef(null)

  const confirm = useCallback(
    (options) => new Promise((resolve) => setRequest({ ...options, resolve })),
    []
  )

  useEffect(() => {
    if (request && !dialog.current?.open) dialog.current?.showModal()
  }, [request])

  function finish(answer) {
    request?.resolve(answer)
    setRequest(null)
    if (dialog.current?.open) dialog.current.close()
  }

  const view = (
    <dialog
      ref={dialog}
      className={styles.dialog}
      onCancel={(e) => {
        e.preventDefault()
        finish(false)
      }}
      aria-labelledby="confirm-title"
    >
      {request && (
        <div className={styles.dialogBody}>
          <h2 id="confirm-title">{request.title}</h2>
          {request.body && <p>{request.body}</p>}
          <div className={styles.dialogActions}>
            <button type="button" className="btn btn-ghost" onClick={() => finish(false)}>
              Cancel
            </button>
            <button
              type="button"
              className={`btn ${request.danger ? 'btn-danger' : 'btn-primary'}`}
              onClick={() => finish(true)}
              autoFocus
            >
              {request.confirmLabel ?? 'Confirm'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  )

  return [confirm, view]
}
