import { useAdmin } from './AdminContext'
import { formatPhone } from '../../shared/phone'

export function useEntryActions() {
  const { actions, confirm } = useAdmin()

  async function save(entry, fields) {
    const ok = await confirm({
      title: 'Save changes?',
      body: `This updates ${entry.name}'s entry on the live scoreboard.`,
      confirmLabel: 'Save',
    })
    return ok ? actions.update(entry.id, fields) : false
  }

  async function remove(entry) {
    const ok = await confirm({
      title: `Delete ${entry.name}?`,
      body: 'Their time comes off the scoreboard straight away. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (ok) await actions.remove(entry.id)
  }

  async function sendLink(entry) {
    const ok = await confirm({
      title: 'Send the scoreboard link?',
      body: `${entry.name} will get a WhatsApp message at ${formatPhone(entry.phone)}.`,
      confirmLabel: 'Send',
    })
    if (ok) await actions.sendLink(entry.id)
  }

  return { save, remove, sendLink }
}
