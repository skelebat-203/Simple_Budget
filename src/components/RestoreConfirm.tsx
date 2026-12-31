import { dateLocale, t } from '../i18n'
import { useState } from 'react'
import { Button } from './ui'
import { useAnnounce } from './ui/announcer'
import { restoreBackup, type Backup } from '../storage/repository'

const TITLE = t('restore_title')

/** Asks before a checked backup replaces everything. (0019 §1). */
export function RestoreConfirm({ backup, onCancel, onRestored, onFail }: {
  backup: Backup
  onCancel: () => void
  onRestored: () => void
  /** Nothing was changed; `text` says so. */
  onFail: (text: string) => void
}) {
  const [busy, setBusy] = useState(false)
  useAnnounce(`${TITLE} ${t('restore_choose')}`)
  async function restore() {
    setBusy(true)
    try {
      await restoreBackup(backup)
    } catch {
      onFail(t('err_restore'))
      return
    }
    onRestored()
  }
  return (
    <div className="banner banner-warn">
      <h3 className="banner-title">{TITLE}</h3>
      <p>{t('restore_body', backup.budgetItems.length, backup.categories.length, new Date(backup.exportedAt).toLocaleString(dateLocale))}</p>
      <div className="actions">
        <Button type="button" className="secondary" onClick={onCancel} disabled={busy}>{t('cancel')}</Button>
        <Button type="button" onClick={restore} disabled={busy}>{t('replace_data')}</Button>
      </div>
    </div>
  )
}
