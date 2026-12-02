// Dialog focus harness (v0.7 step 1): opens each dialog in headless Chromium and checks
// focus start, Tab trap, Escape, focus return and stacked dialogs.
// Run: npm run build, then npm run test:dialogs. See README.md.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const PORT = 4173
const URL = `http://127.0.0.1:${PORT}/`
const SHELL_PATH = 'tools/browsers/chrome-headless-shell-linux64/chrome-headless-shell'
const WIDTH = 1280
const NARROW = 375
const SMALLEST = 320
/** --space-control: the margin on every side of a control (components.md). */
const CONTROL_MARGIN = 5
const HEIGHT = 900
/** A window just over the 481px where sticky headers turn off, so the page scrolls past the table. */
const SHORT_ENOUGH = 500
const SETTLE_MS = 150
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

/** CHROME_PATH, else the project's tools folder (a worktree finds the main checkout's, two levels up). */
const chrome = [process.env.CHROME_PATH, resolve(root, SHELL_PATH), resolve(root, '../..', SHELL_PATH)].find(p => p && existsSync(p))
if (!chrome) { console.error(`No browser: set CHROME_PATH or install chrome-headless-shell at ${SHELL_PATH}`); process.exit(2) }

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore' })
const sleep = ms => new Promise(r => setTimeout(r, ms))
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL)).ok) break } catch { /* not up yet */ }
  await sleep(200)
}

const verbose = process.argv.includes('--verbose') // quiet by default: only FAIL lines and the total
let passed = 0, failed = 0
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; if (!ok || verbose) console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${detail}`}`) }

const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox'], defaultViewport: { width: WIDTH, height: HEIGHT } })
const page = await browser.newPage()
const settle = () => sleep(SETTLE_MS)

/** Open dialogs' ids, bottom to top. */
const openIds = () => page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id))
/** Is focus inside the dialog with this id? And is it the dialog itself? */
const focusIn = id => page.evaluate(i => { const d = document.getElementById(i); const a = document.activeElement; return { inside: !!d && d.contains(a), self: a === d } }, id)
const activeId = () => page.evaluate(() => document.activeElement?.id ?? '')
const press = async (key, shift = false) => { if (shift) await page.keyboard.down('Shift'); await page.keyboard.press(key); if (shift) await page.keyboard.up('Shift'); await settle() }
const clickId = async id => { await page.click(`[id="${id}"]`); await settle() }
/** Budget setup's budget table starts closed (0019 §10): open it before a check reaches into the table. */
const openSetupTable = async () => { if (await page.evaluate(() => document.getElementById('setup-table')?.getAttribute('aria-expanded') !== 'true')) await clickId('setup-table') }
/** Backup and import, and Advanced options (Budget setup), are buttons in the Help dialog (0020). */
const openBackup = async () => { await clickId('help-button'); await clickId('help-backup') }
const openAdvanced = async () => { await clickId('help-button'); await clickId('help-advanced') }
/** The wizard shows only on first launch (0020 §1): mark the stored settings "not set up" and reload (no purchases yet, so it opens). */
const firstLaunch = async () => {
  await page.evaluate(() => new Promise((res, rej) => {
    const open = indexedDB.open('simple-budget')
    open.onerror = () => rej(open.error)
    open.onsuccess = () => {
      const tx = open.result.transaction('settings', 'readwrite'); const store = tx.objectStore('settings')
      const all = store.getAll()
      all.onsuccess = () => { for (const s of all.result) store.put({ ...s, onboarded: false }) }
      tx.oncomplete = () => { open.result.close(); res() }
      tx.onerror = () => rej(tx.error)
    }
  }))
  await page.reload({ waitUntil: 'networkidle0' }); await settle()
}

/** The checks every dialog gets: focus on open, Tab and Shift+Tab stay inside, Escape closes it and focus returns to the opener. */
async function standard(name, id, openerId, { returns = true, selfFocus = true } = {}) {
  check(`${name}: opens`, (await openIds()).at(-1) === id, JSON.stringify(await openIds()))
  const f = await focusIn(id)
  check(`${name}: focus starts ${selfFocus ? 'on the dialog' : 'inside the dialog'}`, selfFocus ? f.self : f.inside, JSON.stringify(f))
  let stayed = true
  for (let i = 0; i < 40; i++) { await press('Tab'); if (!(await focusIn(id)).inside) { stayed = false; break } }
  check(`${name}: Tab stays inside`, stayed)
  await press('Tab', true)
  check(`${name}: Shift+Tab stays inside`, (await focusIn(id)).inside)
  await press('Escape')
  check(`${name}: Escape closes it`, !(await openIds()).includes(id), JSON.stringify(await openIds()))
  if (returns && openerId) check(`${name}: focus returns to the opener`, (await activeId()) === openerId, `active: ${await activeId()}`)
}

/** A small messy month sheet: an unknown top-level row, new Incidentals items, an error cell and a text cell. */
const REVIEW_CSV = ['Sep,,,,09/03 - 09/09,,09/10 - 09/16,,Monthly,', ',,,,Est.,Act.,Est.,Act.,Est,Act.',
  'Pet sitting,,,,,$30.00,,,,', 'Expenses,,,,,,,,,', ',Incidentals,,,,,,,,', ',,Apple pie,,,$5.00,,#REF!,,', ',,Cofee Shops,,,$3.00,,abc,,', ',,GEN. SELF CARE,,,$7.00,,,,'].join('\n')

async function reviewChecks() {
  const dir = mkdtempSync(join(tmpdir(), 'review-'))
  const file = join(dir, 'review-test.csv')
  writeFileSync(file, REVIEW_CSV)
  await openBackup()
  const input = await page.$('#import-file')
  await input.uploadFile(file)
  await sleep(SETTLE_MS * 4)
  check('Import review: opens after a file is chosen', (await openIds()).at(-1) === 'import-review', JSON.stringify(await openIds()))
  const secs = () => page.evaluate(() => [...document.querySelectorAll('#import-review .review-sec[id]:not(.review-sub)')].map(d => `${d.id}:${d.open ? 'open' : 'closed'}`))
  const s0 = await secs()
  check('Import review: every part is an expander; only Rows and where they go starts open',
    ['review-cleaned', 'review-checks', 'review-cells', 'review-sheets', 'review-year', 'review-existing', 'review-rows'].every(id => s0.some(x => x.startsWith(id))) && s0.filter(x => x.endsWith(':open')).join() === 'review-rows:open', s0.join(' '))
  const importBtn = () => page.evaluateHandle(() => [...document.querySelectorAll('#import-review .dialog-actions button')].find(b => b.textContent.trim() === 'Import'))
  const disabled = () => page.evaluate(() => [...document.querySelectorAll('#import-review .dialog-actions button')].find(b => b.textContent.trim() === 'Import')?.getAttribute('aria-disabled') === 'true')
  check('Import review: Import waits while a row needs a place', await disabled())
  await (await importBtn()).click(); await settle()
  const pet = 'item-petsitting-goes'
  check('Import review: Import moves focus to the row that needs a place and marks it invalid', (await activeId()) === pet
    && await page.evaluate(id => document.getElementById(id)?.getAttribute('aria-invalid') === 'true' && !!document.getElementById('item-petsitting-error'), pet), await activeId())
  // Goes to: Expenses itself is a choice (a new row directly under it).
  await page.keyboard.type('Expenses'); await settle()
  await press('ArrowDown'); await press('Enter')
  check('Import review: choosing Expenses places the row; Import is ready', !(await disabled())
    && await page.evaluate(() => document.querySelector('#item-petsitting .tag')?.textContent === 'You chose' && document.getElementById('item-petsitting-goes')?.value === 'Expenses › Pet sitting'),
    await page.evaluate(() => document.getElementById('item-petsitting-goes')?.value))
  // Items sit in groups by how the app placed them; only Needs a place starts open, and a choice doesn't move an item.
  const groups = () => page.evaluate(() => [...document.querySelectorAll('#review-rows .review-sub[id^=review-group-]')].map(d => `${d.id.slice(13)}:${d.open ? 'open' : 'closed'}:${d.querySelectorAll('.item-card').length}`).join(' '))
  check('Import review: items are grouped as Needs a place, Matched and New; the placed row stays in its group', (await groups()) === 'need:open:1 match:closed:2 new:closed:1', await groups())
  await page.evaluate(() => { for (const id of ['review-group-match', 'review-group-new']) document.querySelector(`#${id} > summary`).click() }); await settle()
  check('Import review: the summary lists the amounts per top-level row, not one sum', await page.evaluate(() => [...document.querySelectorAll('#review-summary .review-amounts li')].map(l => l.textContent).join('|')) === 'Expenses $45.00',
    await page.evaluate(() => document.querySelector('#review-summary')?.textContent))
  // A typed row with a typed category and its Parent.
  const apple = 'item-expenses_incidentals_applepie'
  await page.focus(`#${apple}-goes`)
  await page.evaluate(id => { const el = document.getElementById(id); el.select() }, `${apple}-goes`)
  await page.keyboard.type('Desserts'); await settle()
  check('Import review: typed text that names nothing offers to add it', await page.evaluate(id => [...document.querySelectorAll(`#${id}-goes-listbox [role=option]`)].some(o => o.textContent === 'Add “Desserts” as a new row'), apple))
  await press('ArrowDown'); await press('Enter'); await settle()
  check('Import review: adding a row moves focus to its Category', (await activeId()) === `${apple}-category`, await activeId())
  await page.keyboard.type('Sweets'); await settle()
  await press('ArrowDown'); await press('Enter'); await settle()
  check('Import review: a typed category asks for its Parent', (await activeId()) === `${apple}-parent`, await activeId())
  const expensesValue = await page.evaluate(id => [...document.getElementById(id).options].find(o => o.textContent === 'Expenses')?.value, `${apple}-parent`)
  await page.select(`#${apple}-parent`, expensesValue); await settle()
  check('Import review: the new row goes to Expenses › Sweets › Desserts', await page.evaluate(id => document.getElementById(`${id}-goes`)?.value === 'Expenses › Sweets › Desserts', apple),
    await page.evaluate(id => document.getElementById(`${id}-goes`)?.value, apple))
  await page.focus('#item-expenses_incidentals_cofeeshops-goes'); await settle()
  check('Import review: the typed row appears in every other Goes to list', await page.evaluate(() => [...document.querySelectorAll('#item-expenses_incidentals_cofeeshops-goes-listbox [role=option]')].some(o => o.textContent === 'Sweets › Desserts (new)')))
  await press('Escape')
  check('Import review: the close spelling is chosen and marked', await page.evaluate(() => document.getElementById('item-expenses_incidentals_cofeeshops-goes')?.value === 'Expenses › Incidentals › Coffee Shops'
    && [...document.querySelectorAll('#item-expenses_incidentals_cofeeshops .tag')].map(t => t.textContent).join() === 'Close spelling'))
  // The cells list, sorted, with reasons.
  await page.evaluate(() => { document.querySelector('#review-cells > summary').click() }); await settle()
  check('Import review: cells not imported, sorted by cell, with the reason', await page.evaluate(() => [...document.querySelectorAll('#review-cells li')].map(l => l.textContent).join('|')) === 'review-test!H6 - Error value|review-test!H7 - Not an amount',
    await page.evaluate(() => [...document.querySelectorAll('#review-cells li')].map(l => l.textContent).join('|')))
  // By sheet: one select per item, "Same as all sheets" first.
  await page.click('#review-rows .toggle-option:nth-child(2)'); await settle()
  check('Import review: By sheet lists each sheet with a select per item', await page.evaluate(() => document.querySelectorAll('#review-rows .review-sub').length === 1 && document.querySelectorAll('#review-rows .review-sub select').length >= 3))
  await page.click('#review-rows .toggle-option:nth-child(1)'); await settle()
  // Narrow screen: nothing wider than the dialog.
  await page.setViewport({ width: NARROW, height: HEIGHT }); await settle()
  check('Import review: no sideways scroll at 375px', await page.evaluate(() => { const d = document.getElementById('import-review'); return d.scrollWidth <= d.clientWidth }),
    await page.evaluate(() => { const d = document.getElementById('import-review'); return `${d.scrollWidth} > ${d.clientWidth}` }))
  if (process.env.REVIEW_SHOTS) await page.screenshot({ path: join(process.env.REVIEW_SHOTS, 'review-375.png'), fullPage: true })
  await page.setViewport({ width: SMALLEST, height: HEIGHT }); await settle()
  await page.evaluate(() => { document.querySelector('#review-sheets > summary').click() }); await settle()
  const small = await page.evaluate(() => {
    const d = document.getElementById('import-review'), r = d.getBoundingClientRect()
    const over = [...d.querySelectorAll('#review-sheets .sheet-card, #review-sheets select, #review-rows .item-card')].filter(el => el.getBoundingClientRect().right > r.right + 0.5).length
    return { fill: Math.round(r.width) === window.innerWidth && Math.round(r.height) === window.innerHeight, sideways: d.scrollWidth > d.clientWidth, over, pageScroll: getComputedStyle(document.documentElement).overflow }
  })
  const show = await page.evaluate(() => { const t = document.querySelector('#review-rows .review-view .toggle')?.getBoundingClientRect(), b = document.querySelector('#review-rows > .review-sec-body')?.getBoundingClientRect(); return t && b ? { t: Math.round(t.width), b: Math.round(b.width) } : null })
  check('Import review at 320px: the Show toggle is full width (less its control margin)', !!show && show.t + 2 * CONTROL_MARGIN === show.b, JSON.stringify(show))
  check('Import review at 320px: fills the screen, nothing sticks out, no sideways scroll, the page behind does not scroll',
    small.fill && !small.sideways && small.over === 0 && small.pageScroll === 'hidden', JSON.stringify(small))
  if (process.env.REVIEW_SHOTS) await page.screenshot({ path: join(process.env.REVIEW_SHOTS, 'review-320.png') })
  await page.setViewport({ width: WIDTH, height: HEIGHT }); await settle()
  if (process.env.REVIEW_SHOTS) await page.screenshot({ path: join(process.env.REVIEW_SHOTS, 'review-1280.png'), fullPage: true })
  await standard('Import review', 'import-review', 'import-file', { returns: false, selfFocus: false }) // focus is on a field after the steps above
  check('Import review: Escape goes back to the file control', (await activeId()) === 'import-file', await activeId())
  await press('Escape')
}

/**
 * Table controls (digital_accessibility.md, Tables; v0.7 group B audit): every interactive control inside a
 * visible data table has a name unique in that table and an aria-describedby that includes its row header's id
 * (a row with no header of its own, such as Budget setup's Create row, points at a row header in the same table).
 */
async function tableRules(label) {
  const r = await page.evaluate(() => {
    const textOf = id => document.getElementById(id)?.textContent.trim() ?? ''
    const nameOf = el => {
      const by = el.getAttribute('aria-labelledby')
      if (by) return by.split(/\s+/).map(textOf).join(' ')
      if (el.getAttribute('aria-label')) return el.getAttribute('aria-label')
      const lab = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('label')
      return (lab ?? el).textContent.replace(/\s+/g, ' ').trim()
    }
    const out = { tables: 0, controls: 0, noKey: [], dupes: [] }
    for (const t of document.querySelectorAll('table')) {
      if (!t.getClientRects().length) continue
      out.tables++
      const seen = new Map()
      for (const el of t.querySelectorAll('button, input, select, textarea, a[href], [role=menuitem]')) {
        if (!el.getClientRects().length) continue
        out.controls++
        const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
        const own = el.closest('tr')?.querySelector('th[scope=row]')
        const ok = own ? ids.includes(own.id) && !!own.id : ids.some(i => document.getElementById(i)?.matches('th[scope=row]') && t.contains(document.getElementById(i)))
        if (!ok) out.noKey.push(el.id || nameOf(el))
        const n = nameOf(el)
        if (seen.has(n)) out.dupes.push(n); else seen.set(n, 1)
      }
    }
    return out
  })
  check(`${label}: ${r.controls} table controls in ${r.tables} table(s) are described by their row header`, r.controls > 0 && r.noKey.length === 0, r.noKey.slice(0, 5).join(', '))
  check(`${label}: table control names are unique`, r.dupes.length === 0, r.dupes.slice(0, 5).join(', '))
}

try {
  // Update popup data (0016 §4): every merge to main bumps the version, so the newest release must be for the
  // version in package.json and have changes. A merge with no new entry fails here.
  const readJson = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
  const appVersion = readJson('package.json').version
  const newest = readJson('src/updates/updates.json').releases.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0]
  check(`Update popup data: the newest release is for v${appVersion}, with changes (update src/updates/updates.json)`, newest?.version === appVersion && newest.changes.length > 0, JSON.stringify(newest?.version))

  await page.goto(URL, { waitUntil: 'networkidle0' })
  await settle()

  // First run: the wizard opens by itself.
  check('first load: wizard opens', (await openIds()).includes('onboarding'), JSON.stringify(await openIds()))
  await clickId('onboarding-skip')
  check('first load: Skip closes it', (await openIds()).length === 0)

  // Sync lives in the Backup dialog (2026-11-26), reached from Help (0020): no Sync or Backup button on the screens.
  check('Sync: no Sync button on the screens', await page.evaluate(() => !document.getElementById('sync')))
  check('Tab row: only the Add purchase and Budget tabs, no Backup button', await page.evaluate(() => [...document.querySelectorAll('.tab-row > *')].length === 1 && document.querySelectorAll('.tab-row [role=tab]').length === 2 && ![...document.querySelectorAll('.tab-row button')].some(b => b.textContent.trim() === 'Backup')))
  // Range is a four-option toggle (radio group), not buttons (0019 §6).
  await clickId('tab-budget')
  check('Range: a radio group of Day, Week, Month, Annual', await page.evaluate(() => {
    const g = [...document.querySelectorAll('#tabpanel-budget [role=radiogroup]')].find(r => r.getAttribute('aria-labelledby'))
    return !!g && [...g.querySelectorAll('input[type=radio]')].length === 4 && g.textContent.replace(/\s/g, '') === 'DayWeekMonthAnnual' && !document.querySelector('#tabpanel-budget [aria-pressed]')
  }))
  await clickId('tab-add')

  // The version shows at the top of the app.
  check('Version: shown at the top as vN.N.N', await page.evaluate(() => /^v\d+\.\d+\.\d+$/.test(document.getElementById('app-version')?.textContent ?? '')))
  // Add purchase: Item Search has no help; Amount and Description have info buttons that open a floating note (2026-11-26).
  check('Add purchase: Item Search label, no supporting text', await page.evaluate(() => document.querySelector('label[for=item]')?.textContent.trim().startsWith('Item Search') && !document.getElementById('item-help')))
  const infoState = name => page.evaluate(n => document.querySelector(`#tabpanel-add button[aria-label="${n} help"]`)?.getAttribute('aria-expanded'), name)
  const infoOpen = () => page.evaluate(() => document.querySelectorAll('#tabpanel-add .info-note').length)
  check('Info: closed by default; the text stays in the page for screen readers', (await infoState('Amount')) === 'false' && await page.evaluate(() => !!document.getElementById('amount-help')?.textContent && document.getElementById('amount')?.getAttribute('aria-describedby')?.includes('amount-help')))
  await page.evaluate(() => document.querySelector('#tabpanel-add button[aria-label="Amount help"]').click()); await settle()
  check('Info: the button opens the note', (await infoState('Amount')) === 'true' && (await infoOpen()) === 1)
  await press('Escape')
  check('Info: Escape closes the note only', (await infoState('Amount')) === 'false' && (await infoOpen()) === 0 && (await openIds()).length === 0)
  await page.evaluate(() => document.querySelector('#tabpanel-add button[aria-label="Description help"]').click()); await settle()
  await page.evaluate(() => document.getElementById('amount').focus()); await page.mouse.click(5, 5); await settle()
  check('Info: pressing outside closes the note', (await infoOpen()) === 0)

  // Wizard steps (v0.7 step 3b): sync first, the count follows the path.
  const stepText = () => page.evaluate(() => document.getElementById('onboarding-step')?.textContent ?? '')
  await firstLaunch()
  check('wizard: step 1 is the sync choice', await page.evaluate(() => !!document.getElementById('sync_mode-local')?.matches(':checked')))
  check('wizard: no pay frequency step', await page.evaluate(() => !document.querySelector('[name=pay_frequency]')))
  check('wizard: Step 1 of 2 (Local only)', (await stepText()) === 'Step 1 of 2', await stepText())
  await page.click('label:has(#sync_mode-google)'); await settle()
  check('wizard: Sync with Google shows tabs', await page.evaluate(() => document.querySelectorAll('#onboarding [role=tab]').length === 2 && !!document.querySelector('#onboarding [role=tabpanel]')))
  await page.focus('#wizard-tab-new'); await press('ArrowRight')
  check('wizard: arrow key moves to Existing Budget', (await activeId()) === 'wizard-tab-existing' && await page.evaluate(() => document.getElementById('wizard-tab-existing')?.getAttribute('aria-selected') === 'true'))
  check('wizard: Existing Budget is Step 1 of 1 with Done', (await stepText()) === 'Step 1 of 1' && await page.evaluate(() => !!document.getElementById('onboarding-done')), await stepText())
  await clickId('onboarding-done')
  check('wizard: Done before linking shows an error', await page.evaluate(() => !!document.querySelector('#onboarding .error')))
  await page.click('label:has(#sync_mode-local)'); await settle()
  await clickId('onboarding-next')
  check('wizard: Next goes to Step 2 of 2', (await stepText()) === 'Step 2 of 2', await stepText())
  check('wizard: pay frequency help points to Advanced options', await page.evaluate(() => [...document.querySelectorAll('#onboarding .help')].some(p => p.textContent.includes('Advanced options'))))
  await press('Escape')

  // Wizard step 3 writes only the boxes the user changed, so other rows can't win over another device's edits in a sync (D007).
  const catRows = () => page.evaluate(() => new Promise((res, rej) => {
    const open = indexedDB.open('simple-budget')
    open.onerror = () => rej(open.error)
    open.onsuccess = () => {
      const all = open.result.transaction('categories').objectStore('categories').getAll()
      all.onsuccess = () => { open.result.close(); res(all.result) }
      all.onerror = () => rej(all.error)
    }
  }))
  const rowsBefore = await catRows()
  const hsa = rowsBefore.find(c => c.name === 'HSA') // in Savings, a group that starts open
  await firstLaunch()
  await clickId('onboarding-next')
  await page.evaluate(() => [...document.querySelectorAll('#onboarding .toggle-option')].find(l => l.textContent.trim() === 'Add categories')?.click()); await settle()
  await clickId('onboarding-next')
  await page.evaluate(id => document.querySelector(`#onboarding input[id^="item-"][id$="-${id}"]`)?.click(), hsa.id); await settle()
  await clickId('onboarding-done'); await sleep(500)
  const before = new Map(rowsBefore.map(c => [c.id, JSON.stringify(c)]))
  const rewritten = (await catRows()).filter(c => before.get(c.id) !== JSON.stringify(c))
  check('wizard: Done on step 3 writes only the changed category', !hsa.selected && rewritten.length === 1 && rewritten[0].name === 'HSA' && rewritten[0].selected === true, rewritten.map(c => c.name).join())

  // The wizard opens on first launch (and only then): Escape skips it. At 375px Skip and Next share the row.
  await firstLaunch()
  await page.setViewport({ width: NARROW, height: HEIGHT }); await settle()
  const wizHalves = await page.evaluate(() => { const b = [...document.querySelectorAll('#onboarding .dialog-actions .actions .btn')].map(x => Math.round(x.getBoundingClientRect().width)); const a = document.querySelector('#onboarding .dialog-actions .actions')?.getBoundingClientRect().width ?? 0; return { b, a: Math.round(a) } })
  check('375px: wizard, Skip and Next take half the row each', wizHalves.b.length === 2 && Math.abs(wizHalves.b[0] - wizHalves.b[1]) <= 1 && wizHalves.b[0] * 2 + 20 >= wizHalves.a - 2, JSON.stringify(wizHalves))
  await page.setViewport({ width: WIDTH, height: HEIGHT }); await settle()
  await standard('wizard (first launch)', 'onboarding', '', { selfFocus: false, returns: false }) // the wizard moves focus to its first answer
  check('wizard: Escape skips the first-launch wizard', await page.evaluate(() => !document.getElementById('onboarding')))
  await page.reload({ waitUntil: 'networkidle0' }); await settle()
  check('wizard: it does not open again on the next launch', !(await openIds()).includes('onboarding'), JSON.stringify(await openIds()))

  // Help (0020): the "?" opens it, not the wizard. Backup and import and Advanced options are buttons in it; a Help topic Toggle; What's new.
  await clickId('help-button')
  await standard('Help', 'help-dialog', 'help-button')
  await clickId('help-button')
  const help = await page.evaluate(() => {
    const d = document.getElementById('help-dialog'); const q = s => d?.querySelector(s)
    const buttons = [...d?.querySelectorAll('.help-actions button') ?? []].map(b => b.textContent.trim())
    const acc = q('#help-new')
    return d ? {
      onboarding: !!document.getElementById('onboarding'), title: q('h2')?.textContent, buttons: buttons.join('|'), x: q('.dialog-close')?.getAttribute('aria-label'),
      topics: [...d.querySelectorAll('[role=radiogroup] input[type=radio]')].map(r => r.parentElement.textContent.trim()).join('|'),
      steps: d.querySelectorAll('.help-steps li').length, accOpen: acc?.getAttribute('aria-expanded'), accSum: q('#help-new .acc-sum')?.textContent ?? '',
    } : null
  })
  check('Help: the ? opens the Help dialog, not the wizard', !!help && !help.onboarding && help.title === 'Help' && help.x === 'Close', JSON.stringify(help))
  check('Help: buttons Backup and import, then Advanced options, above the topic Toggle', !!help && help.buttons === 'Backup and import|Advanced options', JSON.stringify(help))
  check('Help: a Help topic Toggle of How to use and Two devices; How to use shows five steps', !!help && help.topics === 'How to use|Two devices' && help.steps === 5, JSON.stringify(help))
  check('Help: What’s new starts closed and says the latest release', !!help && help.accOpen === 'false' && /^Latest: \d+\.\d+\.\d+ · \d+ releases?$/.test(help.accSum), JSON.stringify(help))
  await page.evaluate(() => [...document.querySelectorAll('#help-dialog .toggle-option')].find(l => l.textContent.trim() === 'Two devices')?.querySelector('input')?.click()); await settle()
  check('Help: Two devices shows its steps and the password warning', await page.evaluate(() => document.querySelectorAll('#help-dialog .help-steps li').length === 3 && /Never share your Google password/.test(document.getElementById('help-dialog').textContent)))
  await clickId('help-new')
  check('Help: What’s new opens to the latest releases, newest first (at most 3)', await page.evaluate(() => {
    const h = [...document.querySelectorAll('#help-new-panel h4')].map(x => x.textContent.replace('Changes in ', '')); const n = h.length
    return document.getElementById('help-new')?.getAttribute('aria-expanded') === 'true' && n >= 1 && n <= 3 && h.every((v, i) => i === 0 || v.localeCompare(h[i - 1], undefined, { numeric: true }) < 0)
  }))
  await press('Escape')

  // Backup (from Help). Focus returns to the "?" button, which opened Help.
  await openBackup()
  check('Help: Backup and import closes Help and opens the Backup dialog', (await openIds()).join() === 'backup-dialog', JSON.stringify(await openIds()))
  await standard('Backup', 'backup-dialog', 'help-button')
  await openAdvanced()
  check('Help: Advanced options closes Help and opens Budget setup', (await openIds()).join() === 'setup', JSON.stringify(await openIds()))
  await press('Escape')

  // Import takes the app's own .json export: it asks first, and Cancel changes nothing (0019 §1).
  const jsonDir = mkdtempSync(join(tmpdir(), 'restore-'))
  const jsonFile = join(jsonDir, 'backup.json'), badJson = join(jsonDir, 'other.json')
  const stored = await catRows()
  writeFileSync(jsonFile, JSON.stringify({ format: 'simple-budget-backup', version: 1, exportedAt: new Date().toISOString(), categories: stored.map(c => c.name === 'Gifts' ? { ...c, name: 'Presents' } : c), budgetItems: [], settings: [] }))
  writeFileSync(badJson, '{"hello":1}')
  const importJson = async file => { await (await page.$('#import-file')).uploadFile(file); await sleep(SETTLE_MS * 3) }
  const dialogButton = async (dlg, label) => { await page.evaluate((d, l) => [...document.querySelectorAll(`#${d} button`)].find(b => b.textContent.trim() === l)?.click(), dlg, label); await sleep(500) }
  const hasName = async name => (await catRows()).some(c => c.name === name)
  // A reload of the settings (a restore, or each sync) keeps the range being viewed (D008).
  const pickRange = r => page.evaluate(r => [...document.querySelectorAll('#tabpanel-budget .toggle-option')].find(l => l.textContent.trim() === r)?.querySelector('input')?.click(), r)
  await clickId('tab-budget'); await pickRange('Month'); await settle()
  await openBackup()
  check('Backup: one section restores and imports, with one file control', await page.evaluate(() => [...document.querySelectorAll('#backup-dialog h3')].some(h => h.textContent === 'Restore / import existing budget')
    && !document.getElementById('backup-file') && document.querySelectorAll('#backup-dialog input[type=file]').length === 1))
  await importJson(badJson)
  check('Import .json: a file that is not a backup is refused', (await page.evaluate(() => document.getElementById('import-message')?.textContent ?? '')).startsWith('Invalid: File is not a Simple Budget backup'))
  await importJson(jsonFile)
  check('Import .json: asks before replacing anything', await page.evaluate(() => !!document.querySelector('#backup-dialog .banner-warn')) && !(await hasName('Presents')))
  await dialogButton('backup-dialog', 'Cancel')
  check('Import .json: Cancel changes nothing; focus goes to the file control', !(await hasName('Presents')) && (await activeId()) === 'import-file', await activeId())
  await importJson(jsonFile)
  await dialogButton('backup-dialog', 'Replace my data')
  check('Import .json: Replace my data restores the file', (await hasName('Presents')) && !(await hasName('Gifts')) && await page.evaluate(() => !!document.querySelector('#backup-dialog .banner-success')))
  await press('Escape')
  check('Budget: reloading the settings keeps the range being viewed', await page.evaluate(() => document.querySelector('#tabpanel-budget .toggle-option:has(:checked)')?.textContent.trim() === 'Month'))
  await pickRange('Week'); await clickId('tab-add')
  // The same in the wizard, which then closes.
  writeFileSync(jsonFile, JSON.stringify({ format: 'simple-budget-backup', version: 1, exportedAt: new Date().toISOString(), categories: stored, budgetItems: [], settings: [] }))
  await firstLaunch()
  await clickId('onboarding-next')
  await page.evaluate(() => [...document.querySelectorAll('#onboarding .toggle-option')].find(l => l.textContent.trim() === 'Import a file')?.click()); await settle()
  await importJson(jsonFile)
  await dialogButton('onboarding', 'Replace my data')
  check('Wizard: a .json file is restored and the wizard closes', (await hasName('Gifts')) && (await openIds()).length === 0, JSON.stringify(await openIds()))

  // Import review (0017, prototype 0018): sections as expanders, a row that needs a place, rows typed in the review, the cells list.
  await reviewChecks()

  // Budget setup, through Help's Advanced options.
  await openAdvanced()
  check('Budget setup: opens from Help', (await openIds()).at(-1) === 'setup', JSON.stringify(await openIds()))
  const footer = await page.evaluate(() => { const r = document.querySelector('#setup .dialog-actions')?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null })
  check('Budget setup: footer visible in the viewport', !!footer && footer.top >= 0 && footer.bottom <= HEIGHT, JSON.stringify(footer))
  const named = await page.evaluate(() => document.getElementById('setup')?.getAttribute('aria-labelledby') === 'setup-title' && !!document.getElementById('setup-title'))
  check('Budget setup: named by its heading', named)
  await standard('Budget setup', 'setup', '', { returns: false })
  // Accordion sections (0019 §10): all open except the budget table, which says how many items are selected.
  await openAdvanced()
  const sectionState = await page.evaluate(() => Object.fromEntries(['table', 'dates', 'annual', 'extras', 'preview'].map(k => {
    const b = document.getElementById(`setup-${k}`); const p = document.getElementById(`setup-${k}-panel`)
    return [k, { expanded: b?.getAttribute('aria-expanded'), hidden: p?.hidden, named: p?.getAttribute('aria-labelledby') === `setup-${k}`, heading: b?.parentElement?.tagName }]
  })))
  check('Budget setup: every section is open except the budget table', Object.entries(sectionState).every(([k, s]) => s.expanded === String(k !== 'table') && s.hidden === (k === 'table') && s.named && s.heading === 'H3'), JSON.stringify(sectionState))
  check('Budget setup: the page behind it does not scroll (the dialog is the one vertical scroll)', await page.evaluate(() => getComputedStyle(document.documentElement).overflowY === 'hidden'))
  check('Budget setup: the closed budget table shows how many items are selected', /^\d+ items? selected$/.test(await page.evaluate(() => document.querySelector('#setup-table .acc-sum')?.textContent ?? '')))
  // SETUP_SHOTS={folder} saves the dialog at 380, 320 and 1280px, as it opens (table closed) in a window tall enough to show all of it.
  if (process.env.SETUP_SHOTS) {
    for (const width of [380, 320, 1280]) { await page.setViewport({ width, height: 3000 }); await settle(); await page.screenshot({ path: join(process.env.SETUP_SHOTS, `setup-${width}.png`) }) }
    await page.setViewport({ width: WIDTH, height: HEIGHT }); await settle()
  }
  await openSetupTable()
  check('Budget setup: the budget table button opens the table',await page.evaluate(() => { const t = document.querySelector('#setup .setup-table')?.getBoundingClientRect(); return !!t && t.height > 0 }))
  await clickId('setup-table')
  check('Budget setup: the budget table button closes the table again', await page.evaluate(() => document.getElementById('setup-table-panel')?.hidden === true))
  // An error in the table opens the closed table: Save focuses the field, and so does the banner link after the table was closed by hand.
  await openSetupTable()
  await page.click('#setup input[id^=estimate-]'); await page.keyboard.type('abc'); await settle()
  await clickId('setup-table')
  await page.evaluate(() => [...document.querySelectorAll('#setup .dialog-actions button')].find(b => b.textContent.trim() === 'Save')?.click()); await sleep(500)
  const focusedField = () => page.evaluate(() => document.activeElement?.id ?? '')
  check('Budget setup: Save with an error opens the closed table and focuses the field', (await page.evaluate(() => document.getElementById('setup-table')?.getAttribute('aria-expanded'))) === 'true' && (await focusedField()).startsWith('estimate-'), await focusedField())
  await clickId('setup-table')
  await page.evaluate(() => document.querySelector('#setup .banner a')?.click()); await sleep(300)
  check('Budget setup: an error link opens a table closed by hand and focuses the field', (await page.evaluate(() => document.getElementById('setup-table')?.getAttribute('aria-expanded'))) === 'true' && (await focusedField()).startsWith('estimate-'), await focusedField())
  await press('Escape')
  await openAdvanced()
  // Table controls, with each category's Create row open so its fields are checked too.
  await openSetupTable()
  await page.evaluate(() => document.querySelectorAll('#setup button[id^=create-][id$=-add]').forEach(b => b.click())); await settle()
  await tableRules('Budget setup')
  await press('Escape')

  // Seed a row: add a Groceries purchase, then show the Week table.
  await clickId('tab-add')
  await page.click('#item')
  await page.keyboard.type('Groc')
  await settle()
  await press('ArrowDown')
  await press('Enter')
  await page.click('#amount')
  await page.keyboard.type('12.50')
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Save')?.click())
  await sleep(500)
  // Two Incidentals › Miscellaneous purchases with descriptions for the Misc. Breakdown (0014).
  for (const desc of ['Car wash', 'Stamps', 'coffee shops']) {
    await page.click('#item'); await page.keyboard.type('Misc'); await settle()
    await press('ArrowDown'); await press('Enter') // the first Miscellaneous offered is Incidentals'
    await page.click('#amount'); await page.keyboard.type('4')
    await page.click('#description'); await page.keyboard.type(desc)
    await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Save')?.click())
    await sleep(500)
  }

  /** The id of the Update button of the row named `label` in `scope`. */
  const updateBtn = (scope, label) => page.evaluate((sc, l) => document.querySelector(`${sc} button[aria-label="Update ${l}"]`)?.id ?? '', scope, label)
  const said = () => page.evaluate(() => document.getElementById('live-region')?.textContent ?? '')

  // Day table under Add purchase (v0.7 step 15d): an Update button on each purchase, no other controls.
  await tableRules('Day table (Add purchase)')
  const dayButtons = await page.evaluate(() => [...document.querySelectorAll('#tabpanel-add .day-table tbody button')].map(b => b.textContent.trim()))
  check('Day table: only Update buttons', dayButtons.length === 4 && dayButtons.every(t => t === 'Update'), dayButtons.join())
  const dayUpdate = await page.evaluate(() => document.querySelector('#tabpanel-add .day-table tbody button')?.id ?? '')
  await clickId(dayUpdate)
  const dayDlg = (await openIds()).at(-1)
  check('Day Update: opens the purchase form with Delete', !!dayDlg && await page.evaluate(i => !!document.querySelector(`#${CSS.escape(i)} #${CSS.escape(i)}-item`) && [...document.querySelectorAll(`#${CSS.escape(i)} button`)].some(b => b.textContent.trim() === 'Delete'), dayDlg))
  await standard('Day Update', dayDlg, dayUpdate)
  await clickId(dayUpdate)
  await page.focus(`#${dayDlg}-amount`); await page.keyboard.type('1'); await press('Enter')
  check('Day Update: Enter in a field does not close or save the window', (await openIds()).at(-1) === dayDlg, JSON.stringify(await openIds()))
  await press('Escape')

  await clickId('tab-budget')
  const range = async r => { await page.evaluate(r => [...document.querySelectorAll('#tabpanel-budget [role=radiogroup] .toggle-option')].find(l => l.textContent.trim() === r)?.querySelector('input')?.click(), r); await settle() }
  check('Budget: Day, Week, Month and Annual views', (await page.evaluate(() => [...document.querySelectorAll('#tabpanel-budget [role=radiogroup] .toggle-option')].map(l => l.textContent.trim()))).join() === 'Day,Week,Month,Annual')
  await range('Annual')
  await tableRules('Annual and Misc. Breakdown tables')
  // Details (0019 §6): each button opens its own period one range closer, and focus goes to the table heading.
  const details = () => page.evaluate(() => [...document.querySelectorAll('#tabpanel-budget tfoot button')].map(b => ({ id: b.id, name: b.getAttribute('aria-label') })))
  const heading = () => page.evaluate(() => document.getElementById('budget-caption')?.textContent ?? '')
  const year = await heading()
  const months = await details()
  const wrong = []
  for (const m of months) {
    await clickId(m.id)
    if (`Details for ${await heading()}` !== `${m.name} ${year}` || (await activeId()) !== 'budget-caption') wrong.push(`${m.name}: ${await heading()}, focus ${await activeId()}`)
    await range('Annual')
  }
  check('Annual: 12 Details buttons, each opens its own month with focus on the heading', months.length === 12 && wrong.length === 0, wrong.join(' | '))
  await range('Month')
  await tableRules('Month table')
  const weeks = await details()
  const weekHead = weeks[0]?.name.replace('Details for ', '').split(' to ')[0]
  await clickId(weeks[0].id)
  check('Month: a Details button per week opens that week', weeks.length >= 4 && (await heading()).startsWith(`Week of ${weekHead}`) && (await activeId()) === 'budget-caption', `${weekHead}: ${await heading()}`)
  await tableRules('Week table')
  const days = await details()
  const dayName = days[0]?.name.replace('Details for ', '')
  await clickId(days[0].id)
  check('Week: 7 Details buttons, each opens its day', days.length === 7 && (await heading()).startsWith(dayName) && (await activeId()) === 'budget-caption', `${dayName}: ${await heading()}`)
  check('Day: no Details buttons', (await details()).length === 0)
  await page.reload({ waitUntil: 'networkidle0' }); await settle() // back to today
  // Day view: today's purchases, with no id shared with the table under Add purchase.
  await clickId('tab-budget')
  await range('Day')
  await tableRules('Day view')
  const dayView = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map(e => e.id)
    return { updates: document.querySelectorAll('#tabpanel-budget .day-table tbody button').length, notes: [...document.querySelectorAll('#tabpanel-budget .row-description')].map(e => e.textContent).join(), dupes: ids.filter((x, i) => ids.indexOf(x) !== i) }
  })
  check('Day view: each purchase with its description and an Update button', dayView.updates === 4 && ['Car wash', 'Stamps', 'coffee shops'].every(t => dayView.notes.includes(t)), JSON.stringify(dayView))
  check('Day view: no id is used twice on the page', dayView.dupes.length === 0, dayView.dupes.slice(0, 5).join())
  const viewUpdate = await page.evaluate(() => document.querySelector('#tabpanel-budget .day-table tbody button')?.id ?? '')
  await clickId(viewUpdate)
  await standard('Day view Update', (await openIds()).at(-1), viewUpdate)
  check('Range: the name is above the toggle at 1280px', await page.evaluate(() => { const n = document.querySelector('#tabpanel-budget .toggle-four .toggle-name')?.getBoundingClientRect(), t = document.querySelector('#tabpanel-budget .toggle-four .toggle')?.getBoundingClientRect(); return !!n && !!t && n.bottom <= t.top + 1 && Math.abs(n.left - t.left) < 12 }))
  check('Day view: the date buttons name the day', await page.evaluate(() => !!document.querySelector('#tabpanel-budget [aria-label="Previous day"]') && !!document.querySelector('#tabpanel-budget [aria-label="Next day"]')))
  // Phones: four options from 380px, a drop-down below; the Day table fits.
  const phone = async width => {
    await page.setViewport({ width, height: HEIGHT }); await settle()
    return page.evaluate(() => {
      const p = document.getElementById('tabpanel-budget'), shown = el => !!el && el.getClientRects().length > 0, box = p.querySelector('.table-box')
      const options = [...p.querySelectorAll('.toggle-option')]
      return { pill: shown(p.querySelector('.toggle')), select: shown(p.querySelector('.toggle-select')), value: p.querySelector('.toggle-select')?.value,
        cut: options.some(o => o.scrollWidth > o.clientWidth), table: box.scrollWidth <= box.clientWidth, page: document.documentElement.scrollWidth <= innerWidth }
    })
  }
  const at380 = await phone(380)
  check('380px: the range name is above the buttons', await page.evaluate(() => { const n = document.querySelector('#tabpanel-budget .toggle-four .toggle-name')?.getBoundingClientRect(), t = document.querySelector('#tabpanel-budget .toggle-four .toggle')?.getBoundingClientRect(); return !!n && !!t && n.bottom <= t.top + 1 }))
  check('380px: the range is four buttons that fit; the Day table fits', at380.pill && !at380.select && !at380.cut && at380.table && at380.page, JSON.stringify(at380))
  const at320 = await phone(SMALLEST)
  check('320px: the range is a drop-down; the Day table fits', !at320.pill && at320.select && at320.value === 'day' && at320.table && at320.page, JSON.stringify(at320))
  await page.select('#tabpanel-budget .toggle-select', 'month'); await settle()
  check('320px: the drop-down changes the range', (await details()).length >= 4)
  await page.setViewport({ width: WIDTH, height: HEIGHT }); await settle()
  await clickId('tab-budget')
  await range('Annual')
  check('Annual: no Update buttons, a pencil to rename', await page.evaluate(() => !document.querySelector('#tabpanel-budget .budget-table button[aria-label^="Update "]') && !!document.querySelector('#tabpanel-budget [id^=rename-]')))
  // Frozen Item column (0019 §3): from 380px it stays at the box's left edge while the table scrolls; below that it scrolls away.
  const frozen = async width => {
    await page.setViewport({ width, height: HEIGHT }); await settle()
    return page.evaluate(() => {
      const box = document.querySelector('#tabpanel-budget .table-box'), th = box.querySelector('tbody th.name'), b = box.getBoundingClientRect()
      box.scrollLeft = box.scrollWidth
      return { scrolls: box.scrollWidth > box.clientWidth, left: Math.round(th.getBoundingClientRect().left - b.left) }
    })
  }
  const frozen380 = await frozen(380)
  check('380px: the Item column stays in view while the table scrolls', frozen380.scrolls && frozen380.left >= 0 && frozen380.left <= 2, JSON.stringify(frozen380))
  // A control only partly under the column is scrolled clear of it when it takes focus.
  const clear = await page.evaluate(async () => {
    const box = document.querySelector('#tabpanel-budget .table-box'), col = box.querySelector('thead th:first-child')
    box.scrollLeft = 40
    const button = box.querySelector('[id^="details-"]'); button.focus()
    await new Promise(r => setTimeout(r, 100))
    return { button: Math.round(button.getBoundingClientRect().left), column: Math.round(col.getBoundingClientRect().right) }
  })
  check('380px: a focused control is not hidden behind the Item column', clear.button >= clear.column, JSON.stringify(clear))
  const frozen320 = await frozen(SMALLEST)
  check('320px: the Item column scrolls away with the table', frozen320.scrolls && frozen320.left < 0, JSON.stringify(frozen320))
  // The header row is frozen from 380px too (a page table moves it with a transform, a boxed table with position: sticky).
  const headStuck = async width => {
    await page.setViewport({ width, height: SHORT_ENOUGH }); await settle() // tall enough that the header is not turned off for a short window
    await page.evaluate(() => { const t = document.querySelector('#tabpanel-budget .budget-table'); window.scrollTo(0, t.getBoundingClientRect().top + scrollY + 60) }); await settle()
    return page.evaluate(() => !!document.querySelector('#tabpanel-budget .budget-table thead.stuck'))
  }
  check('380px: the header row stays in view while the page scrolls', await headStuck(380))
  check('320px: the header row scrolls with the page', !(await headStuck(SMALLEST)))
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.setViewport({ width: WIDTH, height: HEIGHT }); await settle()
  // Misc grouping (0019 §8): an Incidentals item bought in 6 months or fewer is counted in the Misc row and listed in the Misc. Breakdown.
  // Two purchases today: a new item, Car wash, and the existing Coffee Shops (written to the database, then the page is reloaded to read them).
  const incidentals = (await catRows()).find(c => c.name === 'Incidentals')
  const coffeeId = (await catRows()).find(c => c.name === 'Coffee Shops').id
  await page.evaluate((parentId, coffee, color) => new Promise((res, rej) => {
    const o = indexedDB.open('simple-budget')
    o.onsuccess = () => {
      const tx = o.result.transaction(['categories', 'budgetItems'], 'readwrite')
      const d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const bought = (categoryId, now) => tx.objectStore('budgetItems').add({ uid: crypto.randomUUID(), categoryId, amount: 4, date, createdAt: now, updatedAt: now })
      const add = tx.objectStore('categories').add({ uid: crypto.randomUUID(), name: 'Car wash', color, parentId, selected: true, updatedAt: Date.now() })
      add.onsuccess = () => { bought(add.result, Date.now()); bought(coffee, Date.now() + 1) }
      tx.oncomplete = () => { o.result.close(); res() }
      tx.onerror = () => rej(tx.error)
    }
  }), incidentals.id, coffeeId, incidentals.color)
  await page.reload({ waitUntil: 'networkidle0' }); await settle()
  await clickId('tab-budget'); await range('Annual')
  const miscNames = () => page.evaluate(() => [...document.querySelectorAll('.misc-table tbody .name-line')].map(t => t.textContent).join())
  const annualRows = () => page.evaluate(() => [...document.querySelectorAll('#tabpanel-budget .budget-table:not(.misc-table) tbody th')].map(t => t.textContent.trim()))
  check('Misc. Breakdown: the items counted in Misc, in alphabetical order, then Miscellaneous', (await miscNames()) === 'Car wash,Coffee Shops,Miscellaneous', await miscNames())
  const grouped = await annualRows()
  check('Annual: items bought in few months are left out; their total is the Misc row', grouped.some(t => /^Misc\b/.test(t)) && !grouped.some(t => /Car wash|Coffee Shops/.test(t)), grouped.join(' | '))
  const totals = await page.evaluate(() => {
    const last = r => Number(r.querySelector('td:nth-last-child(1)')?.textContent.replace(/,/g, '') || 0)
    const misc = [...document.querySelectorAll('#tabpanel-budget .budget-table:not(.misc-table) tbody tr')].find(r => /^Misc\b/.test(r.querySelector('th')?.textContent.trim() ?? ''))
    const parts = [...document.querySelectorAll('.misc-table tbody tr')].map(r => Number(r.querySelector('td:nth-last-child(2)')?.textContent.replace(/,/g, '') || 0))
    return { misc: misc ? last(misc) : null, parts: parts.reduce((a, b) => a + b, 0) }
  })
  check('Misc. Breakdown: the rows add up to the Misc row', totals.misc !== null && totals.misc === totals.parts && totals.misc === 20, JSON.stringify(totals))
  check('Annual: the Misc row has no Rename button', await page.evaluate(() => !document.querySelector('button[aria-label^="Rename Misc"]')))
  check('Misc. Breakdown: Save for future on every row but Miscellaneous', await page.evaluate(() => document.querySelectorAll('.misc-table tbody button').length === 2))
  const save = name => page.evaluate(n => document.querySelector(`.misc-table button[aria-label="Save for future: ${n}"]`)?.click(), name)
  await save('Car wash'); await sleep(500)
  check('Misc. Breakdown: Save for future is announced', /^Saved Car wash for future/.test(await said()), await said())
  check('Misc. Breakdown: the saved item leaves the breakdown', (await miscNames()) === 'Coffee Shops,Miscellaneous', await miscNames())
  check('Annual: the saved item has its own row', (await annualRows()).some(t => /Car wash/.test(t)))

  // Annual table columns (0019 §8): the setting is in Budget setup › Preferences; Rolling shows the 12 months that end with this month.
  const annualHead = () => page.evaluate(() => ({
    caption: document.getElementById('budget-caption')?.textContent ?? '',
    date: document.getElementById('nav_date-button')?.textContent ?? '',
    prev: document.querySelector('#tabpanel-budget nav[aria-label="Date range"] button')?.getAttribute('aria-label') ?? '',
    first: document.querySelector('#tabpanel-budget .budget-table:not(.misc-table) thead th:nth-child(2)')?.textContent.trim() ?? '',
  }))
  const calendarHead = await annualHead()
  check('Annual, Calendar: the year, January first', /^\d{4}$/.test(calendarHead.caption) && calendarHead.caption === calendarHead.date && calendarHead.prev === 'Previous year' && /^Jan/.test(calendarHead.first), JSON.stringify(calendarHead))
  const columnsSetting = async value => {
    await openAdvanced()
    // The name is above the pill at every width (human, 2026-12-01).
    const layout = await page.evaluate(() => { const f = [...document.querySelectorAll('#setup .toggle-field')].find(x => x.querySelector('.toggle-name')?.textContent === 'Annual table columns'); const n = f?.querySelector('.toggle-name').getBoundingClientRect(), t = f?.querySelector('.toggle').getBoundingClientRect(); return n && t ? { name: Math.round(n.bottom), pill: Math.round(t.top) } : null })
    check('Budget setup: the Annual table columns name is above the control', !!layout && layout.name <= layout.pill, JSON.stringify(layout))
    await page.evaluate(v => [...document.querySelectorAll('#setup .toggle-option')].find(l => l.textContent.trim() === v)?.querySelector('input')?.click(), value); await settle()
    await page.evaluate(() => [...document.querySelectorAll('#setup .dialog-actions button')].find(b => b.textContent.trim() === 'Save')?.click()); await sleep(500)
  }
  await columnsSetting('Rolling')
  const rollingHead = await annualHead()
  check('Annual, Rolling: 12 months ending this month, named in the heading and the date button', / to /.test(rollingHead.caption) && /^\d{4}( - \d{4})?$/.test(rollingHead.date) && rollingHead.prev === 'Previous 12 months' && /’\d\d$/.test(rollingHead.first), JSON.stringify(rollingHead))
  const rollingMisc = await miscNames()
  check('Annual, Rolling: the Misc grouping follows the columns shown', rollingMisc === 'Coffee Shops,Miscellaneous', rollingMisc)
  await columnsSetting('Calendar')
  check('Annual, Calendar: the setting changes back', /^\d{4}$/.test((await annualHead()).caption))

  // Misc. Breakdown months (0014 M4): a select in Budget setup › Preferences, default 6.
  const miscMonthsSetting = async value => {
    await openAdvanced()
    const info = await page.evaluate(() => { const s = document.getElementById('misc_months'); const d = document.getElementById('setup')
      // The dialog is the one vertical scroll: no table scrolls inside it.
      const scrollers = [d, ...d.querySelectorAll('*')].filter(e => ['auto', 'scroll'].includes(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).map(e => e.id || e.className)
      return s ? { value: s.value, label: document.querySelector('label[for="misc_months"]')?.textContent ?? '', bold: Number(getComputedStyle(document.querySelector('label[for="misc_months"]')).fontWeight) >= 600, scrollers, described: !!document.getElementById(s.getAttribute('aria-describedby') ?? '') } : null })
    await page.select('#misc_months', String(value))
    await page.evaluate(() => [...document.querySelectorAll('#setup .dialog-actions button')].find(b => b.textContent.trim() === 'Save')?.click()); await sleep(500)
    return info
  }
  const first = await miscMonthsSetting(0)
  check('Budget setup: the Misc. Breakdown months select is labelled in bold, described and starts at 6', first?.value === '6' && /Misc\. Breakdown/.test(first.label) && first.bold && first.described, JSON.stringify(first))
  check('Budget setup: one vertical scroll (the dialog); the tables do not scroll inside it', first?.scrollers.join() === 'setup', JSON.stringify(first?.scrollers))
  check('Misc. Breakdown, 0 months: no item is counted in Misc, only Miscellaneous is listed', (await miscNames()) === 'Miscellaneous' && (await annualRows()).some(t => /Coffee Shops/.test(t)), await miscNames())
  const second = await miscMonthsSetting(6)
  check('Budget setup: the Misc. Breakdown months setting is kept', second?.value === '0', JSON.stringify(second))
  check('Misc. Breakdown, 6 months: Coffee Shops is counted in Misc again', (await miscNames()) === 'Coffee Shops,Miscellaneous', await miscNames())

  await range('Week')
  await tableRules('Week table')
  check('Week: no Up or Down buttons', await page.evaluate(() => ![...document.querySelectorAll('button')].some(b => /^Move .* (up|down)$/.test(b.getAttribute('aria-label') ?? ''))))
  const rowUpdate = await updateBtn('#tabpanel-budget', 'Groceries')
  check('Week table: Groceries row has an Update button', !!rowUpdate)
  check('Week table: no Actions menus and no New purchase', await page.evaluate(() => !document.querySelector('#tabpanel-budget [aria-haspopup=menu]') && ![...document.querySelectorAll('#tabpanel-budget button')].some(b => /New purchase/.test(b.textContent + (b.getAttribute('aria-label') ?? '')))))
  if (rowUpdate) {
    await clickId(rowUpdate)
    const present = ids => page.evaluate(ids => ids.map(i => !!document.getElementById(i)).join(), ids)
    check('Update: opens with Move to, Item Search, the ALL box, Amount and Date', (await openIds()).at(-1) === 'budget-update' && (await present(['budget-update-move_to', 'budget-update-item', 'budget-update-all', 'budget-update-amount', 'budget-update-date'])) === 'true,true,true,true,true')
    check('Update: no Name and no Description', (await present(['budget-update-name', 'budget-update-description'])) === 'false,false')
    check('Update: the top line points to the Day table; Move to and Amount have their help', await page.evaluate(() => document.querySelector('#budget-update .help')?.textContent === 'Change individual records in the Day table.' && document.getElementById('budget-update-move_to-help')?.textContent === 'Changes the location for ALL historic records.' && document.getElementById('budget-update-amount-help')?.textContent === 'This will add or remove from current value, not replace it.'))
    const itemHelp = () => page.evaluate(() => document.getElementById('budget-update-item-help')?.textContent ?? '')
    const helpBefore = await itemHelp()
    await page.evaluate(() => document.getElementById('budget-update-all').click()); await settle()
    check('Update: Item Search help names the period, and says ALL when the box is ticked', /^Moves the records in Week of .* to this item\.$/.test(helpBefore) && (await itemHelp()) === 'Moves ALL records to this item.', `${helpBefore} | ${await itemHelp()}`)
    // Enter in a field does not save or close it (human, 2026-12-01).
    await page.focus('#budget-update-amount'); await page.keyboard.type('1'); await press('Enter')
    check('Update: Enter in a field does not close or save the window', (await openIds()).includes('budget-update') && !/Updated/.test(await said()), JSON.stringify(await openIds()))
    await page.mouse.click(2, 2); await settle()
    check('Update: a click outside the dialog closes it', !(await openIds()).includes('budget-update'), JSON.stringify(await openIds()))

    // Delete is in the Update dialog: a confirmation over the table (Groceries has one purchase, so it may go).
    await clickId(rowUpdate)
    await page.evaluate(() => [...document.querySelectorAll('#budget-update button')].find(b => b.textContent.trim() === 'Delete')?.click()); await settle()
    const confirmId = (await openIds()).at(-1)
    check('confirm: Delete opens a confirmation', confirmId === 'budget-delete', JSON.stringify(await openIds()))
    if (confirmId) {
      const buttons = await page.evaluate(i => [...document.querySelectorAll(`#${CSS.escape(i)} .dialog-actions button`)].map(b => b.textContent.trim()), confirmId)
      check('confirm: buttons are Cancel then Delete', buttons.join() === 'Cancel,Delete', buttons.join())
      check('confirm: described by its message', await page.evaluate(i => { const d = document.getElementById(i); const t = document.getElementById(d.getAttribute('aria-describedby') ?? ''); return !!t && t.textContent.length > 0 }, confirmId))
      await standard('confirm', confirmId, rowUpdate)
    }

    // Update (0019 §4): an amount adds to the total; Item Search moves the records in the week, or renames in place.
    const submitUpdate = async () => { await page.evaluate(() => document.querySelector('#budget-update button[type=submit]')?.click()); await sleep(500) }
    const typeInto = async (sel, text) => { await page.focus(sel); await page.evaluate(q => document.querySelector(q).select(), sel); await page.keyboard.type(text); await settle() }
    const rowNames = () => page.evaluate(() => [...document.querySelectorAll('#tabpanel-budget .budget-table tbody th .name-link')].map(b => b.textContent.trim()))
    const purchases = () => page.evaluate(() => new Promise((res, rej) => { const o = indexedDB.open('simple-budget'); o.onsuccess = () => { const g = o.result.transaction('budgetItems').objectStore('budgetItems').getAll(); g.onsuccess = () => { o.result.close(); res(g.result) }; g.onerror = () => rej(g.error) } }))
    await clickId(rowUpdate)
    await typeInto('#budget-update-amount', '20')
    await submitUpdate()
    check('Update: an amount is added and announced', /^Updated Groceries: added 20\.00 on \d{4}-\d{2}-\d{2}\.$/.test(await said()), await said())
    check('Update: focus returns to the Update button', (await activeId()) === rowUpdate, `active: ${await activeId()}`)
    check('Update: the Week total shows 32.50 (12.50 and 20.00)', await page.evaluate(i => document.getElementById(i)?.closest('tr')?.textContent.includes('32.50') ?? false, rowUpdate))
    // A record from last year, which must not move.
    const groceriesId = (await catRows()).find(c => c.name === 'Groceries').id
    const lastYear = `${new Date().getFullYear() - 1}-01-15`
    await page.evaluate((id, date) => new Promise((res, rej) => { const o = indexedDB.open('simple-budget'); o.onsuccess = () => { const tx = o.result.transaction('budgetItems', 'readwrite'); tx.objectStore('budgetItems').add({ uid: crypto.randomUUID(), categoryId: id, amount: 7, date, createdAt: Date.now(), updatedAt: Date.now() }); tx.oncomplete = () => { o.result.close(); res() }; tx.onerror = () => rej(tx.error) } }), groceriesId, lastYear)
    // A new item, box not ticked: only this week's records move; last year's stay.
    await clickId(rowUpdate)
    await typeInto('#budget-update-item', 'Pasta')
    check('Combobox: with no match the list is not a listbox, and says so', await page.evaluate(() => { const l = document.getElementById('budget-update-item-listbox'); return !!l && !l.getAttribute('role') && /No match/.test(l.textContent) }))
    check('Update: a new item asks for its Category and offers Save for future', await page.evaluate(() => !!document.getElementById('budget-update-category') && !!document.getElementById('budget-update-use_in_future')))
    await typeInto('#budget-update-category', 'Expenses')
    await submitUpdate()
    check('Update: a new item takes the week’s records', /^Updated Groceries: moved its records in Week of .* to the new item Pasta\.$/.test(await said()), await said())
    const pastaId = (await catRows()).find(c => c.name === 'Pasta')?.id
    const afterNew = await purchases()
    check('Update: only the records in the week moved; last year’s stayed on Groceries', !!pastaId && afterNew.filter(i => i.categoryId === pastaId).length === 2 && afterNew.some(i => i.categoryId === groceriesId && i.date === lastYear) && !afterNew.some(i => i.categoryId === groceriesId && i.date !== lastYear), JSON.stringify(afterNew.map(i => [i.categoryId, i.date])))
    const names1 = await rowNames()
    check('Update: the week shows Pasta with 32.50 and no Groceries row', names1.includes('Pasta') && !names1.includes('Groceries') && await page.evaluate(() => [...document.querySelectorAll('#tabpanel-budget .budget-table tbody tr')].find(r => r.querySelector('.name-link')?.textContent.trim() === 'Pasta')?.textContent.includes('32.50') ?? false), names1.join())
    // Box ticked and a new name: the row is renamed in place (same id, records and all).
    await clickId(await updateBtn('#tabpanel-budget', 'Pasta'))
    await page.evaluate(() => document.getElementById('budget-update-all').click())
    await typeInto('#budget-update-item', 'Noodles')
    await typeInto('#budget-update-category', 'Expenses')
    await submitUpdate()
    const after = await catRows()
    check('Update: the box ticked with a new name renames the row in place', (await said()) === 'Updated Pasta: renamed it Noodles.' && after.find(c => c.id === pastaId)?.name === 'Noodles' && !after.some(c => c.name === 'Pasta'), `${await said()} | ${after.filter(c => /Pasta|Noodles/.test(c.name)).map(c => c.name).join()}`)
    // An existing item, box not ticked: the week's records go there.
    await clickId(await updateBtn('#tabpanel-budget', 'Noodles'))
    await typeInto('#budget-update-item', 'Gas')
    await submitUpdate()
    const gasId = (await catRows()).find(c => c.name === 'Gas').id
    check('Update: an existing item takes the week’s records', /^Updated Noodles: moved its records in Week of .* to Gas\.$/.test(await said()) && (await purchases()).filter(i => i.categoryId === gasId).length === 2, await said())
  }
  // Week table: the expand button follows the name, and Show estimates sits at the right of the date row.
  check('Week: Show estimates is off by default', await page.evaluate(() => document.querySelector('#tabpanel-budget .table-heading .check input')?.checked === false))
  check('Week table: the expand button comes after the name', await page.evaluate(() => { const l = document.querySelector('#tabpanel-budget .budget-table .name-line:has(.chevron)'); return !!l && l.querySelector('.name-link')?.compareDocumentPosition(l.querySelector('.chevron')) === Node.DOCUMENT_POSITION_FOLLOWING }))
  check('Budget tables: no caption; each is named by a heading', await page.evaluate(() => [...document.querySelectorAll('table.budget-table')].every(t => !t.querySelector('caption') && (t.getAttribute('aria-labelledby') ?? '').split(' ').some(i => /^H[1-6]$/.test(document.getElementById(i)?.tagName ?? '')))))
  check('Week: Show estimates is in line with the table heading, at the right', await page.evaluate(() => { const h = document.querySelector('#tabpanel-budget .table-heading'); const t = h?.querySelector('.table-title')?.getBoundingClientRect(); const c = h?.querySelector('.check')?.getBoundingClientRect(); return !!t && !!c && Math.abs((t.top + t.bottom) / 2 - (c.top + c.bottom) / 2) < 4 && h.getBoundingClientRect().right - c.right < 40 }))

  // A table dialog: highlight, with New purchase stacked on top of it.
  const nameId = await page.evaluate(() => document.querySelector('button.name-link')?.id ?? '')
  check('Week table: a row name button exists', !!nameId)
  if (nameId) {
    await clickId(nameId)
    const hl = (await openIds()).at(-1)
    check('highlight: opens', !!hl && hl.endsWith('-highlight'), JSON.stringify(await openIds()))
    await tableRules('highlight')
    const actionsBtn = await page.evaluate(h => document.querySelector(`#${CSS.escape(h)} button[aria-label^="Update "]`)?.id ?? '', hl)
    check('highlight: has an Update button in an Actions column', !!actionsBtn && await page.evaluate(h => [...document.querySelectorAll(`#${CSS.escape(h)} thead th`)].at(-1)?.textContent.trim() === 'Actions', hl))
    if (actionsBtn) {
      await clickId(actionsBtn)
      const ids = await openIds()
      check('stacked: a dialog opens over the highlight', ids.length === 2 && ids[0] === hl, JSON.stringify(ids))
      const top = ids.at(-1)
      check('stacked: focus is in the top dialog', (await focusIn(top)).inside)
      await press('Tab')
      await press('Tab', true)
      check('stacked: Tab keeps focus in the top dialog', (await focusIn(top)).inside && !(await focusIn(hl)).self)
      await press('Escape')
      const after = await openIds()
      check('stacked: Escape closes only the top dialog', after.length === 1 && after[0] === hl, JSON.stringify(after))
      check('stacked: focus returns to the Update button', (await activeId()) === actionsBtn, `active: ${await activeId()}`)
    }
    await press('Escape')
    check('highlight: Escape closes it', (await openIds()).length === 0)
    check('highlight: focus returns to the row name', (await activeId()) === nameId, `active: ${await activeId()}`)
  }

  // Move to in the Update dialog (v0.7 step 15d), keyboard only, in the Incidentals highlight (Week).
  const incId = await page.evaluate(() => [...document.querySelectorAll('button.name-link')].find(b => b.textContent.trim() === 'Incidentals')?.id ?? '')
  check('Move: Incidentals row name exists', !!incId)
  if (incId) {
    await page.focus(`[id="${incId}"]`); await press('Enter')
    const hl = (await openIds()).at(-1)
    const q = sel => `#${hl} ${sel}`
    const kids = () => page.evaluate(s => [...document.querySelectorAll(s)].map(t => t.textContent.trim()), q('tbody tr.depth-1 th .name-line > span:first-child'))
    const idOf = label => page.evaluate(s => document.querySelector(s)?.id ?? '', q(`[aria-label="${label}"]`))
    /** Update a row's Move to: open its Update window, choose the place by its label, Save. Returns the dialog's error text. */
    async function moveVia(row, label) {
      // A repeated name is spoken with its parent ("Miscellaneous, Incidentals").
      await clickId(await page.evaluate(s => document.querySelector(s)?.id ?? '', `${q(`[aria-label="Update ${row}"]`)}, ${q(`[aria-label^="Update ${row}, "]`)}`))
      const ok = await page.evaluate(l => { const s = document.getElementById('budget-hl-update-move_to'); const o = [...(s?.options ?? [])].find(x => x.textContent === l); if (o) s.value = o.value; return !!o }, label)
      if (ok) await page.select('#budget-hl-update-move_to', await page.evaluate(() => document.getElementById('budget-hl-update-move_to').value))
      await page.evaluate(() => document.querySelector('#budget-hl-update button[type=submit]')?.click()); await sleep(500)
      const err = await page.evaluate(() => document.querySelector('#budget-hl-update .error')?.textContent ?? '')
      if ((await openIds()).includes('budget-hl-update')) await press('Escape')
      return ok ? err : `no option ${label}`
    }
    check('Move: rows listed alphabetically', (await kids()).join() === [...(await kids())].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })).join(), (await kids()).join())
    // A name a sibling at the destination already uses is refused, and nothing changes.
    const clash = await moveVia('Miscellaneous', 'Expenses › Maintenance')
    check('Move: a name clash is refused with an Invalid message', /^Invalid: Move to “Miscellaneous” already exists in Maintenance/.test(clash), clash)
    check('Move: the refused row stays', (await kids()).includes('Miscellaneous'))
    // An item into another subcategory: it leaves this highlight; focus goes to the highlighted row's Update button.
    await moveVia('Coffee Shops', 'Expenses › Maintenance')
    check('Move: an item moves into another subcategory', !(await kids()).includes('Coffee Shops'), (await kids()).join())
    check('Move: the move is announced', (await said()) === 'Updated Coffee Shops: moved it to Expenses › Maintenance as an item.', await said())
    check('Move: focus goes to the highlighted row’s Update button', (await activeId()) === await idOf('Update Incidentals'), `active: ${await activeId()}`)
    // A subcategory with items can't go inside another subcategory.
    const deep = await moveVia('Incidentals', 'Expenses › Medical')
    check('Move: a subcategory with items is refused', /^Error: Incidentals has \d+ items, so it cannot go inside another subcategory\. Move its items out first\.$/.test(deep), deep)
    // An item moved to a category becomes a subcategory.
    await moveVia('Car wash', 'Expenses')
    check('Move: an item moved to a category becomes a subcategory', (await said()) === 'Updated Car wash: moved it to Expenses as a subcategory.', await said())
    await press('Escape')
    const rowsNow = () => page.evaluate(() => [...document.querySelectorAll('#tabpanel-budget .budget-table:not(.misc-table) tbody tr[aria-level]')]
      .map(r => `${r.getAttribute('aria-level')}:${r.querySelector('th .name-link')?.textContent.trim()}`))
    const tree = await rowsNow()
    const coffee = tree.indexOf('3:Coffee Shops')
    const parentRow = tree.slice(0, coffee).reverse().find(r => r.startsWith('2:'))
    check('Move: the table shows Coffee Shops under Maintenance after the highlight closes', coffee > 0 && parentRow === '2:Maintenance', tree.join(' | '))
    check('Move: the table shows Car wash as a subcategory', tree.includes('2:Car wash'), tree.join(' | '))
    const subs = tree.filter(r => r.startsWith('2:')).map(r => r.slice(2))
    check('Sort: subcategories listed alphabetically', subs.join() === [...subs].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })).join(), subs.join())
    // A row moved into a closed row: the main table opens it, so the row shows after the highlight closes.
    await page.evaluate(() => [...document.querySelectorAll('#tabpanel-budget [id^=expand-]')].find(x => x.closest('tr')?.querySelector('.name-link')?.textContent.trim() === 'Maintenance')?.click()); await settle()
    check('Move: Maintenance closed before the move', !(await rowsNow()).includes('3:Coffee Shops'), (await rowsNow()).join(' | '))
    const carId = await page.evaluate(() => [...document.querySelectorAll('button.name-link')].find(b => b.textContent.trim() === 'Car wash')?.id ?? '')
    await page.focus(`[id="${carId}"]`); await press('Enter')
    await moveVia('Car wash', 'Expenses › Maintenance')
    await press('Escape')
    const opened = await rowsNow()
    check('Move: the destination opens so the moved row shows', opened.includes('3:Car wash') && opened.includes('3:Coffee Shops'), opened.join(' | '))
  }

  // Add purchase (v0.7 step 15d): a subcategory with items saves to its Miscellaneous; a new row can go straight under a category.
  await clickId('tab-add')
  const saveForm = () => page.evaluate(() => [...document.querySelectorAll('#tabpanel-add button')].find(b => b.textContent.trim() === 'Save')?.click())
  const dayRows = () => page.evaluate(() => [...document.querySelectorAll('#tabpanel-add .day-table tbody tr:not(.purchase) th')].map(t => t.textContent.trim()))
  await page.click('#item'); await page.keyboard.type('Insurance'); await settle()
  await page.click('#amount'); await page.keyboard.type('30')
  await saveForm(); await sleep(500)
  check('Add purchase: a subcategory with items saves to a new Miscellaneous under it', /Saved Miscellaneous \(Insurance\): 30\.00/.test(await said()) && (await dayRows()).join().includes('Insurance,Miscellaneous'), `${await said()} | ${(await dayRows()).join()}`)
  await page.click('#item'); await page.keyboard.type('Pet care'); await settle()
  await page.click('#category'); await page.keyboard.type('Expenses'); await settle()
  await page.click('#amount'); await page.keyboard.type('15')
  await saveForm(); await sleep(500)
  const petRow = await page.evaluate(() => [...document.querySelectorAll('#tabpanel-add .day-table tbody tr')].find(r => r.querySelector('th')?.textContent.trim() === 'Pet care')?.className ?? '')
  check('Add purchase: a new row under a category is a subcategory', /depth-1/.test(petRow), `${await said()} | ${petRow}`)

  // Delete items (0019 §5) on Pet care: delete mode clears the boxes and makes the rest wait; Cancel and Escape change nothing; Delete hides the row from the lists.
  await openAdvanced()
  await openSetupTable()
  const box = (verb, name) => `#setup input[aria-label="${verb} ${name}"]`
  const marked = () => page.evaluate(() => document.querySelectorAll('#setup .setup-table input[id^=select-]:checked').length)
  const hasBtn = id => page.evaluate(i => !!document.getElementById(i), id)
  const markedBefore = await marked()
  check('Delete items: the button is above the table', await page.evaluate(() => { const b = document.getElementById('delete-items')?.getBoundingClientRect(); const t = document.querySelector('#setup .setup-table')?.getBoundingClientRect(); return !!b && !!t && b.bottom <= t.top }))
  await clickId('delete-items')
  const waits = await page.evaluate(() => ({
    est: document.querySelector('#setup input[id^=estimate-]')?.getAttribute('aria-disabled'),
    save: [...document.querySelectorAll('#setup .dialog-actions button')].find(b => b.textContent.trim() === 'Save')?.getAttribute('aria-disabled'),
    below: !!document.querySelector('#setup .setup-sections')?.hasAttribute('inert'),
    button: document.getElementById('delete-items')?.getAttribute('aria-disabled'),
    section: document.getElementById('setup-table')?.getAttribute('aria-disabled'),
  }))
  check('Delete items: delete mode clears the boxes and the other controls wait', (await marked()) === 0 && waits.est === 'true' && waits.save === 'true' && waits.below && waits.button === 'true' && waits.section === 'true', JSON.stringify(waits))
  check('Delete items: Cancel and Delete are under the table, with names of their own', await page.evaluate(() => {
    const t = document.querySelector('#setup .setup-table-box')?.getBoundingClientRect(); const c = document.getElementById('delete-cancel'), d = document.getElementById('delete-confirm')
    return !!t && !!c && !!d && c.getBoundingClientRect().top >= t.bottom && d.getBoundingClientRect().top >= t.bottom && c.getAttribute('aria-label') === 'Cancel deleting items' && d.textContent.trim() === 'Delete'
  }))
  await page.click(box('Delete', 'Pet care')); await settle()
  check('Delete items: a box marks the row', (await marked()) === 1, String(await marked()))
  await clickId('delete-cancel')
  check('Delete items: Cancel puts the table back as it was, and focus on the button', (await marked()) === markedBefore && !(await hasBtn('delete-confirm')) && (await activeId()) === 'delete-items', `${await marked()} of ${markedBefore}; ${await activeId()}`)
  await clickId('delete-items'); await press('Escape')
  check('Delete items: Escape ends delete mode and keeps the dialog open', (await openIds()).at(-1) === 'setup' && !(await hasBtn('delete-confirm')), JSON.stringify(await openIds()))
  await clickId('delete-items')
  // Scrolled to the middle first: a click on the table's last rows can land under the sticky footer.
  await page.evaluate(sel => document.querySelector(sel)?.scrollIntoView({ block: 'center' }), box('Delete', 'Pet care'))
  await page.click(box('Delete', 'Pet care')); await settle()
  await clickId('delete-confirm')
  check('Delete items: Delete hides the marked row and says so', !(await page.$(box('Select', 'Pet care'))) && /^Deleted 1 item/.test(await said()), await said())
  await page.evaluate(() => [...document.querySelectorAll('#setup .dialog-actions button')].find(b => b.textContent.trim() === 'Save')?.click()); await sleep(500)
  check('Delete items: Save stores it and closes', !(await openIds()).includes('setup'), JSON.stringify(await openIds()))
  await page.click('#item'); await page.keyboard.type('Pet care'); await settle()
  check('Delete items: the removed row is not offered in Add purchase (typing it asks for a category)', await hasBtn('category'))
  await page.click('#category'); await page.keyboard.type('Expenses'); await settle()
  await page.click('#amount'); await page.keyboard.type('1')
  await saveForm(); await sleep(500)
  await openAdvanced()
  check('Delete items: typing the name again brings the row back, once', (await page.$$(box('Select', 'Pet care'))).length === 1, await said())
  await press('Escape')

  // Phones (375px): the date navigation fills the width; the Update window's buttons share the row.
  await clickId('tab-budget')
  await page.setViewport({ width: NARROW, height: HEIGHT }); await settle()
  const nav = await page.evaluate(() => { const n = document.querySelector('.date-row > nav')?.getBoundingClientRect(); const p = document.getElementById('tabpanel-budget')?.getBoundingClientRect(); return n && p ? { nav: Math.round(n.width), panel: Math.round(p.width) } : null })
  check('375px: date navigation is the full width', !!nav && nav.nav === nav.panel, JSON.stringify(nav))
  const narrowUpdate = await page.evaluate(() => document.querySelector('#tabpanel-budget button[aria-label^="Update "]')?.id ?? '')
  if (narrowUpdate) {
    await page.evaluate(i => document.getElementById(i)?.scrollIntoView({ block: 'center', inline: 'center' }), narrowUpdate)
    await clickId(narrowUpdate)
    const halves = d => page.evaluate(id => { const b = [...document.querySelectorAll(`#${id} .dialog-actions .actions .btn`)].map(x => Math.round(x.getBoundingClientRect().width)); const a = document.querySelector(`#${id} .dialog-actions .actions`)?.getBoundingClientRect().width ?? 0; return { b, a: Math.round(a) } }, d)
    const upHalves = await halves('budget-update')
    check('375px: Update, Cancel and Save take half the row each', upHalves.b.length === 2 && Math.abs(upHalves.b[0] - upHalves.b[1]) <= 1 && upHalves.b[0] * 2 + 20 >= upHalves.a - 2, JSON.stringify(upHalves))
    await press('Escape')
  }
  // Help fills the screen on a phone, with no sideways scroll and the buttons inside it (0020).
  await clickId('help-button')
  const helpFit = await page.evaluate(() => {
    const d = document.getElementById('help-dialog'); const r = d?.getBoundingClientRect()
    return r ? { dialog: Math.round(r.width), screen: innerWidth, sideways: d.scrollWidth > d.clientWidth, outside: [...d.querySelectorAll('button, input')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.left < 0 || b.right > innerWidth) }).length } : null
  })
  check('375px: Help fills the screen with nothing outside it', !!helpFit && helpFit.dialog === helpFit.screen && !helpFit.sideways && helpFit.outside === 0, JSON.stringify(helpFit))
  await press('Escape')
  check('375px: Show estimates wraps under the table heading', await page.evaluate(() => { const t = document.querySelector('#tabpanel-budget .table-title')?.getBoundingClientRect(); const c = document.querySelector('#tabpanel-budget .table-heading .check')?.getBoundingClientRect(); return !!t && !!c && c.top >= t.bottom - 1 }))

  // Update popup (2026-11-26): opens on the first open after an update, once per update (the version is kept per device).
  const reopen = async seen => {
    await page.evaluate(v => { if (v === null) localStorage.removeItem('simple-budget:last-seen-version'); else localStorage.setItem('simple-budget:last-seen-version', v) }, seen)
    await page.reload({ waitUntil: 'networkidle0' }); await settle()
  }
  await reopen('0.0.1')
  check('Update popup: opens after an update', (await openIds()).includes('update-popup'), JSON.stringify(await openIds()))
  const pop = await page.evaluate(() => {
    const d = document.getElementById('update-popup'); const x = d?.querySelector('.dialog-close'); const dr = d?.getBoundingClientRect(); const xr = x?.getBoundingClientRect()
    return d && x && dr && xr ? {
      border: getComputedStyle(d).borderTopWidth, xName: x.getAttribute('aria-label'), xTopRight: xr.top - dr.top < 20 && dr.right - xr.right < 20,
      title: d.querySelector('h2')?.textContent, bullets: d.querySelectorAll('.update-list li').length, issues: d.querySelector('.update-issues h3')?.textContent ?? '',
      xSize: Math.round(xr.width), titleClear: (() => { const h = d.querySelector('h2'); if (!h) return false; const r = document.createRange(); r.selectNodeContents(h); return r.getBoundingClientRect().right <= xr.left + 1 })(),
    } : null
  })
  check('Update popup: 3px border, an X named Close at the top right, bullets and Known Issues', !!pop && pop.border === '3px' && pop.xName === 'Close' && pop.xTopRight && pop.bullets > 0 && pop.issues === (readJson('src/updates/updates.json').knownIssues.length > 0 ? 'Known Issues' : ''), JSON.stringify(pop))
  check('Update popup: the title does not run under the X', !!pop && pop.titleClear, JSON.stringify(pop))
  await standard('Update popup', 'update-popup', '', { returns: false })
  await reopen('0.0.1')
  await page.click('#update-popup .dialog-close'); await settle()
  check('Update popup: the X closes it', !(await openIds()).includes('update-popup'), JSON.stringify(await openIds()))
  await reopen(await page.evaluate(() => localStorage.getItem('simple-budget:last-seen-version')))
  check('Update popup: not shown again for the same version', !(await openIds()).includes('update-popup'), JSON.stringify(await openIds()))
  await reopen(null)
  check('Update popup: an existing user with no stored version sees it once', (await openIds()).includes('update-popup'), JSON.stringify(await openIds()))
  await press('Escape')
} catch (e) {
  console.error(e)
  failed++
} finally {
  await browser.close()
  server.kill()
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
