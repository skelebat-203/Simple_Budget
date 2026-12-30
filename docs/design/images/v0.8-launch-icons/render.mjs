// Draws the four launch icon options as one sheet: node render.mjs
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const here = dirname(fileURLToPath(import.meta.url))
const chrome = process.env.CHROME_PATH ?? resolve(here, '../../../../tools/browsers/chrome-headless-shell-linux64/chrome-headless-shell')
if (!existsSync(chrome)) throw new Error('Set CHROME_PATH')
const OPTIONS = [['a-three-bars', 'A: Three bars'], ['b-envelope', 'B: Envelope'], ['c-wallet', 'C: Wallet'], ['d-coin-check', 'D: Coin check']]
const SIZES = [[160, '22%'], [96, '50%'], [48, '22%']]
const src = n => `data:image/svg+xml;base64,${readFileSync(resolve(here, `option-${n}.svg`)).toString('base64')}`
const html = `<body style="margin:0;padding:16px;font:16px system-ui;background:#fff">${OPTIONS.map(([n, label]) =>
  `<p style="margin:12px 0 6px;font-weight:700">${label}</p><div style="display:flex;gap:20px;align-items:center">${SIZES.map(([s, r]) => `<img src="${src(n)}" width="${s}" height="${s}" style="border-radius:${r};border:1px solid #e5e7eb">`).join('')}</div>`).join('')}</body>`
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 380, height: 400, deviceScaleFactor: 2 })
await page.setContent(html)
await page.screenshot({ path: resolve(here, 'icon-options-380.png'), fullPage: true })
await browser.close()
