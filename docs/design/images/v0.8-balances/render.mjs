// Renders balances.html (the Paid from, reconcile row, Preferences and Balances mockups) at 380px.
// Run from the project root: node docs/design/images/v0.8-balances/render.mjs
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
const dir = dirname(fileURLToPath(import.meta.url))
const root = resolve(dir, '../../../..')
const shell = 'tools/browsers/chrome-headless-shell-linux64/chrome-headless-shell'
const chrome = [process.env.CHROME_PATH, resolve(root, shell), resolve(root, '../..', shell)].find(p => p && existsSync(p))
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--allow-file-access-from-files'] })
const page = await browser.newPage()
await page.setViewport({ width: 380, height: 640 })
for (const key of ['form-toggle', 'day', 'month', 'annual', 'preferences', 'balances']) {
  await page.goto(`file://${resolve(dir, 'balances.html')}?key=${key}`)
  await page.screenshot({ path: resolve(dir, `${key}-380.png`), fullPage: true })
}
await browser.close()
