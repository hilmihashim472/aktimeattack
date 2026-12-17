import Icon from '../components/Icon'
import styles from './Admin.module.css'

export default function RowActions({ entry, onEdit, onRemove, onSendLink }) {
  return (
    <div className={styles.rowActions}>
      {entry.phone && !entry.link_sent_at && (
        <button type="button" className="btn btn-sm" onClick={() => onSendLink(entry)} title="Send scoreboard link">
          <Icon name="send" /> <span className={styles.hideSm}>Send link</span>
        </button>
      )}
      <button type="button" className="btn btn-sm btn-icon" onClick={() => onEdit(entry)} aria-label={`Edit ${entry.name}`}>
        <Icon name="edit" />
      </button>
      <button
        type="button"
        className="btn btn-sm btn-icon btn-danger"
        onClick={() => onRemove(entry)}
        aria-label={`Delete ${entry.name}`}
      >
        <Icon name="trash" />
      </button>
    </div>
  )
}
