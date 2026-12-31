import { t } from '../i18n'
import { useState } from 'react'
import { useAnnounce } from './ui/announcer'
import { Button, Dialog } from './ui'
import { exportBackup } from '../storage/repository'
import { isoDate } from '../budget/tree'
import { ImportSection } from './import/ImportSection'
import { Sync } from './Sync'

/** Backup dialog (0009 §5): export a JSON backup of all data (security-v0.2 6.2), restore it or import a spreadsheet (one section, 0019 §1), and sync. */
export function Backup({ onClose, onRestored, onImported, onboarded, pickedId, onPick }: {
  onClose: () => void; onRestored: () => void; onImported: () => void
  /** For the Sync section (moved here 2026-11-26). */
  onboarded: boolean; pickedId: string | null; onPick: () => void
}) {
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  useAnnounce(status)
  useAnnounce(error)

  async function download() {
    setError(''); setStatus('')
    try {
      const data = await exportBackup()
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `simple-budget-backup-${isoDate(new Date())}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 0)
      setStatus(t('backup_saved', data.budgetItems.length, data.categories.length))
    } catch {
      setError(t('err_backup'))
    }
  }

  return (
    <Dialog id="backup-dialog" title={t('backup')} onClose={onClose} className="backup"
      buttons={<Button type="button" className="secondary" id="backup-close" onClick={onClose}>{t('close')}</Button>}>
      <section className="field" aria-labelledby="backup-export-heading">
        <h3 id="backup-export-heading" className="label">{t('export')}</h3>
        <p className="help">{t('export_help')}</p>
        <div className="actions">
          <Button type="button" onClick={download}>{t('export_backup')}</Button>
        </div>
        {error && <p className="error">{error}</p>}
      </section>
      <ImportSection onImported={onImported} onRestored={onRestored} />
      <Sync onboarded={onboarded} pickedId={pickedId} onPick={onPick} />
      <p className="status">{status}</p>
    </Dialog>
  )
}
