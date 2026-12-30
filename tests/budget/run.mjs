// Budget calculation tests: `npm run test:budget`. Pure modules only, so no database or browser.
import { createServer } from 'vite'

const root = new URL('../..', import.meta.url).pathname
const verbose = process.argv.includes('--verbose') // quiet by default: only FAIL lines and the total
let pass = 0, fail = 0
const check = (ok, msg) => { if (ok) pass++; else fail++; if (!ok || verbose) console.log(ok ? 'PASS' : 'FAIL', msg) }

const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
try {
  await (await server.ssrLoadModule('/tests/budget/reconcile-checks.ts')).run(check)
} catch (e) {
  check(false, `harness error: ${e?.stack ?? e}`)
} finally {
  await server.close()
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
