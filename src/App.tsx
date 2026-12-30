import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AddBudget } from './screens/AddBudget'
import { Budget } from './screens/Budget'
import { BudgetSetup } from './screens/BudgetSetup'
import { RewardLayer } from './rewards/RewardLayer'
import { Onboarding } from './screens/Onboarding'
import { Backup } from './components/Backup'
import { Help } from './components/Help'
import { UpdatePopup } from './components/UpdatePopup'
import { UPDATES, readLastSeen, whatsNew, writeLastSeen, type Updates } from './updates/updates'
import { useSyncState } from './components/useSyncState'
import * as sync from './storage/sync/controller'
import { GoogleSheetsAdapter, isSignedIn, pickSpreadsheet, redirectResult, renewSignIn, signIn, tokenNeedsRenewal } from './storage/sync/googleSheets'
import { SyncPaused } from './components/SyncPaused'
import { charityMovedText } from './budget/charity'
import { reloadForUpdate, watchForUpdates } from './pwa'
import { Notices, type NoticeState } from './components/Notices'
import { Tabs } from './components/ui'
import { budgetItemRepo, categoryRepo, settingsRepo, skipped } from './storage/repository'
import { dbEvents, type BudgetItem, type Category, type DefaultRange, type Range } from './storage/db'
import { buildTree, DEFAULT_CALENDAR, type Calendar } from './budget/tree'
import { MISC_MONTHS_DEFAULT } from './budget/validate'
import { BALANCES_ENABLED } from './features'
import { syncDailyReminder } from './notifications'

const PERSIST_DISMISSED = 'simple-budget:persist-dismissed'
const LOAD_ERROR = 'Reload the page to try again. If this keeps happening, your browser may be blocking storage for this app.'

function App() {
  const [cats, setCats] = useState<Category[]>([])
  const [items, setItems] = useState<BudgetItem[]>([])
  const [range, setRange] = useState<Range>('week')
  const [defaultRange, setDefaultRange] = useState<DefaultRange>('week')
  const [calendar, setCalendar] = useState<Calendar>(DEFAULT_CALENDAR)
  const [rewardsEnabled, setRewardsEnabled] = useState(true)
  const [notificationsEnabled, setNotificationsEnabled] = useState(false)
  const [setupOpen, setSetupOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [backupOpen, setBackupOpen] = useState(() => redirectResult()?.returnTo === 'backup') // back from the redirect sign-in (D004)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const syncState = useSyncState()
  const [loaded, setLoaded] = useState({ settings: false, items: false })
  const [onboarded, setOnboarded] = useState(true)
  const [dismissed, setDismissed] = useState(false)
  const [notices, setNotices] = useState<NoticeState>({})
  const note = useCallback((p: Partial<NoticeState>) => setNotices(n => ({ ...n, ...p })), [])
  const [update, setUpdate] = useState<Updates | null>(null)
  const updateChecked = useRef(false)
  /** The default range last applied: a reload (each sync does one) changes the shown range only when the default itself changed (D008). */
  const appliedRange = useRef<DefaultRange | null>(null)

  /** The update popup, once per open: when the app is newer than the version this device last showed it for.
   *  A first run (setup not finished) only records the version; the wizard opens instead. */
  const checkUpdate = useCallback((onboardedNow: boolean) => {
    if (updateChecked.current) return
    updateChecked.current = true
    const news = onboardedNow ? whatsNew(UPDATES, readLastSeen(), __APP_VERSION__) : null
    writeLastSeen(__APP_VERSION__)
    if (news && (news.releases.length || news.knownIssues.length)) setUpdate(news)
  }, [])

  // Loads report failures and skipped rows instead of showing an empty table (security-v0.2 8.2, 6.5).
  const reloadCats = useCallback(() => categoryRepo.list()
    .then(c => { setCats(c); note({ skipped: skipped.items + skipped.categories }) })
    .catch(() => note({ loadError: LOAD_ERROR })), [note])
  const reloadItems = useCallback(() => budgetItemRepo.list()
    .then(i => { setItems(i); setLoaded(l => ({ ...l, items: true })); note({ skipped: skipped.items + skipped.categories }) })
    .catch(() => note({ loadError: LOAD_ERROR })), [note])

  const reloadSettings = useCallback(() => settingsRepo.get()
    .then(s => {
      const r = s.defaultRange ?? 'week'
      if (appliedRange.current !== r) { appliedRange.current = r; setRange(r) }
      setDefaultRange(r)
      setOnboarded(!!s.onboarded); setLoaded(l => ({ ...l, settings: true })); checkUpdate(!!s.onboarded)
      setRewardsEnabled(s.rewardsEnabled); setNotificationsEnabled(s.notificationsEnabled)
      setCalendar({ weekStart: s.weekStart ?? 0, monthBoundary: s.monthBoundary ?? 'weeks', annualColumns: s.annualColumns ?? 'calendar', miscMonths: s.miscMonths ?? MISC_MONTHS_DEFAULT, trackBalances: BALANCES_ENABLED && s.trackBalances, drawOrder: s.drawOrder })
    })
    .catch(() => note({ loadError: LOAD_ERROR })), [note, checkUpdate])

  // The Android app keeps the phone's daily reminder in step with the setting, including one that arrived by sync or restore.
  useEffect(() => { syncDailyReminder(notificationsEnabled).catch(e => console.error('Daily reminder', e)) }, [notificationsEnabled])

  useEffect(() => {
    reloadCats()
    reloadItems()
    reloadSettings()
  }, [reloadCats, reloadItems, reloadSettings])

  /** First launch only (0020 §1): no purchases and the questionnaire not yet finished or skipped (0008 §8). The Help dialog does not reopen it. */
  const showOnboarding = loaded.settings && loaded.items && !onboarded && items.length === 0 && !dismissed

  async function skipOnboarding() {
    setDismissed(true)
    try { await settingsRepo.update({ onboarded: true }); setOnboarded(true) } catch { /* asked again next time */ }
  }

  // Ask the browser to keep this app's data (security-v0.2 6.1).
  useEffect(() => {
    let dismissed = false
    try { dismissed = localStorage.getItem(PERSIST_DISMISSED) === '1' } catch { /* storage unavailable */ }
    navigator.storage?.persist?.()
      .then(granted => { if (!granted && !dismissed) note({ notPersisted: true }) })
      .catch(() => { /* unsupported; nothing to report */ })
  }, [note])

  // Another tab blocking or finishing an upgrade (security-v0.2 8.4).
  useEffect(() => {
    const blocked = () => note({ dbBlocked: true })
    const changed = () => note({ dbChanged: true })
    const deleted = () => note({ dbDeleted: true })
    dbEvents.addEventListener('blocked', blocked)
    dbEvents.addEventListener('versionchange', changed)
    dbEvents.addEventListener('deleted', deleted)
    return () => {
      dbEvents.removeEventListener('blocked', blocked)
      dbEvents.removeEventListener('versionchange', changed)
      dbEvents.removeEventListener('deleted', deleted)
    }
  }, [note])

  // A new version of the app has downloaded: offer a Reload (the page is never reloaded on its own).
  useEffect(() => watchForUpdates(() => note({ updateReady: true })), [note])

  // Sync (0015 Q6): on open, every minute while visible, and when the app is shown again.
  useEffect(() => {
    let stop: (() => void) | undefined
    let gone = false
    sync.configure({
      adapter: id => new GoogleSheetsAdapter(id),
      canSync: () => isSignedIn() && document.visibilityState === 'visible',
      access: { needsRenewal: tokenNeedsRenewal, renew: renewSignIn, signIn },
    })
      .then(() => { if (!gone) stop = sync.startSchedule() })
      .catch(() => { /* sync state unreadable: sync stays off */ })
    return () => { gone = true; stop?.() }
  }, [])
  // A finished sync may have pulled changes: show them.
  useEffect(() => {
    if (syncState.lastSync) { reloadCats(); reloadItems(); reloadSettings() }
  }, [syncState.lastSync, reloadCats, reloadItems, reloadSettings])
  /** After each save (0015 Q6). */
  const saved = useCallback(() => { reloadItems(); reloadCats(); void sync.requestSync() }, [reloadItems, reloadCats])

  /** The Google Picker can't take clicks under a modal dialog, so Sync closes while it is open. */
  async function pick() {
    setBackupOpen(false)
    try { const id = await pickSpreadsheet(); if (id) setPickedId(id) } catch { /* the dialog shows sign-in again */ }
    setBackupOpen(true)
  }

  const roots = useMemo(() => buildTree(cats), [cats])

  function dismissPersist() {
    try { localStorage.setItem(PERSIST_DISMISSED, '1') } catch { /* storage unavailable */ }
    note({ notPersisted: false })
  }

  return (
    <main className="main">
      <div className="title-row">
        <h1 className="title">Simple Budget</h1>
        <button type="button" className="help-btn" id="help-button" aria-label="Help"
          onClick={() => setHelpOpen(true)}>
          <span aria-hidden="true">?</span>
        </button>
        <span className="version" id="app-version">v{__APP_VERSION__}</span>
      </div>
      <RewardLayer enabled={rewardsEnabled} />
      <Notices state={notices} onDismissPersist={dismissPersist} onDismissInfo={() => note({ charityMoved: undefined })} onReload={() => void reloadForUpdate()} />
      <SyncPaused paused={syncState.paused && syncState.linked} />
      <Tabs label="Sections" tabs={[
        { id: 'add', label: 'Add purchase', panel: <AddBudget roots={roots} items={items} calendar={calendar} onSaved={saved} /> },
        { id: 'budget', label: 'Budget', panel: <Budget roots={roots} items={items} range={range} onRangeChange={setRange} calendar={calendar} onChanged={saved} /> },
      ]} />
      {update && <UpdatePopup updates={update} version={__APP_VERSION__} onClose={() => setUpdate(null)} />}
      {helpOpen && (
        <Help onClose={() => setHelpOpen(false)}
          onBackup={() => { setHelpOpen(false); setBackupOpen(true) }}
          onAdvanced={() => { setHelpOpen(false); setSetupOpen(true) }} />
      )}
      {backupOpen && (
        <Backup onClose={() => { setBackupOpen(false); setPickedId(null) }} onRestored={() => {
          reloadCats(); reloadItems(); reloadSettings()
        }} onImported={() => { reloadCats(); reloadItems() }} onboarded={onboarded} pickedId={pickedId} onPick={pick} />
      )}
      {showOnboarding && (
        <Onboarding cats={cats} onSkip={skipOnboarding}
          onDone={() => { setDismissed(true); setOnboarded(true); reloadCats(); reloadItems(); reloadSettings(); void sync.requestSync() }}
          onAdvanced={() => { setDismissed(true); setOnboarded(true); void sync.requestSync(); reloadCats().then(() => setSetupOpen(true)) }} />
      )}
      {setupOpen && (
        <BudgetSetup
          cats={cats}
          items={items}
          defaultRange={defaultRange}
          calendar={calendar}
          rewardsEnabled={rewardsEnabled}
          notificationsEnabled={notificationsEnabled}
          onClose={() => setSetupOpen(false)}
          onBalancesSaved={saved}
          onSaved={moved => { reloadCats(); reloadItems(); reloadSettings(); setSetupOpen(false); void sync.requestSync(); note({ charityMoved: moved ? charityMovedText(moved) : undefined }) }}
        />
      )}
    </main>
  )
}

export default App
