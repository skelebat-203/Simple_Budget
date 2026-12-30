// Screenshots the built app with each restyle option at 380px wide: npm run build, then node {this file}
import { existsSync, readFileSync } from 'node:fs'
import { dirname, extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../../..')
const dist = resolve(root, 'dist')
const SHELL = 'tools/browsers/chrome-headless-shell-linux64/chrome-headless-shell'
const chrome = [process.env.CHROME_PATH, resolve(root, SHELL), resolve(root, '../..', SHELL)].find(p => p && existsSync(p))
const ORIGIN = 'http://localhost/'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }
const sleep = ms => new Promise(r => setTimeout(r, ms))
const css = name => readFileSync(resolve(here, name), 'utf8')
// node render.mjs        first round; node render.mjs v2  second round
const V = process.argv[2] ? `-${process.argv[2]}` : ''
const OPTIONS = { now: '', a: css(`option-a${V}.css`), b: css(`option-a${V}.css`) + css('option-b.css') }
if (V === '-v5') { OPTIONS.now = css('option-a-v4.css'); delete OPTIONS.b }

const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 380, height: 780 })
await page.setRequestInterception(true)
page.on('request', req => {
  const url = new URL(req.url())
  // The heading font from the project's dependencies, served as if the app bundled it.
  if (url.pathname === '/fraunces.woff2') return req.respond({ contentType: 'font/woff2', body: readFileSync(resolve(root, 'node_modules/@fontsource/fraunces/files/fraunces-latin-600-italic.woff2')) })
  const file = resolve(dist, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
  if (url.origin + '/' !== ORIGIN || !file.startsWith(dist) || !existsSync(file)) return req.abort()
  req.respond({ contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) })
})
await page.goto(ORIGIN, { waitUntil: 'networkidle0' })
// Invented example data, straight into the app's local database.
await page.evaluate(() => new Promise((res, rej) => {
  const open = indexedDB.open('simple-budget')
  open.onerror = () => rej(open.error)
  open.onsuccess = () => {
    const tx = open.result.transaction(['settings', 'categories', 'budgetItems'].filter(n => open.result.objectStoreNames.contains(n)), 'readwrite')
    const settings = tx.objectStore('settings').getAll()
    settings.onsuccess = () => { for (const s of settings.result) tx.objectStore('settings').put({ ...s, onboarded: true, defaultRange: 'month' }) }
    const cats = tx.objectStore('categories').getAll()
    cats.onsuccess = () => {
      const all = cats.result
      const kids = new Set(all.map(c => c.parentId))
      const leaf = name => all.find(c => c.name === name && !kids.has(c.id))
      const d = new Date()
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const data = [['Pay', 2400, 2400], ['Rent', 1100, 1100], ['Groceries', 400, 86.4], ['Gas', 120, 38], ['Internet', 60, 60], ['Emergency', 150, 150]]
      let n = 0
      for (const [name, estimate, amount] of data) {
        const c = leaf(name)
        if (!c) continue
        tx.objectStore('categories').put({ ...c, estimate, frequency: 'month', selected: true })
        tx.objectStore('budgetItems').add({ uid: crypto.randomUUID(), categoryId: c.id, amount, date: day, createdAt: Date.now() + n, updatedAt: Date.now() + n++ })
      }
    }
    tx.oncomplete = () => { open.result.close(); res() }
    tx.onerror = () => rej(tx.error)
  }
}))

const shots = {}
for (const scheme of ['light', 'dark']) {
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }])
  for (const [option, style] of Object.entries(OPTIONS)) {
    if (option === 'now' && scheme === 'dark' && V !== '-v5') continue // the app has no dark theme today
    for (const tab of ['Add purchase', 'Budget']) {
      await page.reload({ waitUntil: 'networkidle0' })
      // Close the "What's new" popup if it opened.
      await page.keyboard.press('Escape')
      if (style) await page.addStyleTag({ content: style })
      // Dismiss the storage notice, then pick the screen from the narrow view's Screens menu.
      const click = (selector, text) => page.evaluate((sel, t) => [...document.querySelectorAll(sel)].find(e => e.textContent.trim().startsWith(t))?.click(), selector, text)
      await click('button', 'Got it')
      await click('button', 'Screens')
      await sleep(100)
      await click('[role^=menuitem]', tab)
      await sleep(300)
      shots[`${scheme} ${option} ${tab}`] = await page.screenshot({ encoding: 'base64' })
    }
  }
}
if (V === '-v4') for (const k of Object.keys(shots)) if (k.includes(' b ')) delete shots[k]
const NAMES = { now: 'Today', a: `A${V.replace('-', ' ')}: light touch`, b: `B${V.replace('-', ' ')}: closer to Wyrcan` }
for (const scheme of ['light', 'dark']) {
  if (V === '-v5') Object.assign(NAMES, { now: 'A v4', a: 'A v5' })
  const cols = Object.keys(NAMES).filter(o => shots[`${scheme} ${o} Budget`])
  const sheet = await browser.newPage()
  await sheet.setViewport({ width: cols.length * 396 + 16, height: 1640 })
  await sheet.setContent(`<body style="margin:0;padding:8px;display:flex;gap:16px;background:#888;font:700 20px system-ui">${cols.map(o =>
    `<div style="width:380px"><div style="color:#000;height:32px">${NAMES[o]}</div>${['Add purchase', 'Budget'].map(t => `<img style="display:block;width:380px;margin-bottom:16px" src="data:image/png;base64,${shots[`${scheme} ${o} ${t}`]}">`).join('')}</div>`).join('')}</body>`)
  await sheet.screenshot({ path: resolve(here, `restyle-${scheme}${V}.png`), fullPage: true })
  await sheet.close()
}
await browser.close()
