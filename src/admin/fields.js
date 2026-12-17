import { CATEGORIES, EMPTY_NAME, EMPTY_TIME } from '../../shared/ranking'

export function blankFields(eventId = '', category = CATEGORIES[0].id) {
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
