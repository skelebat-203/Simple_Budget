// Renders every state in its own 380px frame (sheet.html) into one image.
// Run from the project root: node docs/design/images/v0.8-delete-items/render.mjs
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
await page.setViewport({ width: 816, height: 600 })
await page.goto(`file://${resolve(dir, 'sheet.html')}`, { waitUntil: 'networkidle0' })
await page.screenshot({ path: resolve(dir, 'delete-items-380.png'), fullPage: true })
await browser.close()
