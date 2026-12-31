import { t } from '../../i18n'
import { useRef, useState } from 'react'
import { IMPORT_ACCEPT, ImportError, importSnapshot, previewImport, readImportFile, type Snapshot, type Workbook } from '../../import'
import { Banner } from '../ui'
import { useAnnounce } from '../ui/announcer'
import { RestoreConfirm } from '../RestoreConfirm'
import { BackupError, isBackupFile, readBackupFile, type Backup } from '../../storage/repository'
import { ImportReview, type ImportDone } from './ImportReview'

interface Message { text: string; kind: 'invalid' | 'error' | 'reading' }
interface Reading { fileName: string; workbook: Workbook; snapshot: Snapshot }

/**
 * The “Restore / import existing budget” section of the Backup dialog and the wizard (0013 §9, 0019 §1). Choosing a file reads it and opens the review.
 * Messages sit between the file control and the "What can I import?" note; they are also announced through the app's one polite region.
 * The file control is a button, so its state is in its name ("invalid"), not aria-invalid.
 * A .json file is a Simple Budget backup: it is restored after a confirmation, not reviewed (0019 §1).
 */
export function ImportSection({ onImported, onRestored, note }: {
  onImported: () => void
  /** A .json backup replaced all data. */
  onRestored: () => void
  /** Extra sentence added to the help text (the onboarding wizard uses it). */
  note?: string
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const [reading, setReading] = useState<Reading | null>(null)
  const [backup, setBackup] = useState<Backup | null>(null)
  const [restored, setRestored] = useState(false)
  const [done, setDone] = useState<(ImportDone & { fileName: string }) | null>(null)
  const doneText = done && t('added_counts', done.purchases, done.categories)
  const doneExtra = done && done.undated > 0 ? ' ' + (done.undated === done.purchases ? t('undated_all') : t('undated_some', done.undated)) : ''
  const doneRemoved = done && done.removed > 0 ? ' ' + t('removed_first', done.removed) : ''
  useAnnounce(message?.text ?? '')
  useAnnounce(restored ? `${t('restored')}.` : '')
  useAnnounce(done ? `${t('import_finished')}. ${doneText}${doneRemoved}${doneExtra}` : '')

  async function choose(file: File | undefined) {
    setMessage(null); setDone(null); setReading(null); setBackup(null); setRestored(false)
    if (!file) return
    setMessage({ kind: 'reading', text: t('reading', file.name) })
    try {
      if (isBackupFile(file)) {
        const data = await readBackupFile(file)
        setMessage(null)
        setBackup(data)
        return
      }
      const workbook = await readImportFile(file)
      const snapshot = await importSnapshot()
      previewImport(workbook, snapshot) // throws when the file has no budget sheets
      setMessage(null)
      setReading({ fileName: file.name, workbook, snapshot })
    } catch (e) {
      setMessage({ kind: 'invalid', text: t('invalid_is', e instanceof ImportError ? e.message : e instanceof BackupError ? t('file_is', e.message) : t('err_cant_read')) })
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const back = () => { setReading(null); setBackup(null); requestAnimationFrame(() => fileRef.current?.focus()) }
  const invalid = message?.kind === 'invalid'

  return (
    <section className="field" aria-labelledby="import-heading">
      <h3 id="import-heading" className="label">{t('import_title')}</h3>
      <p id="import-help" className="help">{t('import_help')}{note && ` ${note}`}</p>
      <label htmlFor="import-file" className="sr-only">{t('import_label')}{invalid && <span> {t('invalid')}</span>}</label>
      <input id="import-file" ref={fileRef} type="file" accept={IMPORT_ACCEPT} className="input"
        aria-describedby={message ? 'import-help import-message' : 'import-help'} onChange={e => choose(e.target.files?.[0])} />
      {message && <p id="import-message" className={message.kind === 'reading' ? 'help' : 'error'}>{message.text}</p>}
      {backup && (
        <RestoreConfirm backup={backup} onCancel={back}
          onRestored={() => { back(); setRestored(true); onRestored() }}
          onFail={text => { back(); setMessage({ kind: 'error', text }) }} />
      )}
      {restored && <Banner kind="success" title={t('restored')} />}
      <details className="import-more">
        <summary>{t('what_import')}</summary>
        <ul className="import-help">
          <li>{t('import_li_1')}</li>
          <li>{t('import_li_2')}</li>
          <li>{t('import_li_3')}</li>
          <li>{t('import_li_4')}</li>
        </ul>
      </details>
      {done && <Banner kind="success" title={t('import_finished')}><p>{doneText} {t('from_file', done.fileName)}{doneRemoved}{doneExtra}</p></Banner>}
      {reading && (
        <ImportReview {...reading} onCancel={back}
          onDone={d => { setReading(null); setDone({ ...d, fileName: reading.fileName }); onImported(); requestAnimationFrame(() => fileRef.current?.focus()) }}
          onFail={text => { setReading(null); setMessage({ kind: 'error', text }); requestAnimationFrame(() => fileRef.current?.focus()) }} />
      )}
    </section>
  )
}
