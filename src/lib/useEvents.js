import { useEffect, useState } from 'react'
import { api } from './api'

// Live, coming-up and past events, for the results lists.
export function useEvents() {
  const [events, setEvents] = useState(null)
  useEffect(() => {
    api('/api/events').then(
      (data) => setEvents(data.events),
      () => setEvents([])
    )
  }, [])
  return events
}
