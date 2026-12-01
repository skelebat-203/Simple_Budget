import { useState } from 'react'
import { Button } from './ui'
import { useAnnounce } from './ui/announcer'
import { restoreBackup, type Backup } from '../storage/repository'

const TITLE = 'Replace all data with this backup?'

/** Asks before a checked backup replaces everything. (0019 §1). */
export function RestoreConfirm({ backup, onCancel, onRestored, onFail }: {
  backup: Backup
  onCancel: () => void
  onRestored: () => void
  /** Nothing was changed; `text` says so. */
  onFail: (text: string) => void
}) {
  const [busy, setBusy] = useState(false)
  useAnnounce(`${TITLE} Choose Cancel or Replace my data.`)
  async function restore() {
    setBusy(true)
    try {
      await restoreBackup(backup)
    } catch {
      onFail('Error: The backup couldn’t be restored. Your existing data was not changed.')
      return
    }
    onRestored()
  }
  return (
    <div className="banner banner-warn">
      <h3 className="banner-title">{TITLE}</h3>
      <p>It has {backup.budgetItems.length} amounts and {backup.categories.length} categories, exported {new Date(backup.exportedAt).toLocaleString()}. Everything now in the app will be replaced.</p>
      <div className="actions">
        <Button type="button" className="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="button" onClick={restore} disabled={busy}>Replace my data</Button>
      </div>
    </div>
  )
}
