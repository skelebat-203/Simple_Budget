import { t } from '../../i18n'
import { useRef, useState, type ReactNode } from 'react'
import { Dialog } from './Dialog'
import { Input } from './Input'
import { useAnnounce } from './announcer'
import { expandName, NAME_MAX } from '../../budget/validate'

/** What a dialog's save returns: an error message to show in the dialog, or nothing when it worked (the caller closes it). */
export type SaveResult = string | void

/** A field: label, help, control, error, in that order (0012 §4). Required fields show `*` (G5). */
function Field({ id, label, error, help, required, children }: { id: string; label: string; error?: string; help?: string; required?: boolean; children: ReactNode }) {
  return (
    <div className={help ? 'field' : 'field field-align'}>
      <label className="label" htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {help && <p id={`${id}-help`} className="help">{help}</p>}
      {children}
      {error && <p id={`${id}-error_msg`} className="error">{error}</p>}
    </div>
  )
}

const describe = (id: string, error?: string, help?: boolean) =>
  [error && `${id}-error_msg`, help && `${id}-help`].filter(Boolean).join(' ') || undefined

/** Run a save and show its error, or leave closing to the caller. */
function useSaver() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(save: () => SaveResult | Promise<SaveResult>) {
    setBusy(true)
    const e = await save()
    setBusy(false)
    setError(e ?? '')
  }
  return { error, busy, run, setError }
}

const RENAME_WARNING = t('rename_warning')

/** Annual's pencil: a name change only, as a convenient bulk rename (0009 §4). */
export function RenameDialog({ id, spoken, name, onSave, onCancel }: {
  id: string
  /** Accessible name of the row, e.g. "Car, Insurance". */
  spoken: string
  name: string
  onSave: (name: string) => SaveResult | Promise<SaveResult>
  onCancel: () => void
}) {
  const [value, setValue] = useState(name)
  const [fieldError, setFieldError] = useState('')
  const saver = useSaver()
  const input = useRef<HTMLInputElement>(null)
  const fieldId = `${id}-name`
  async function submit() {
    const clean = expandName(value, name)
    if (!clean) { setFieldError(t('err_name_for', spoken)); input.current?.focus(); return }
    setFieldError('')
    if (clean === name) return onCancel()
    await saver.run(() => onSave(clean))
  }
  useAnnounce(fieldError)
  return (
    <Dialog id={id} title={t('rename_name', spoken)} onClose={onCancel} form={{ submitLabel: t('save'), onSubmit: submit, error: saver.error, busy: saver.busy }}>
      <Field id={fieldId} label={t('new_name')} error={fieldError} help={RENAME_WARNING} required>
        <Input id={fieldId} ref={input} maxLength={NAME_MAX} value={value} autoComplete="off" spellCheck aria-required="true"
          aria-invalid={!!fieldError || undefined} aria-describedby={describe(fieldId, fieldError, true)}
          onChange={e => setValue(e.target.value)} />
      </Field>
    </Dialog>
  )
}
