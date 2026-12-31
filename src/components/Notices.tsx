import { t } from '../i18n'
import { Button } from './ui'
import { useAnnounce } from './ui/announcer'

export interface NoticeState {
  loadError?: string
  skipped?: number
  notPersisted?: boolean
  dbBlocked?: boolean
  dbChanged?: boolean
  /** The database was deleted while the app was open (site data cleared). */
  dbDeleted?: boolean
  /** A new version of the app has downloaded and waits for a Reload. */
  updateReady?: boolean
  /** Set when a Budget setup save moved Charity purchases to Miscellaneous (0009 §6). */
  charityMoved?: string
}

const DELETED_HELP = t('deleted_help')
const DELETED_ANNOUNCE = `${t('err_cleared_title')}. ${DELETED_HELP}`

const UPDATE_HELP = t('update_help')

/** App-wide messages about storage and data health. */
export function Notices({ state, onDismissPersist, onDismissInfo, onReload }: {
  state: NoticeState
  onDismissPersist: () => void
  onDismissInfo: () => void
  onReload: () => void
}) {
  useAnnounce([
    state.dbChanged && `${t('err_updated_title')}. ${t('err_updated_body')}`,
    state.dbDeleted && DELETED_ANNOUNCE,
    state.dbBlocked && `${t('err_blocked_title')}. ${t('err_blocked_body')}`,
    state.loadError && `${t('err_load_title')}. ${state.loadError}`,
    !!state.skipped && `${t('skipped_title')}.`,
    state.notPersisted && t('may_clear_short'),
    state.updateReady && UPDATE_HELP,
    state.charityMoved,
  ].filter(Boolean).join(' '))
  return (
    <>
      {state.dbChanged && (
        <div className="banner">
          <h2 className="banner-title">{t('err_updated_title')}</h2>
          <p>{t('err_updated_body')}</p>
        </div>
      )}
      {state.dbDeleted && (
        <div className="banner">
          <h2 className="banner-title">{t('err_cleared_title')}</h2>
          <p>{DELETED_HELP}</p>
        </div>
      )}
      {state.dbBlocked && (
        <div className="banner">
          <h2 className="banner-title">{t('err_blocked_title')}</h2>
          <p>{t('err_blocked_body')}</p>
        </div>
      )}
      {state.loadError && (
        <div className="banner">
          <h2 className="banner-title">{t('err_load_title')}</h2>
          <p>{state.loadError}</p>
        </div>
      )}
      {state.updateReady && (
        <div className="banner banner-info">
          <h2 className="banner-title">{t('ready_title')}</h2>
          <p>{t('ready_body')}</p>
          <div className="actions"><Button type="button" onClick={onReload}>{t('reload')}</Button></div>
        </div>
      )}
      {!!state.skipped && (
        <div className="banner banner-warn">
          <h2 className="banner-title">{t('skipped_title')}</h2>
          <p>{t('skipped_body', state.skipped)}</p>
        </div>
      )}
      {state.charityMoved && (
        <div className="banner banner-info">
          <h2 className="banner-title">{t('charity_moved_title')}</h2>
          <p>{state.charityMoved}</p>
          <div className="actions"><Button type="button" className="secondary" onClick={onDismissInfo}>{t('got_it')}</Button></div>
        </div>
      )}
      {state.notPersisted && (
        <div className="banner banner-warn">
          <h2 className="banner-title">{t('may_clear_title')}</h2>
          <p>{t('may_clear_body')}</p>
          <div className="actions"><Button type="button" className="secondary" onClick={onDismissPersist}>{t('got_it')}</Button></div>
        </div>
      )}
    </>
  )
}
