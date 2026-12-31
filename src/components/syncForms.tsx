import { t } from '../i18n'
import { Button, Input } from './ui'
import * as sync from '../storage/sync/controller'
import { signInRedirect, type SignInReturn } from '../storage/sync/googleSheets'
import { syncFailText, type usePasscode } from './syncActions'

/** Offered after Google's sign-in window failed (D004): sign in on Google's page in this tab, then come back. */
export function RedirectSignIn({ returnTo, onError }: { returnTo: SignInReturn; onError: (text: string) => void }) {
  return (
    <div className="field">
      <p className="help">{t('redirect_help')}</p>
      <div className="actions">
        <Button type="button" className="secondary" onClick={() => { try { signInRedirect(returnTo) } catch (e) { onError(syncFailText(e)) } }}>
          {t('sign_in_other')}
        </Button>
      </div>
    </div>
  )
}

/** Passcode field shared by the Sync dialog and the wizard's sync step. */
export function PasscodeField({ id, isNew, p }: { id: string; isNew: boolean; p: ReturnType<typeof usePasscode> }) {
  return (
    <>
      <label htmlFor={id} className="label">{t('passcode')}<span aria-hidden="true"> *</span></label>
      <p id={`${id}-help`} className="help">{isNew
        ? t('passcode_new_help', sync.PASSCODE_MIN)
        : t('passcode_help')}</p>
      <Input id={id} type="password" autoComplete={isNew ? 'new-password' : 'current-password'} value={p.passcode} aria-required="true"
        aria-invalid={!!p.error || undefined} aria-describedby={p.error ? `${id}-help ${id}-error_msg` : `${id}-help`}
        onChange={e => p.setPasscode(e.target.value)} />
      {isNew && <>
        <label htmlFor={`${id}-confirm`} className="label">{t('confirm_passcode')}<span aria-hidden="true"> *</span></label>
        <Input id={`${id}-confirm`} type="password" autoComplete="new-password" value={p.confirm} aria-required="true" onChange={e => p.setConfirm(e.target.value)} />
      </>}
      {p.error && <p id={`${id}-error_msg`} className="error">{p.error}</p>}
    </>
  )
}
