import { note, t } from '../i18n'
import { Dialog } from './ui'
import type { Updates } from '../updates/updates'

/** Opens on the first open after an update: what changed since the last open, and new known issues. */
export function UpdatePopup({ updates, version, onClose }: { updates: Updates, version: string, onClose: () => void }) {
  const many = updates.releases.length > 1
  return (
    <Dialog id="update-popup" title={t('whats_new')} className="update-popup" closeButton onClose={onClose}>
      <p className="update-sub">{t('version_n', version)}</p>
      {updates.releases.map(r => (
        <div key={r.version}>
          <h3>{many ? t('changes_in', r.version) : t('changes')}</h3>
          <ul className="update-list">{r.changes.map(c => <li key={c}>{note(c)}</li>)}</ul>
        </div>
      ))}
      {updates.knownIssues.length > 0 && (
        <div className="update-issues">
          <h3>{t('known_issues')}</h3>
          <ul className="update-list">{updates.knownIssues.map(i => <li key={i.id}>{note(i.text)}</li>)}</ul>
        </div>
      )}
    </Dialog>
  )
}
