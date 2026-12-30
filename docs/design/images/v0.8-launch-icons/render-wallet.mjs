// Draws the wallet icon in Wyrcan Design System colours: node render-wallet.mjs
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const here = dirname(fileURLToPath(import.meta.url))
const chrome = process.env.CHROME_PATH ?? resolve(here, '../../../../tools/browsers/chrome-headless-shell-linux64/chrome-headless-shell')
if (!existsSync(chrome)) throw new Error('Set CHROME_PATH')
const OPTIONS = [['wallet-1-night', 'Wallet 1: Night'], ['wallet-2-violet', 'Wallet 2: Violet'], ['wallet-3-light', 'Wallet 3: Light']]
const SIZES = [[160, '22%'], [96, '50%'], [48, '22%']]
const src = n => `data:image/svg+xml;base64,${readFileSync(resolve(here, `${n}.svg`)).toString('base64')}`
const html = `<body style="margin:0;padding:16px;font:16px system-ui;background:#fff">${OPTIONS.map(([n, label]) =>
  `<p style="margin:12px 0 6px;font-weight:700">${label}</p><div style="display:flex;gap:20px;align-items:center">${SIZES.map(([s, r]) => `<img src="${src(n)}" width="${s}" height="${s}" style="border-radius:${r};border:1px solid #e5e7eb">`).join('')}</div>`).join('')}</body>`
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 380, height: 400, deviceScaleFactor: 2 })
await page.setContent(html)
await page.screenshot({ path: resolve(here, 'wallet-wyrcan-380.png'), fullPage: true })
await browser.close()
