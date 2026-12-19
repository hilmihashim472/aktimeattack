import { EMPTY_NAME, EMPTY_TIME } from '../../shared/ranking'

// An empty category means the event's first one.
export function blankFields(eventId = '', category = '') {
  return { event_id: eventId, category, name: '', time: '', phone: '' }
}

export function fieldsFromEntry(entry) {
  return {
    event_id: entry.event_id,
    category: entry.category,
    name: entry.name === EMPTY_NAME ? '' : entry.name,
    time: entry.time === EMPTY_TIME ? '' : entry.time,
    phone: entry.phone ?? '',
  }
}

// Added after an event's name in event pickers.
export const STATUS_SUFFIX = { live: ' (on now)', upcoming: ' (coming up)', ended: ' (ended)' }
