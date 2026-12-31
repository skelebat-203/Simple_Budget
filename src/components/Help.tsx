import { note, t } from '../i18n'
import { useState } from 'react'
import { Button, Dialog, Toggle } from './ui'
import { Accordion } from './ui/Accordion'
import { UPDATES, compareVersions } from '../updates/updates'

/** How many of the latest releases "What's new" lists (0020 §2). */
const WHATS_NEW_COUNT = 3

type Topic = 'how' | 'devices'
const TOPIC_NAME = t('help_topic')
const TOPIC_OPTIONS: { value: Topic; label: string }[] = [
  { value: 'how', label: t('help_how') },
  { value: 'devices', label: t('help_devices') },
]

// Reading level: grade 10 or lower (digital_accessibility.md).
const HOW_TITLE = t('how_title')
const HOW_STEPS: { lead: string; text: string }[] = [
  { lead: t('how_add_lead'), text: t('how_add') },
  { lead: t('how_budget_lead'), text: t('how_budget') },
  { lead: t('how_fix_lead'), text: t('how_fix') },
  { lead: t('how_copy_lead'), text: t('how_copy') },
  { lead: t('how_sync_lead'), text: t('how_sync') },
]
const DEVICES_TITLE = t('devices_title')
const DEVICES_STEPS = [
  t('devices_1'), t('devices_2'), t('devices_3'),
]
const DEVICES_WARNING = t('devices_warning')

/**
 * Help dialog (0020; the "?" button): how to use the app, how to sync two devices, the latest releases,
 * and buttons for Backup and import and for Advanced options (Budget setup).
 * The setup wizard no longer opens from here; it shows only on first launch.
 */
export function Help({ onClose, onBackup, onAdvanced }: { onClose: () => void; onBackup: () => void; onAdvanced: () => void }) {
  const [topic, setTopic] = useState<Topic>('how')
  const [newOpen, setNewOpen] = useState(false)
  const releases = [...UPDATES.releases].sort((a, b) => compareVersions(b.version, a.version)).slice(0, WHATS_NEW_COUNT)
  const summary = releases.length ? t(releases.length === 1 ? 'latest_one' : 'latest_many', releases[0].version, releases.length) : undefined

  return (
    <Dialog id="help-dialog" title={t('help')} onClose={onClose} className="help-dialog" closeButton>
      <div className="help-actions">
        <Button type="button" id="help-backup" onClick={onBackup}>{t('backup_import')}</Button>
        <Button type="button" className="secondary" id="help-advanced" onClick={onAdvanced}>{t('advanced_options')}</Button>
      </div>
      <Toggle above name={TOPIC_NAME} options={TOPIC_OPTIONS} value={topic} onChange={setTopic} />
      {topic === 'how' ? (
        <section className="help-topic" aria-labelledby="help-how-title">
          <h3 id="help-how-title">{HOW_TITLE}</h3>
          <ol className="help-steps">
            {HOW_STEPS.map(s => <li key={s.lead}><strong>{s.lead}</strong> {s.text}</li>)}
          </ol>
        </section>
      ) : (
        <section className="help-topic" aria-labelledby="help-devices-title">
          <h3 id="help-devices-title">{DEVICES_TITLE}</h3>
          <ol className="help-steps">
            {DEVICES_STEPS.map(s => <li key={s}>{s}</li>)}
          </ol>
          <p className="help">{DEVICES_WARNING}</p>
        </section>
      )}
      <Accordion id="help-new" title={t('whats_new')} summary={summary} open={newOpen} onToggle={() => setNewOpen(o => !o)}>
        {releases.map(r => (
          <div key={r.version}>
            <h4>{t('changes_in', r.version)}</h4>
            <ul className="update-list">{r.changes.map(c => <li key={c}>{note(c)}</li>)}</ul>
          </div>
        ))}
      </Accordion>
    </Dialog>
  )
}
