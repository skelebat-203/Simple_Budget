// Renders day-view.html at 380px and 320px, and prints how the four-option Toggle fits at each width
// (also with the WCAG 1.4.12 letter and word spacing a user may set).
// Run from the project root: node docs/design/images/v0.8-day-view/render.mjs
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
for (const width of [380, 320]) {
  await page.setViewport({ width, height: 640 })
  await page.goto(`file://${resolve(dir, 'day-view.html')}`)
  await page.screenshot({ path: resolve(dir, `day-view-${width}.png`), fullPage: true })
  const fit = await page.evaluate(() => {
    const box = document.querySelector('.table-box')
    const table = { box: box.clientWidth, table: box.scrollWidth, page: document.documentElement.scrollWidth }
    document.querySelector('.toggle-row').style.display = 'flex' // measured even where the drop-down replaces it
    const measure = () => [...document.querySelectorAll('.toggle-option')].map(o => {
      o.style.fontWeight = 'bold' // the chosen option is bold
      const cs = getComputedStyle(o)
      return { label: o.textContent.trim(), room: Math.round(o.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), text: Math.ceil(o.querySelector('span').getBoundingClientRect().width) }
    }).map(m => `${m.label} ${m.text}/${m.room}`).join(', ')
    const normal = measure()
    document.querySelector('.toggle').style.cssText += 'letter-spacing:.12em;word-spacing:.16em'
    return { table, normal, spaced: measure() }
  })
  console.log(width, JSON.stringify(fit))
}
await browser.close()
