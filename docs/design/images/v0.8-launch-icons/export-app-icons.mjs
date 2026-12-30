// Writes the installed-app PNG icons (the dark wallet) into a public folder: node export-app-icons.mjs {public folder}
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(process.argv[2])
const chrome = process.env.CHROME_PATH ?? resolve(here, '../../../../tools/browsers/chrome-headless-shell-linux64/chrome-headless-shell')
if (!existsSync(chrome)) throw new Error('Set CHROME_PATH')
const src = `data:image/svg+xml;base64,${readFileSync(resolve(here, 'wallet-1-night.svg')).toString('base64')}`
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox'] })
const page = await browser.newPage()
for (const size of [192, 512]) {
  await page.setViewport({ width: size, height: size })
  await page.setContent(`<body style="margin:0"><img src="${src}" width="${size}" height="${size}" style="display:block">`)
  await page.screenshot({ path: resolve(out, `icon-${size}.png`) })
}
await browser.close()
