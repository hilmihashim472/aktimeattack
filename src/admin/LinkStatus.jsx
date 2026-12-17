import Icon from '../components/Icon'

export default function LinkStatus({ entry }) {
  if (!entry.phone) return <span className="badge badge-muted">No phone</span>
  if (entry.link_sent_at) {
    return (
      <span className="badge badge-green" title={`Sent ${new Date(entry.link_sent_at).toLocaleString()}`}>
        <Icon name="check" strokeWidth={3} /> Link sent
      </span>
    )
  }
  return <span className="badge badge-yellow">Link not sent</span>
}
