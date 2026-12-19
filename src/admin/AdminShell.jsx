import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { api } from '../lib/api'
import { useBoard } from '../lib/useBoard'
import { AdminContext } from './AdminContext'
import { useConfirm, useToasts } from './Feedback'
import Icon from '../components/Icon'
import Mascot from '../components/Mascot'
import { StartLights } from '../components/Bits'
import styles from './Admin.module.css'

function Login({ onLogin }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/api/admin/login', { method: 'POST', body: { password } })
      onLogin()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className={styles.loginPage}>
      <form className={`panel ${styles.loginCard}`} onSubmit={submit}>
        <div className={styles.loginMascot}>
          <Mascot variant="cool" size={96} />
        </div>
        <img src="/androidkinglogo.png" alt="Android King" className={styles.loginLogo} />
        <h1>Race Control</h1>
        <p className={styles.muted}>Staff only. Log in to add times and see player contact details.</p>
        <div className="field">
          <label className="field-label" htmlFor="admin-password">Password</label>
          <input
            id="admin-password"
            type="password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            autoFocus
            aria-invalid={Boolean(error)}
            aria-describedby="login-error"
          />
          <span id="login-error" className={`field-hint ${styles.fieldError}`} role="alert">
            {error}
          </span>
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy || !password}>
          <Icon name="lock" /> {busy ? 'Checking' : 'Log in'}
        </button>
        <a href="/" className={styles.loginBack}>
          Back to the public scoreboard
        </a>
      </form>
    </div>
  )
}

function WhatsAppBanner({ whatsapp }) {
  if (!whatsapp || (whatsapp.provider !== 'log' && whatsapp.ready)) return null
  return (
    <div className={styles.banner} role="note">
      <Icon name="alert" />
      {whatsapp.provider === 'log' ? (
        <span>
          <strong>WhatsApp test mode.</strong> Messages are written to the server log, not sent. Set
          WHATSAPP_PROVIDER to send them for real.
        </span>
      ) : (
        <span>
          <strong>WhatsApp is not fully set up.</strong> Provider "{whatsapp.provider}" is missing settings, so
          messages will fail. Check the Messages tab.
        </span>
      )}
    </div>
  )
}

function Workspace({ onLogout }) {
  const [entries, setEntries] = useState(null)
  const [events, setEvents] = useState([])
  const [whatsapp, setWhatsapp] = useState(null)
  const [posterUpload, setPosterUpload] = useState(false)
  const [toast, toastView] = useToasts()
  const [confirm, confirmView] = useConfirm()
  const { board } = useBoard()
  const followUps = useRef([])

  const load = useCallback(
    () =>
      api('/api/admin/entries').then(
        (data) => {
          setEntries(data.entries)
          setEvents(data.events)
          setWhatsapp(data.whatsapp)
          setPosterUpload(data.posterUpload)
        },
        (err) => {
          if (err.status === 401) onLogout()
          else toast(err.message, 'error')
        }
      ),
    [onLogout, toast]
  )

  // Reload whenever the live board changes (including edits from other devices).
  useEffect(() => {
    load()
  }, [board, load])

  useEffect(() => () => followUps.current.forEach(clearTimeout), [])

  // WhatsApp sends happen just after a save; look again to show their status.
  const loadSoon = useCallback(() => {
    followUps.current.push(setTimeout(load, 2500), setTimeout(load, 7000))
  }, [load])

  const call = useCallback(
    async (fn, success) => {
      try {
        const result = await fn()
        if (success) toast(success)
        await load()
        return result ?? true
      } catch (err) {
        if (err.status === 401) onLogout()
        toast(err.message, 'error')
        return false
      }
    },
    [load, onLogout, toast]
  )

  const actions = useMemo(
    () => ({
      add: (fields) =>
        call(
          () => api('/api/admin/entries', { method: 'POST', body: fields }).then(loadSoon),
          `${fields.name || 'Entry'} added${fields.phone ? '. Sending WhatsApp link.' : ''}`
        ),
      update: (id, fields) =>
        call(() => api(`/api/admin/entries/${id}`, { method: 'PATCH', body: fields }).then(loadSoon), 'Entry saved'),
      remove: (id) => call(() => api(`/api/admin/entries/${id}`, { method: 'DELETE' }), 'Entry deleted'),
      sendLink: (id) =>
        call(() => api(`/api/admin/entries/${id}/send-link`, { method: 'POST' }), 'Scoreboard link sent on WhatsApp'),
      createEvent: (fields) =>
        call(() => api('/api/admin/events', { method: 'POST', body: fields }).then((d) => d.event), 'Event created'),
      updateEvent: (id, fields) =>
        call(() => api(`/api/admin/events/${id}`, { method: 'PATCH', body: fields }).then((d) => d.event), 'Event saved'),
      deleteEvent: (id) => call(() => api(`/api/admin/events/${id}`, { method: 'DELETE' }), 'Event deleted'),
      uploadPoster: (id, file) =>
        call(async () => {
          const res = await fetch(`/api/admin/events/${id}/poster`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': file.type },
            body: file,
          })
          const data = await res.json().catch(() => ({}))
          if (!res.ok) throw Object.assign(new Error(data.error || 'Upload failed'), { status: res.status })
          return data.event
        }, 'Poster uploaded'),
    }),
    [call, loadSoon]
  )

  async function logout() {
    await api('/api/admin/logout', { method: 'POST' }).catch(() => {})
    onLogout()
  }

  // The event staff work on by default: the one on today, else the next one
  // coming up, else the newest.
  const currentEvent = useMemo(() => {
    const upcoming = events
      .filter((e) => e.status === 'upcoming')
      .sort((a, b) => String(a.starts_on).localeCompare(String(b.starts_on)))
    return events.find((e) => e.is_public) ?? upcoming[0] ?? events[0] ?? null
  }, [events])
  const value = { entries, events, currentEvent, whatsapp, posterUpload, actions, toast, confirm, reload: load }

  return (
    <AdminContext.Provider value={value}>
      <div className={styles.shell}>
        <header className={styles.top}>
          <div className={styles.brand}>
            <img src="/androidkinglogo.png" alt="Android King" />
            <span>Race Control</span>
          </div>
          <nav className={styles.nav} aria-label="Admin">
            <NavLink to="/admin" end>
              <Icon name="list" /> Entries
            </NavLink>
            <NavLink to="/admin/data">
              <Icon name="table" /> All data
            </NavLink>
            <NavLink to="/admin/events">
              <Icon name="flag" /> Events
            </NavLink>
            <NavLink to="/admin/messages">
              <Icon name="chat" /> Messages
            </NavLink>
          </nav>
          <div className={styles.topActions}>
            <a className="btn btn-ghost btn-sm" href="/" target="_blank" rel="noreferrer">
              <Icon name="external" /> <span className={styles.hideSm}>Public</span>
            </a>
            <a className="btn btn-ghost btn-sm" href="/display" target="_blank" rel="noreferrer">
              <Icon name="monitor" /> <span className={styles.hideSm}>Big screen</span>
            </a>
            <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>
              <Icon name="logout" /> <span className={styles.hideSm}>Log out</span>
            </button>
          </div>
        </header>

        <WhatsAppBanner whatsapp={whatsapp} />

        <main className={styles.content}>{entries ? <Outlet /> : <StartLights label="Loading entries" />}</main>
      </div>
      {toastView}
      {confirmView}
    </AdminContext.Provider>
  )
}

export default function AdminShell() {
  const [session, setSession] = useState('checking')

  useEffect(() => {
    api('/api/admin/session')
      .then((d) => setSession(d.admin ? 'in' : 'out'))
      .catch(() => setSession('out'))
  }, [])

  const logout = useCallback(() => setSession('out'), [])

  if (session === 'checking') return <StartLights label="Checking access" />
  if (session === 'out') return <Login onLogin={() => setSession('in')} />
  return <Workspace onLogout={logout} />
}
