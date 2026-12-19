// WhatsApp message wording. Staff can change it in Race Control -> Messages;
// these are the defaults. Words in {braces} are filled in for each racer.

export const MESSAGE_KINDS = [
  {
    id: 'welcome',
    label: 'Scoreboard link',
    when: 'Sent once when a racer is saved with a phone number.',
    placeholders: ['name', 'event', 'category', 'result', 'link', 'brand'],
  },
  {
    id: 'rank_change',
    label: 'Position alert',
    when: 'Sent to racers in P1 to P3 when their position changes.',
    placeholders: ['name', 'event', 'category', 'old_position', 'new_position', 'headline', 'link', 'brand'],
  },
]

export const PLACEHOLDER_HELP = {
  name: "Racer's name",
  event: 'Event name',
  category: 'Category name',
  result: 'Position and lap time, e.g. "P2 with 1:02.345"',
  link: "Link to the event's live scoreboard",
  brand: 'BRAND_NAME from the server settings',
  old_position: 'Position before, e.g. "P1"',
  new_position: 'Position now, e.g. "P2"',
  headline: '"You moved up!" or "Someone just changed the podium."',
}

export const DEFAULT_MESSAGES = {
  welcome: [
    'Hi {name}, thanks for racing in the {brand} at *{event}* ({category} category).',
    '',
    'Your result: *{result}*',
    '',
    'Follow the live scoreboard and see where you stand:',
    '{link}',
  ].join('\n'),
  rank_change: [
    'Position update for {name} ({category} category). {headline}',
    '',
    'You were *{old_position}*, you are now *{new_position}*.',
    '',
    'See the live scoreboard:',
    '{link}',
  ].join('\n'),
}

export const MAX_MESSAGE_LENGTH = 1000

// Fills in {name}, {event}, ... Unknown words in braces are left as they are.
export function renderMessage(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (match, key) =>
    Object.hasOwn(values, key) ? String(values[key] ?? '') : match
  )
}

export function messageTemplates(saved) {
  const out = {}
  for (const { id } of MESSAGE_KINDS) {
    const text = typeof saved?.[id] === 'string' ? saved[id].trim() : ''
    out[id] = text || DEFAULT_MESSAGES[id]
  }
  return out
}
