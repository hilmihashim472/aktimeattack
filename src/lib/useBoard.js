import { useEffect, useState } from 'react'
import { api } from './api'

// The public scoreboard, kept live over Server-Sent Events. The browser
// reconnects by itself; while it is disconnected we fall back to polling.
// Without an eventId it follows the event that is on today.
export function useBoard(eventId) {
  const [board, setBoard] = useState(null)
  const [missing, setMissing] = useState(false)
  const [status, setStatus] = useState(() => ('EventSource' in window ? 'connecting' : 'live'))

  useEffect(() => {
    let poll = null
    const query = eventId ? `?event=${encodeURIComponent(eventId)}` : ''
    const load = () =>
      api(`/api/board${query}`).then(setBoard, (err) => {
        if (err.status !== 404) return
        setMissing(true)
        stopPolling()
      })
    const startPolling = () => {
      if (!poll) poll = setInterval(load, 10000)
    }
    const stopPolling = () => {
      clearInterval(poll)
      poll = null
    }

    if (!('EventSource' in window)) {
      load()
      startPolling()
      return stopPolling
    }

    const source = new EventSource(`/api/stream${query}`)
    source.addEventListener('board', (event) => {
      setBoard(JSON.parse(event.data))
      setStatus('live')
      stopPolling()
    })
    source.onerror = () => {
      setStatus('reconnecting')
      load()
      startPolling()
    }

    return () => {
      source.close()
      stopPolling()
    }
  }, [eventId])

  return { board, status, missing }
}

// Remembers each entry's previous rank so rows can show a short-lived
// "moved up / moved down" marker after a change. Returns { [id]: delta },
// where delta is places gained (negative when dropping) or 'new'.
function toRanks(entries) {
  return entries ? Object.fromEntries(entries.map((e) => [e.id, e.rank])) : null
}

export function useRankDeltas(entries, holdMs = 9000) {
  const [state, setState] = useState(() => ({ entries, ranks: toRanks(entries), deltas: {} }))

  // Adjusting state while rendering when the input changes, as React recommends
  // instead of an effect: https://react.dev/learn/you-might-not-need-an-effect
  if (entries !== state.entries) {
    const ranks = toRanks(entries)
    let deltas = state.deltas
    if (state.ranks && ranks) {
      const changed = {}
      for (const [id, rank] of Object.entries(ranks)) {
        const old = state.ranks[id]
        if (rank && old && rank !== old) changed[id] = old - rank
        else if (rank && !old) changed[id] = 'new'
      }
      if (Object.keys(changed).length) deltas = { ...deltas, ...changed }
    }
    setState({ entries, ranks: ranks ?? state.ranks, deltas })
  }

  // Markers fade out a while after the latest change.
  useEffect(() => {
    if (Object.keys(state.deltas).length === 0) return
    const timer = setTimeout(() => setState((s) => ({ ...s, deltas: {} })), holdMs)
    return () => clearTimeout(timer)
  }, [state.deltas, holdMs])

  return state.deltas
}
