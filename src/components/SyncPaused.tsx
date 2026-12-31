import { t } from '../i18n'
import { useState } from 'react'
import * as sync from '../storage/sync/controller'
import { PopupError } from '../storage/sync/adapter'
import { Button } from './ui'
import { useAnnounce } from './ui/announcer'
import { RedirectSignIn } from './syncForms'
import { syncFailText } from './syncActions'

const TITLE = t('paused_title')
const HELP = t('paused_help')

/**
 * Shown when the quiet renewal of the Google sign-in failed (0015 §7.1): one button signs in from a click,
 * which Google's window allows. When that window is blocked, the other sign-in way is offered, as in the Backup dialog (D004).
 */
export function SyncPaused({ paused }: { paused: boolean }) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [offerRedirect, setOfferRedirect] = useState(false)
  useAnnounce(paused ? `${TITLE}. ${HELP}` : '')
  useAnnounce(error)
  if (!paused) return null

  async function resume() {
    setWorking(true); setError(''); setOfferRedirect(false)
    try { await sync.resume() } catch (e) { setError(syncFailText(e)); setOfferRedirect(e instanceof PopupError) } finally { setWorking(false) }
  }

  return (
    <div className="banner banner-warn" id="sync-paused">
      <h2 className="banner-title">{TITLE}</h2>
      <p>{HELP} {t('budget_safe')}</p>
      {error && <p className="error">{error}</p>}
      <div className="actions"><Button type="button" id="sync-resume" onClick={resume} disabled={working}>{t('resume_sync')}</Button></div>
      {offerRedirect && <RedirectSignIn returnTo="backup" onError={setError} />}
    </div>
  )
}
