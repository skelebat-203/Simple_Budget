import { t } from '../i18n'
import { Capacitor } from '@capacitor/core'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from './ui'
import { useAnnounce } from './ui/announcer'
import { useSyncState } from './useSyncState'
import { PopupError } from '../storage/sync/adapter'
import { isGoogleConfigured } from '../storage/sync/googleConfig'
import { clearRedirectResult, pickSpreadsheet } from '../storage/sync/googleSheets'
import { createAndLink, CREATED_TEXT, ensureSignedIn, LINKED_TEXT, linkSheet, redirectNotice, syncFailText, usePasscode } from './syncActions'
import { PasscodeField, RedirectSignIn } from './syncForms'

export type SyncTabId = 'new' | 'existing'
const TABS: { id: SyncTabId; label: string }[] = [
  { id: 'new', label: t('new_budget') },
  { id: 'existing', label: t('existing_budget') },
]

/**
 * The wizard's "Sync with Google" content (RESUME-HERE v0.7 step 3b): ARIA tabs
 * (Left/Right wrap, Home/End) for a new budget (passcode, then sign in and create the
 * sheet) or an existing one (sign in, pick the sheet, passcode). `onSuspend` closes the
 * wizard while the Google Picker is open and reopens it after; this stays mounted.
 */
export function WizardSync({ tab, onTab, onSuspend }: { tab: SyncTabId; onTab: (t: SyncTabId) => void; onSuspend: (s: boolean) => void }) {
  const s = useSyncState()
  const p = usePasscode()
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [arrival] = useState(() => redirectNotice('wizard'))
  const [status, setStatus] = useState(arrival.status)
  const [error, setError] = useState(arrival.error)
  const [working, setWorking] = useState(false)
  const [offerRedirect, setOfferRedirect] = useState(false)
  useEffect(clearRedirectResult, [])
  useAnnounce(status)
  useAnnounce(error)
  useAnnounce(p.error)
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const panel = useRef<HTMLDivElement>(null)

  function select(i: number) {
    const next = TABS[(i + TABS.length) % TABS.length]
    onTab(next.id); setError(''); p.clear()
    refs.current[next.id]?.focus()
  }
  function onKeyDown(e: KeyboardEvent, i: number) {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    select(to)
  }

  async function run(f: () => Promise<string>) {
    setError(''); setStatus(''); setOfferRedirect(false); setWorking(true)
    try { setStatus(await f()) } catch (e) { setError(syncFailText(e)); setOfferRedirect(e instanceof PopupError) } finally { setWorking(false) }
  }
  const create = () => { if (p.check(true)) void run(async () => { await ensureSignedIn(); await createAndLink(p.passcode); p.clear(); return CREATED_TEXT }) }
  const choose = () => run(async () => {
    if (!Capacitor.isNativePlatform()) await ensureSignedIn() // the app signs in while it picks
    onSuspend(true)
    let id: string | null = null
    try { id = await pickSpreadsheet() } finally { onSuspend(false) }
    if (id) setPickedId(id)
    // Back in the wizard: the passcode field next, or the button again when nothing was picked.
    requestAnimationFrame(() => (id ? panel.current?.querySelector<HTMLElement>('input') : document.getElementById('wizard-pick'))?.focus())
    return id ? t('sheet_chosen') : ''
  })
  const link = () => { if (pickedId && p.check(false)) void run(async () => { await linkSheet(pickedId, p.passcode); p.clear(); return LINKED_TEXT }) }

  let content
  if (!isGoogleConfigured()) content = <p className="help">{t('sync_not_setup_local')}</p>
  else if (s.linked) content = <p className="help">{t(tab === 'new' ? 'syncs_next' : 'syncs_done')}</p>
  else if (tab === 'new') content = (
    <>
      <p className="help">{t('new_sheet_help')}</p>
      <PasscodeField id="wizard-passcode" isNew p={p} />
      <div className="actions"><Button type="button" id="wizard-create" onClick={create} disabled={working}>{t('sign_create')}</Button></div>
    </>
  )
  else content = (
    <>
      <p className="help">{t('existing_help')}</p>
      {pickedId && <PasscodeField id="wizard-passcode" isNew={false} p={p} />}
      <div className="actions">
        <Button type="button" id="wizard-pick" className={pickedId ? 'secondary' : undefined} onClick={() => void choose()} disabled={working}>
          {pickedId ? t('choose_another') : t('sign_choose')}
        </Button>
        {pickedId && <Button type="button" id="wizard-link" onClick={link} disabled={working}>{t('link_sheet')}</Button>}
      </div>
    </>
  )

  return (
    <div className="wizard-sync">
      <div role="tablist" aria-label={t('budget_to_sync')} className="tablist">
        {TABS.map((item, i) => (
          <button key={item.id} type="button" role="tab" id={`wizard-tab-${item.id}`} className="tab"
            ref={el => { refs.current[item.id] = el }}
            aria-selected={tab === item.id} aria-controls="wizard-tabpanel" tabIndex={tab === item.id ? 0 : -1}
            onClick={() => select(i)} onKeyDown={e => onKeyDown(e, i)}>
            {item.label}
          </button>
        ))}
      </div>
      <div ref={panel} id="wizard-tabpanel" role="tabpanel" aria-labelledby={`wizard-tab-${tab}`} className="wizard-tabpanel field">
        {content}
        {error && <p className="error">{error}</p>}
        {offerRedirect && <RedirectSignIn returnTo="wizard" onError={setError} />}
        <p className="status">{status}</p>
      </div>
    </div>
  )
}
