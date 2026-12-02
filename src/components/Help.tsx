import { useState } from 'react'
import { Button, Dialog, Toggle } from './ui'
import { Accordion } from './ui/Accordion'
import { UPDATES, compareVersions } from '../updates/updates'

/** How many of the latest releases "What's new" lists (0020 §2). */
const WHATS_NEW_COUNT = 3

type Topic = 'how' | 'devices'
const TOPIC_NAME = 'Help topic'
const TOPIC_OPTIONS: { value: Topic; label: string }[] = [
  { value: 'how', label: 'How to use' },
  { value: 'devices', label: 'Two devices' },
]

// Reading level: grade 10 or lower (digital_accessibility.md).
const HOW_TITLE = 'How to use Simple Budget'
const HOW_STEPS: { lead: string; text: string }[] = [
  { lead: 'Add purchase.', text: 'Use this tab each time you spend money. Pick an item, type the amount and save.' },
  { lead: 'Budget.', text: 'See your totals by Day, Week, Month or Annual, next to your estimates.' },
  { lead: 'Fix a record.', text: 'Press Update on a row to change an amount or date, or to move it to another item.' },
  { lead: 'Save a copy.', text: 'Your budget lives only in this browser. Back it up often, or sync it.' },
  { lead: 'Sync.', text: 'Keep your budget in a Google Sheet. At the top of this screen, press Backup and import. Then find the Sync section.' },
]
const DEVICES_TITLE = 'Use one budget on two devices'
const DEVICES_STEPS = [
  'On the first device, open Backup and import. Under Sync, sign in with Google and create a sheet. Write down its passcode.',
  'In Google Drive, share that sheet with the other person’s Google account.',
  'On the other device, sign in, choose Link a sheet, pick the shared sheet and type the passcode.',
]
const DEVICES_WARNING = 'Never share your Google password.'

/**
 * Help dialog (0020; the "?" button): how to use the app, how to sync two devices, the latest releases,
 * and buttons for Backup and import and for Advanced options (Budget setup).
 * The setup wizard no longer opens from here; it shows only on first launch.
 */
export function Help({ onClose, onBackup, onAdvanced }: { onClose: () => void; onBackup: () => void; onAdvanced: () => void }) {
  const [topic, setTopic] = useState<Topic>('how')
  const [newOpen, setNewOpen] = useState(false)
  const releases = [...UPDATES.releases].sort((a, b) => compareVersions(b.version, a.version)).slice(0, WHATS_NEW_COUNT)
  const summary = releases.length ? `Latest: ${releases[0].version} · ${releases.length} release${releases.length === 1 ? '' : 's'}` : undefined

  return (
    <Dialog id="help-dialog" title="Help" onClose={onClose} className="help-dialog" closeButton>
      <div className="help-actions">
        <Button type="button" id="help-backup" onClick={onBackup}>Backup and import</Button>
        <Button type="button" className="secondary" id="help-advanced" onClick={onAdvanced}>Advanced options</Button>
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
      <Accordion id="help-new" title="What’s new" summary={summary} open={newOpen} onToggle={() => setNewOpen(o => !o)}>
        {releases.map(r => (
          <div key={r.version}>
            <h4>Changes in {r.version}</h4>
            <ul className="update-list">{r.changes.map(c => <li key={c}>{c}</li>)}</ul>
          </div>
        ))}
      </Accordion>
    </Dialog>
  )
}
