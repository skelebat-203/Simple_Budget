// Renders each .frame of the two v0.8 mockups at 375px (one PNG per frame, named by its caption letter).
// Run: PROJECT_ROOT={main checkout, for node_modules and tools/} node docs/design/images/v0.8-import-ux/render.mjs
// (From a worktree, PROJECT_ROOT is needed because node_modules and tools/ are git-ignored.)
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = dirname(fileURLToPath(import.meta.url))
const here = resolve(dir, '../../../..')
const root = process.env.PROJECT_ROOT ?? here
const puppeteer = createRequire(resolve(root, 'package.json'))('puppeteer-core')
const chrome = process.env.CHROME_PATH ?? resolve(root, 'tools/browsers/chrome-headless-shell-linux64/chrome-headless-shell')
const SHOTS = [
  { html: 'docs/design/images/v0.8-import-ux/import-review.html', out: 'docs/design/images/v0.8-import-ux' },
  { html: 'docs/design/images/v0.8-annual-rolling/annual-rolling.html', out: 'docs/design/images/v0.8-annual-rolling' },
]
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--allow-file-access-from-files'] })
const page = await browser.newPage()
await page.setViewport({ width: 2200, height: 1200 })
for (const s of SHOTS) {
  await page.goto(`file://${resolve(here, s.html)}`)
  for (const f of await page.$$('.frames > div')) {
    const letter = (await f.$eval('.cap', e => e.textContent.trim().split(' ')[0])).toLowerCase()
    await f.screenshot({ path: resolve(here, s.out, `${letter}.png`) })
  }
}
await browser.close()
