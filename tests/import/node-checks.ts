// Import checks that need no database (0013 §11): reading, the preview and the safety limits.
// Run with `npm run test:import`.
import { strToU8 } from 'fflate'
import type { Category } from '../../src/storage/db'
import { readImportFile } from '../../src/import'
import { readCsv } from '../../src/import/csv'
import { ImportError, type Workbook } from '../../src/import/grid'
import { buildPlan, type ImportOptions, type ImportPlan } from '../../src/import/plan'
import { detect, sourceRows } from '../../src/import/sheets'
import { LOST_VALUES_TITLE, lostValuesText } from '../../src/components/import/text'
import { dateBounds, expandName } from '../../src/budget/validate'
import { importName, importNameParts, nameKey, nameRank, parseAmount } from '../../src/import/cells'
import { actualFor, buildTree, DEFAULT_CALENDAR, estimateFor, FREQUENCIES, periodsFor, shiftRange, WEEK_MONTHS, type Calendar } from '../../src/budget/tree'
import { groupMisc } from '../../src/budget/miscGroup'
import type { BudgetItem } from '../../src/storage/db'
import { badFiles, formulaFiles, manyNotesXlsx, ods, odsDoc, odsRow, odsStr, odsTable, readTestFile, seededCategories, SHEET_YEAR, TEST_FILES, TODAY, UNKNOWN_TOP_CSV } from './fixtures'

/**
 * Sheet totals that differ from the import because the anonymized sheet itself doesn't add up
 * (its week cells and its Monthly cell disagree). Cents, imported minus the sheet's own row totals.
 */
const KNOWN_SHEET_DIFFS: Record<string, number> = { 'test_xlsx_import_data.xlsx|Feb': 750 }

/**
 * Cells missing from docs/test_sheets/test_ods_import_data.ods, per sheet: the file stores them as empty
 * covered cells (merge leftovers), so their values are gone from the file itself, not misread.
 * Set to {} once the file is replaced by a clean ODS copy of the XLSX workbook; then parity is exact.
 */
const ODS_LOST_CELLS: Record<string, number> = {
  Jan: 95, Feb: 98, Mar: 99, Apr: 95, May: 95, Jun: 96, Jul: 101, Aug: 97, Sep: 102, Oct: 102, Nov: 102, Annual: 29, Subscriptions: 4,
}
/** Empty covered cells the lost-values check finds in the amount area of the ODS test file (Oct finds 101 of its 102 lost cells). */
const ODS_LOST_IN_DATA = 1110
const ODS_LOST_SHEETS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Annual']
/** Many-notes regression file: the old reader took 28 s on this size; the fixed one takes well under a second. */
const MANY_NOTES = 40_000
const MANY_NOTES_ROWS = 5000
const MANY_NOTES_MAX_MS = 5000
const purchaseList = (p: ImportPlan) => p.purchases.map(x => `${x.date} ${x.amount} ${x.description ?? ''}`).join('|')

type Check = (ok: boolean, msg: string) => void

const read = (name: string, bytes: Uint8Array) => readImportFile(new File([bytes as BlobPart], name))
const plan = (wb: Workbook, cats: Category[] = [], opts: ImportOptions = {}): ImportPlan =>
  buildPlan(wb, { categories: cats, purchases: [], today: TODAY }, { year: SHEET_YEAR, ...opts })
const cents = (n: number) => Math.round(n * 100)


/** The Annual table: Calendar and Rolling columns, and the Misc grouping (0019 §8, 0017 rule 10). */
function annualChecks(check: Check) {
  const rolling: Calendar = { ...DEFAULT_CALENDAR, annualColumns: 'rolling' }
  const june = new Date(2026, 5, 15)
  const cal = periodsFor('annual', june, DEFAULT_CALENDAR)
  check(cal.columns[0].from === '2026-01-01' && cal.columns[11].to === '2026-12-31' && cal.title === '2026' && cal.navTitle === '2026', 'Annual, Calendar: January to December of the year')
  const roll = periodsFor('annual', june, rolling)
  check(roll.columns.length === 12 && roll.columns[0].from === '2025-07-01' && roll.columns[11].to === '2026-06-30' && roll.total?.from === '2025-07-01' && roll.total?.to === '2026-06-30', 'Annual, Rolling: the 12 months that end with the month shown')
  check(roll.navTitle === '2025 - 2026' && roll.title.includes('2025') && roll.title.includes('2026') && /’25/.test(roll.columns[0].label) && /’26/.test(roll.columns[11].label), 'Annual, Rolling: the date button names both years and each column has its year')
  const dec = periodsFor('annual', new Date(2026, 11, 1), rolling)
  check(dec.navTitle === '2026' && dec.columns[0].from === '2026-01-01', 'Annual, Rolling: the date button names one year when the 12 months sit in one year')
  const back = periodsFor('annual', shiftRange('annual', june, rolling, -1), rolling), ahead = periodsFor('annual', shiftRange('annual', june, rolling, 1), rolling)
  check(back.columns[11].to === '2025-06-30' && ahead.columns[0].from === '2026-07-01', 'Annual, Rolling: Previous and Next move 12 months')
  check(shiftRange('annual', june, DEFAULT_CALENDAR, -1).getFullYear() === 2025, 'Annual, Calendar: Previous moves one year')

  // Expenses › Incidentals › Miscellaneous, and items bought in 7, 3, 1, 1 (saved for the future) and 8 (2 in the window) months.
  const cats = [
    { id: 1, name: 'Expenses', color: 'orange', parentId: null, order: 1 }, { id: 2, name: 'Incidentals', color: 'x', parentId: 1 }, { id: 3, name: 'Miscellaneous', color: 'x', parentId: 2 },
    { id: 4, name: 'Coffee Shops', color: 'x', parentId: 2 }, { id: 5, name: 'Haircut', color: 'x', parentId: 2 }, { id: 6, name: 'Parking', color: 'x', parentId: 2 },
    { id: 7, name: 'Pet toy', color: 'x', parentId: 2, pinned: true }, { id: 8, name: 'Old habit', color: 'x', parentId: 2 },
  ]
  const roots = buildTree(cats)
  let n = 0
  const buy = (categoryId: number, month: number, amount: number, year = 2026): BudgetItem => ({ id: ++n, categoryId, amount, date: `${year}-${String(month).padStart(2, '0')}-10`, createdAt: n })
  const items = [
    ...[1, 2, 3, 4, 5, 6, 7].map(m => buy(4, m, 10)), ...[1, 3, 5].map(m => buy(5, m, 20)), buy(6, 2, 6.5), buy(7, 4, 15), buy(3, 6, 4),
    buy(8, 1, 1), buy(8, 2, 1), ...[7, 8, 9, 10, 11, 12].map(m => buy(8, m, 1, 2025)),
  ]
  const columns = periodsFor('annual', june, DEFAULT_CALENDAR).columns
  const MISC_MONTHS = DEFAULT_CALENDAR.miscMonths
  const view = groupMisc(roots, items, columns, MISC_MONTHS)
  const incidentals = roots[0].children[0]
  const kids = view?.roots[0].children[0].children.map(c => c.cat.name).join()
  check(view?.rows.map(r => r.cat.name).join() === 'Haircut,Old habit,Parking,Miscellaneous', `Misc grouping: items bought in ${MISC_MONTHS} months or fewer are in the breakdown, the catch-all row is last (${view?.rows.map(r => r.cat.name).join()})`)
  check(kids === 'Coffee Shops,Misc,Pet toy', `Misc grouping: an item in 7 months and a saved item keep their rows; the others leave the table (${kids})`)
  const misc = view?.roots[0].children[0].children.find(c => c.cat.name === 'Misc')
  const total = { from: columns[0].from, to: columns[11].to, label: 'Total', days: 365 }
  check(!!misc?.cat.computed && !!view && Math.round(actualFor(misc, total, view.items) * 100) === Math.round((view.rows.reduce((a, r) => a + r.total, 0)) * 100), 'Misc grouping: the Misc row equals the breakdown rows added up')
  check(!!view && Math.round(actualFor(view.roots[0].children[0], total, view.items) * 100) === Math.round(actualFor(incidentals, total, items) * 100), 'Misc grouping: the Incidentals total does not change')
  check(view?.rows.find(r => r.cat.name === 'Old habit')?.months === 2, 'Misc grouping: only the months in the table count (an item bought in 8 months, 2 of them shown, is grouped)')
  check(view?.rows.find(r => r.catchAll)?.cat.name === 'Miscellaneous' && view.rows.filter(r => r.catchAll).length === 1, 'Misc grouping: purchases saved without an item are one Miscellaneous row')
  const none = groupMisc(buildTree(cats.filter(c => c.id !== 3)), items, columns, MISC_MONTHS)
  check(none === null, 'Misc grouping: no Incidentals › Miscellaneous row, no grouping')
  const names = (months: number) => groupMisc(roots, items, columns, months)?.rows.map(r => r.cat.name).join()
  check(MISC_MONTHS === 6 && names(0) === 'Miscellaneous', `Misc grouping setting: the default is 6, and 0 groups no item (${names(0)})`)
  check(names(2) === 'Old habit,Parking,Miscellaneous' && names(3) === 'Haircut,Old habit,Parking,Miscellaneous', `Misc grouping setting: the limit counts months (${names(2)} | ${names(3)})`)
  check(names(12) === 'Coffee Shops,Haircut,Old habit,Parking,Miscellaneous', `Misc grouping setting: 12 groups every item that is not saved for the future (${names(12)})`)
}

/** Each included sheet's own row totals (Monthly Act., day amounts, annual months) against what the preview imports. */
function sheetTotals(file: string, wb: Workbook, p: ImportPlan, check: Check) {
  wb.sheets.forEach((s, i) => {
    const l = detect(s)
    if (l.kind === 'skipped' || !p.sheets[i].included) return
    // The annual sheet supplies only the months with no month sheet (0017 rule 4).
    const fills = new Set(p.sheets[i].fills ?? [])
    let own = 0
    for (const r of sourceRows(s, l, i).rows) {
      if (r.children.length || r.nameKey === 'netincome' || (l.kind === 'annual' && r.nameKey === 'miscellaneous')) continue
      if (l.kind === 'day') own += r.dayAmount?.amount.kind === 'value' ? cents(r.dayAmount.amount.value) : 0
      else if (l.kind === 'annual') own += r.acts.reduce((t, a, ci) => t + (a.amount.kind === 'value' && fills.has(l.columns[ci].from.month) ? cents(a.amount.value) : 0), 0)
      else own += r.totalAct?.kind === 'value' ? cents(r.totalAct.value) : 0
    }
    const got = p.purchases.filter(x => x.rowKey.startsWith(`${i}:`)).reduce((t, x) => t + cents(x.amount), 0)
    const known = KNOWN_SHEET_DIFFS[`${file}|${s.name.trim()}`] ?? 0
    check(got - own === known, `${file} › ${s.name.trim()} (${l.kind}): imported ${(got / 100).toFixed(2)}, sheet rows ${(own / 100).toFixed(2)}${known ? ' (known sheet difference)' : ''}`)
  })
}

/** Week and Day sheets (v0.7 step 14): dates, marks, descriptions, credits, and the cross-check between sheets (0013 §5). */
async function weekDayChecks(check: Check, seeded: Category[], wbX: Workbook) {
  const weekCsv = await read('test_csv_week.csv', readTestFile('test_csv_week.csv'))
  const dayCsv = await read('test_csv_day.csv', readTestFile('test_csv_day.csv'))
  const week = plan(weekCsv, seeded)
  const day = plan(dayCsv, seeded)
  const pathOf = (p: ImportPlan, x: ImportPlan['purchases'][number]) => p.rows.find(r => r.key === x.rowKey)?.target?.path

  // Week sheet: each Act. cell is a purchase on its own day, with the year from the preview, and none is marked as undated.
  check(week.purchases.length > 0 && week.purchases.every(p => p.date >= `${SHEET_YEAR}-09-10` && p.date <= `${SHEET_YEAR}-09-16`), 'week sheet: every purchase is dated within the sheet’s seven days')
  check(week.summary.undated === 0, 'week sheet: no purchase is marked as undated')
  check(week.purchases.some(p => p.amount < 0), 'week sheet: a negative cell is a negative purchase (a credit)')
  check(week.purchases.every(p => !('minutes' in p)), 'week sheet: purchases have no time')
  check(plan(weekCsv, seeded, { year: 2024 }).purchases.every(p => p.date.startsWith('2024-')), 'week sheet: the year comes from the preview')

  // Day sheet: the date and times come from the file; a row that matches no item becomes a new item under the row above (0017 Q9 d).
  check(day.purchases.length === 5 && day.purchases.every(p => p.date === `${SHEET_YEAR}-09-12` && !p.undated && p.minutes != null), 'day sheet: five purchases on its own date, each with a time and none marked undated')
  check(day.summary.total === 65.49, `day sheet: total is the sheet’s own ${day.summary.total}`)
  const pathAt = (amount: number) => { const x = day.purchases.find(q => q.amount === amount); return x && pathOf(day, x) }
  check(pathAt(12.25) === 'Expenses › Groceries › Bakery' && !day.purchases.find(q => q.amount === 12.25)?.description, 'day sheet: a row that matches no item is a new item under Groceries, with no description')
  check(pathAt(61.5) === 'Expenses › Groceries › Weekly shop' && day.purchases.some(p => p.amount === -32), 'day sheet: Weekly shop is a new item; the negative row is a credit')

  // The sample Week and Day sheets share no row and day, so importing both warns about nothing.
  const both = (dayFix: (csv: string) => string, weekBook: Workbook = weekCsv): Workbook => ({
    format: 'csv',
    sheets: [...weekBook.sheets, ...readSync(dayFix(new TextDecoder().decode(readTestFile('test_csv_day.csv'))))],
  })
  const twice = (p: ImportPlan) => p.rows.filter(r => r.warnings.some(w => w.includes('may count them twice'))).map(r => r.name.replace(/\s*\(.*/, ''))
  check(twice(plan(both(c => c, weekCsv), seeded)).length === 0, 'week and day sheets on different days of one file: no overlap warning')

  // A Day sheet moved onto a day the Week sheet also has: both sheets' rows for the shared items warn; others don't.
  const same = twice(plan(both(c => c.replace('09/12/2023', '09/11/2023')), seeded))
  check(same.length === 2 && same.every(n => n === 'Coffee Shops'),
    `week and day sheets on one day: only the shared row warns, in both sheets (${same.join(', ')})`)
  check(!same.some(n => /Pet Stuff|Shoes|Gas|Eat Food Out/.test(n)), 'rows with nothing on that day in the other sheet do not warn')
  const text = plan(both(c => c.replace('09/12/2023', '09/11/2023')), seeded).rows.flatMap(r => r.warnings).find(w => w.includes('may count them twice')) ?? ''
  check(/^test_csv_(week|day)\.csv also has .+ purchases in these dates\./.test(text), `the warning names the other sheet and the row (“${text}”)`)
  check(twice(plan(both(c => c.replace('09/12/2023', '09/11/2023')), seeded, { excludedSheets: [1] })).length === 0, 'an unticked sheet is not compared')
  check(plan(both(c => c.replace('09/12/2023', '09/11/2023')), seeded).summary.purchases === week.summary.purchases + day.summary.purchases, 'the warning does not remove purchases')

  // A Month sheet's undated purchases stand for their whole week: a Day sheet inside that week warns.
  const sep = wbX.sheets.find(s => /^Sep/i.test(s.name.trim()))!
  const monthDay = twice(plan({ format: 'csv', sheets: [sep, ...readSync(new TextDecoder().decode(readTestFile('test_csv_day.csv')))] }, seeded))
  check(monthDay.length > 0, `a Month sheet and a Day sheet inside one of its weeks warn (${monthDay.join(', ')})`)
}

/** Reads CSV text into its sheets, for building a workbook from parts. */
const readSync = (csv: string) => [readCsv(csv, 'test_csv_day.csv')]

/** Cells of one row, holes as null, for comparing. */
const wbRow = (wb: Workbook, r: number, sheet = 0) => Array.from(wb.sheets[sheet]?.rows[r] ?? [], c => c ?? null)

export async function run(check: Check) {
  const seeded = seededCategories()
  annualChecks(check)

  // Every test file, into an empty and a seeded database.
  const totals = new Map<string, number>()
  for (const f of TEST_FILES) {
    const wb = await read(f, readTestFile(f))
    const runs: [string, Category[]][] = [['empty', []], ['seeded', seeded]]
    for (const [label, cats] of runs) {
      const p = plan(wb, cats)
      // A file that lost cells can't add up to its own total cells.
      if (label === 'seeded' && !(f.endsWith('.ods') && Object.keys(ODS_LOST_CELLS).length)) sheetTotals(f, wb, p, check)
      if (label === 'seeded') totals.set(f, cents(p.summary.total))
      const paths = [...p.newCategories.map(c => c.name), ...cats.map(c => c.name)]
      check(!paths.some(n => /RV Spending|Mom Support/i.test(n)), `${f} (${label}): no RV Spending or Mom Support rows`)
      const misc = p.purchases.filter(x => p.rows.find(r => r.key === x.rowKey)?.target?.path === 'Expenses › Incidentals › Miscellaneous')
      check(misc.every(x => x.description), `${f} (${label}): ${misc.length} Incidentals › Miscellaneous purchases, all described`)
      check(p.unplaced.length === 0, `${f} (${label}): every row has a place`)
    }
  }

  // CSV and XLSX copies of the same sheets give the same result.
  const wbX = await read('test_xlsx_import_data.xlsx', readTestFile('test_xlsx_import_data.xlsx'))
  const wbWD = await read('test_xlsx_week_day.xlsx', readTestFile('test_xlsx_week_day.xlsx'))
  const sheetTotal = (wb: Workbook, name: RegExp) => {
    const i = wb.sheets.findIndex(s => name.test(s.name.trim()))
    const p = plan(wb, seeded, { excludedSheets: wb.sheets.map((_, j) => j).filter(j => j !== i) })
    return `${p.summary.purchases} ${p.summary.total.toFixed(2)}`
  }
  for (const [csv, wb, name] of [['test_csv_4_wk_mn.csv', wbX, /^Sep/i], ['test_csv_5_wk_mn.csv', wbX, /^Oct/i], ['test_csv_week.csv', wbWD, /week/i], ['test_csv_day.csv', wbWD, /day/i]] as const) {
    const fromCsv = plan(await read(csv, readTestFile(csv)), seeded)
    check(`${fromCsv.summary.purchases} ${fromCsv.summary.total.toFixed(2)}` === sheetTotal(wb, name), `${csv} matches its XLSX sheet (${sheetTotal(wb, name)})`)
  }
  await weekDayChecks(check, seeded, wbX)

  // The ODS copy of the XLSX workbook gives the same result, sheet by sheet and as a whole.
  const wbO = await read('test_ods_import_data.ods', readTestFile('test_ods_import_data.ods'))
  check(wbO.format === 'ods' && wbO.sheets.length === wbX.sheets.length, `ODS has ${wbO.sheets.length} sheets, XLSX ${wbX.sheets.length}`)
  const byMonth = (p: ImportPlan) => {
    const m = new Map<string, [number, number]>()
    for (const x of p.purchases) { const k = x.date.slice(0, 7); const v = m.get(k) ?? [0, 0]; m.set(k, [v[0] + 1, v[1] + cents(x.amount)]) }
    return [...m].sort().map(([k, [n, t]]) => `${k}:${n}/${(t / 100).toFixed(2)}`).join(' ')
  }
  const lostTotal = Object.values(ODS_LOST_CELLS).reduce((t, n) => t + n, 0)
  wbX.sheets.forEach((sx, i) => {
    const so = wbO.sheets[i]
    if (!so) return
    // Cell by cell: every cell the ODS file holds equals the XLSX cell; any other difference is a cell the file lost.
    let lost = 0, other = 0
    for (let r = 0; r < Math.max(so.rows.length, sx.rows.length); r++) {
      const a = so.rows[r] ?? [], b = sx.rows[r] ?? []
      for (let c = 0; c < Math.max(a.length, b.length); c++) {
        if (JSON.stringify(a[c] ?? null) === JSON.stringify(b[c] ?? null)) continue
        if (!a[c]) lost++; else other++
      }
    }
    const one = (wb: Workbook) => plan(wb, seeded, { excludedSheets: wb.sheets.map((_, j) => j).filter(j => j !== i) })
    const [px, po] = [one(wbX), one(wbO)]
    const known = ODS_LOST_CELLS[so.name.trim()] ?? 0
    const same = so.name === sx.name && detect(so).kind === detect(sx).kind && other === 0 && lost === known
      && (known > 0 || purchaseList(po) === purchaseList(px))
    check(same, `ODS parity › "${so.name}" (${detect(so).kind}): ${po.summary.purchases} purchases ${po.summary.total.toFixed(2)}; XLSX ${px.summary.purchases} ${px.summary.total.toFixed(2)}${known ? `; ${lost} cells missing from the ODS file (known)` : ''}`)
  })
  for (const [label, cats] of [['empty', []], ['seeded', seeded]] as [string, Category[]][]) {
    const [px, po] = [plan(wbX, cats), plan(wbO, cats)]
    const names = (p: ImportPlan) => p.newCategories.map(c => c.name)
    // While the ODS file has lost cells, rows whose amounts were lost add no category, so only a subset is expected.
    const tree = lostTotal ? names(po).every(n => names(px).includes(n)) : JSON.stringify(names(po)) === JSON.stringify(names(px))
    check(tree && po.unplaced.length === px.unplaced.length && (lostTotal > 0 || byMonth(po) === byMonth(px)), `ODS parity (${label}): ${lostTotal ? 'new categories are a subset of the XLSX ones' : 'the same new categories, per-month counts and totals'} (ODS ${po.summary.purchases} purchases ${po.summary.total.toFixed(2)}, XLSX ${px.summary.purchases} ${px.summary.total.toFixed(2)})`)
    if (label === 'seeded' && process.argv.includes('--verbose')) console.log(`  per month, ODS: ${byMonth(po)}
  per month, XLSX: ${byMonth(px)}`)
  }

  // ODS details: notes, hidden columns, merged headers, trailing blank repeats.
  const odsNotes = await read('notes.ods', ods(odsDoc(odsTable(' Subscriptions ', odsRow(
    '<table:table-cell office:value-type="float" office:value="2"><office:annotation><text:p>paid late</text:p></office:annotation><text:p>2</text:p></table:table-cell>'
    + '<table:table-cell><office:annotation><text:p>empty but noted</text:p></office:annotation></table:table-cell>'
    + '<table:table-cell office:value-type="date" office:date-value="2023-01-05"/><table:table-cell office:value-type="time" office:time-value="PT17H10M00S"/>'
    + '<table:table-cell office:value-type="boolean" office:boolean-value="true"/>' + odsStr('a<text:s text:c="2"/>b')) + odsRow(odsStr('x'))))))
  const r0 = wbRow(odsNotes, 0)
  check(odsNotes.sheets[0].name === ' Subscriptions ' && r0[0]?.v === 2 && r0[0]?.note === 'paid late' && r0[1]?.v === '' && r0[1]?.note === 'empty but noted'
    && r0[2]?.v === '01/05/2023' && r0[3]?.v === '17:10' && r0[4]?.v === 'TRUE' && r0[5]?.v === 'a  b', 'ODS notes, dates, times, booleans and spaces read like XLSX')
  const t0 = performance.now()
  const wide = await read('blank-repeats.ods', ods(odsDoc(odsTable('S', odsRow(odsStr('x') + '<table:table-cell table:number-columns-repeated="16383"/>')
    + '<table:table-row table:number-rows-repeated="1048575"><table:table-cell table:number-columns-repeated="16384"/></table:table-row>'))))
  check(wide.sheets[0].rows.length === 1, `trailing blank ODS repeats are skipped cheaply (${Math.round(performance.now() - t0)} ms)`)
  const xJan = wbX.sheets.findIndex(s => /^Jan/.test(s.name)), oJan = wbO.sheets.findIndex(s => /^Jan/.test(s.name))
  check(xJan >= 0 && JSON.stringify(wbRow(wbX, 0, xJan)) === JSON.stringify(wbRow(wbO, 0, oJan)), 'merged week headers read the same in ODS and XLSX')

  // Default year: the current year (Q1, R11); a day sheet keeps the year in its date.
  const sep = await read('test_csv_4_wk_mn.csv', readTestFile('test_csv_4_wk_mn.csv'))
  const noYear = buildPlan(sep, { categories: seeded, purchases: [], today: TODAY })
  check(noYear.defaultYear === TODAY.getFullYear() && noYear.year === TODAY.getFullYear(), `default year is the current year (${noYear.year})`)
  const day = buildPlan(await read('test_csv_day.csv', readTestFile('test_csv_day.csv')), { categories: seeded, purchases: [], today: TODAY })
  check(day.purchases.every(x => x.date.startsWith(`${SHEET_YEAR}-`)), 'a day sheet keeps the year in its date')

  // Date limits: back to 1970-01-01 (R16).
  check(dateBounds(TODAY).min === '1970-01-01', 'lowest allowed date is 1970-01-01')
  check(plan(sep, seeded, { year: 1970 }).year === 1970 && plan(sep, seeded, { year: 1969 }).year === TODAY.getFullYear(), 'year 1970 is accepted; 1969 falls back to the default')

  // A top-level row the app doesn't know needs a place (R1).
  const unknown = await read('unknown.csv', strToU8(UNKNOWN_TOP_CSV))
  const asked = plan(unknown, seeded)
  const hobbies = asked.rows.find(r => r.name === 'Hobbies')!, garden = asked.rows.find(r => r.name === 'Garden')!
  check(!!hobbies.needsPlace && !!garden.needsPlace && asked.unplaced.length === 2 && asked.purchases.length === 1, 'unknown top-level rows wait for a place; only Groceries is planned')
  const expenses = seeded.find(c => c.name === 'Expenses')!.id!, gifts = seeded.find(c => c.name === 'Gifts')!.id!
  const placed = plan(unknown, seeded, { targets: { [hobbies.key]: { parentId: expenses }, [garden.key]: { categoryId: gifts } } })
  check(placed.unplaced.length === 0 && placed.rows.find(r => r.name === 'Paint')?.target?.path === 'Expenses › Hobbies › Paint'
    && placed.rows.find(r => r.name === 'Garden')?.target?.path === 'Expenses › Gifts' && placed.summary.total === 23, 'a chosen place: Hobbies under Expenses, Garden on Gifts')
  const skipped = plan(unknown, seeded, { targets: { [hobbies.key]: 'skip', [garden.key]: 'skip' } })
  check(skipped.unplaced.length === 0 && skipped.summary.total === 10, '"skip" answers the question and imports nothing from those rows')

  // Formulas and script-like text are data only.
  const ff = formulaFiles()
  const fx = plan(await read('formulas.xlsx', ff['formulas.xlsx']), seeded)
  check(fx.purchases.length === 1 && fx.purchases[0].amount === 5, 'a formula imports its stored value, never its result; formula text is skipped')
  check(fx.notImported.some(c => c.reason === 'Not an amount'), 'formula text in an amount cell is listed as not imported')
  const fo = plan(await read('formulas.ods', ff['formulas.ods']), seeded)
  check(fo.purchases.length === 1 && fo.purchases[0].amount === 5 && fo.notImported.some(c => c.reason === 'Not an amount'), 'ODS formula imports its stored value only; formula text is listed as not imported')

  // Lost values under merges (ODS): file-level warning in the review.
  const lostO = plan(wbO, seeded).lostValues
  check(lostO.cells === ODS_LOST_IN_DATA && lostO.sheets.join(',') === ODS_LOST_SHEETS.join(','), `ODS test file: ${lostO.cells} empty covered cells in the amount area, sheets ${lostO.sheets.join(', ')}`)
  for (const f of TEST_FILES.filter(f => !f.endsWith('.ods'))) check(plan(await read(f, readTestFile(f)), seeded).lostValues.cells === 0, `${f}: no lost-values warning`)
  const week = '<table:table-cell office:value-type="string" table:number-columns-spanned="2"><text:p>09/03 - 09/09</text:p></table:table-cell><table:covered-table-cell/>'
  const amount = (n: number) => `<table:table-cell office:value-type="float" office:value="${n}"/>`
  const head = odsRow(odsStr('September') + '<table:table-cell table:number-columns-repeated="3"/>' + week + week.replace('09/03 - 09/09', '09/10 - 09/16') + week.replace('09/03 - 09/09', 'Monthly'))
    + odsRow('<table:table-cell table:number-columns-repeated="4"/>' + odsStr('Est.') + odsStr('Act.') + odsStr('Est.') + odsStr('Act.') + odsStr('Est.') + odsStr('Act.'))
  // Clean: merges only in the header rows and the name columns.
  const clean = await read('clean.ods', ods(odsDoc(odsTable('Sep', head + odsRow(odsStr('Expenses') + '<table:table-cell/>') + odsRow('<table:table-cell/>'
    + '<table:table-cell office:value-type="string" table:number-columns-spanned="3"><text:p>Groceries</text:p></table:table-cell><table:covered-table-cell table:number-columns-repeated="2"/>'
    + '<table:table-cell/>' + amount(10) + '<table:table-cell/>' + amount(5) + '<table:table-cell/>' + amount(15))))))
  check(plan(clean, seeded).lostValues.cells === 0 && plan(clean, seeded).summary.total === 15, 'ODS with merges only in headers and names: no lost-values warning')
  const lossy = await read('lossy.ods', ods(odsDoc(odsTable('Sep', head + odsRow(odsStr('Expenses')) + odsRow('<table:table-cell/>' + odsStr('Groceries')
    + '<table:table-cell table:number-columns-repeated="2"/><table:covered-table-cell table:number-columns-repeated="2"/>' + '<table:table-cell/>' + amount(5) + '<table:table-cell/>' + amount(15))))))
  const lossyLost = plan(lossy, seeded).lostValues
  check(lossyLost.cells === 2 && lossyLost.sheets.join() === 'Sep', 'ODS with empty covered cells in the amount area: warns about 2 cells in Sep')
  check(lostValuesText(lostO.cells, lostO.sheets) === `Cells in this .ods file that look empty because of merged cells: ${ODS_LOST_IN_DATA}. Sheets: Jan, Feb, Mar and 9 more. LibreOffice can drop values under merges when it saves. Totals may be too low. Check the totals below, or save the file as .xlsx and import that.`
    && lostValuesText(1, ['Sep']).startsWith('Cells in this .ods file that look empty because of merged cells: 1. Sheets: Sep. ') && LOST_VALUES_TITLE === 'Some values may be missing', 'lost-values warning text')
  const fc = plan(await read('formula.csv', ff['formula.csv']), seeded)
  check(fc.purchases.every(x => typeof x.amount === 'number') && fc.notImported.length > 0 && fc.rows.every(r => r.warnings.every(w => !w.includes('+5'))), 'CSV formula text is listed as not imported, with no row warning')
  // The 0017 report on a small messy file: items once for all sheets, bulk and per-sheet choices, grouped checks, cleaned names, close matches.
  const messy = (head: string, weeks: [string, string]) => [`${head},,,,${weeks[0]},,${weeks[1]},,Monthly,`, ',,,,Est.,Act.,Est.,Act.,Est,Act.',
    'Expenses,,,,,,,,,', ',Incidentals,,,,,,,,', ',,Apple pie,,,$5.00,,,,', ',,Cofee Shops,,,$3.00,,,,', ',,Snack,,,$2.00,,,,', ',,Zero,,,$0.00,,,,', ',,Hair Cuts,,,$20.00,,,,', ',,Hair Cuts,,,,,$5.00,,',
    ',,Gen. Self Care,,,$7.00,,,,', ',Insurance,,,,,,,,', ',,Car (ck),,,$10.00,,,,', ',Pets,,,,,,,,', ',,Insurance,,,$4.00,,,,', ',Home,,,,,,,,', ',,Insurance,,,$6.00,,,,'].join('\n')
  const messyBook: Workbook = { format: 'csv', sheets: [readCsv(messy('September', ['09/03 - 09/09', '09/10 - 09/16']), 'Sep'), readCsv(messy('October', ['10/01 - 10/07', '10/08 - 10/14']), 'Sept')] }
  const mp = plan(messyBook, seeded)
  const itemOf = (k: string) => mp.items.find(i => i.key === k)
  const apple = itemOf('expenses/incidentals/applepie'), hair = itemOf('expenses/incidentals/haircuts')
  check(!!apple && apple.sheets.length === 2 && apple.rows.length === 2 && apple.how === 'new' && apple.paths[0] === 'Expenses › Incidentals › Apple pie' && !itemOf('expenses/incidentals/zero'),
    'an unknown Incidentals row is one new item for both sheets; a row with only $0.00 is not an item')
  check(!!hair && hair.rows.length === 4 && hair.purchases === 4 && hair.how === 'match', 'the same name twice under one parent is one item, its purchases added')
  const roots = mp.summary.byRoot
  check(roots.map(r => r.name).join() === 'Expenses' && cents(roots[0].total) === cents(mp.summary.total), `amounts per top-level row: ${roots.map(r => `${r.name} ${r.total}`).join(', ')}`)
  const kinds = mp.checks.map(c => c.kind)
  check(mp.checks.find(c => c.kind === 'newIncidentals')?.lines.join() === 'Apple pie' && mp.checks.find(c => c.kind === 'sameName')?.lines.join() === 'Insurance: under Pets and Home'
    && mp.checks.find(c => c.kind === 'sheetName')?.lines.join() === '“Sept” has October dates' && mp.rows.every(r => r.warnings.every(w => !/add up to/.test(w))), `checks are grouped by kind: ${kinds.join(', ')}`)
  const cleanedFrom = (from: string) => mp.cleaned.find(c => c.from === from)
  check(cleanedFrom('Gen. Self Care')?.to === 'General Self Care' && cleanedFrom('Gen. Self Care')!.rows === 2 && cleanedFrom('Car (ck)')?.to === 'Car' && cleanedFrom('Car (ck)')!.existing, 'cleaned names: abbreviations and bracket notes, counted per row, matched to existing rows')
  const cofee = itemOf('expenses/incidentals/cofeeshops'), snack = itemOf('expenses/incidentals/snack')
  check(cofee?.paths.join() === 'Expenses › Incidentals › Coffee Shops' && cofee.how === 'match' && cofee.close === 'spelling' && cleanedFrom('Cofee Shops')?.to === 'Coffee Shops'
    && snack?.paths.join() === 'Expenses › Incidentals › Snacks' && snack.close === 'plural' && apple.close == null,
    'a name one letter off, or the singular, goes to the existing row; it is marked as a close match (0017 checks 7b, 11)')
  const treats = seeded.find(c => c.name === 'Treats')!
  const secondApple = apple!.rows[1]
  const chosen = plan(messyBook, seeded, { itemTargets: { [apple!.key]: { categoryId: treats.id! } }, targets: { [secondApple]: 'skip' } })
  const applePs = chosen.purchases.filter(x => apple!.rows.includes(x.rowKey))
  check(applePs.length === 1 && applePs[0].categoryId === treats.id && chosen.rows.find(r => r.key === secondApple)?.skipped === 'Not imported (your choice)',
    'a bulk choice applies to every sheet; a per-sheet choice wins for its sheet')
  // Rows typed in the review (0017 rule 6): directly under a top-level row, or under a new category of one.
  const expensesRoot = seeded.find(c => c.name === 'Expenses' && c.parentId == null)!
  const typed = plan(messyBook, seeded, { itemTargets: { [apple!.key]: { add: 'Desserts', parentId: expensesRoot.id! }, [itemOf('expenses/pets/insurance')!.key]: { add: 'Vet bills', parentId: expensesRoot.id!, category: 'Animals' } } })
  const pathsOf = (k: string) => [...new Set(typed.rows.filter(r => r.item === k && r.target).map(r => r.target!.path))]
  check(pathsOf(apple!.key).join() === 'Expenses › Desserts' && pathsOf('expenses/pets/insurance').join() === 'Expenses › Animals › Vet bills'
    && typed.newCategories.filter(c => ['Desserts', 'Animals', 'Vet bills'].includes(c.name)).length === 3 && typed.rows.filter(r => r.item === apple!.key).every(r => r.target?.how === 'chosen'),
    'a typed row goes directly under Expenses, or under a new category; each is created once')
  // Cells not imported (0017 check 16): one list, sorted by sheet then cell, with the reason.
  const sepText = new TextDecoder().decode(readTestFile('test_csv_4_wk_mn.csv')).replace('$6225.00,$6225.00,,,$6225.00', '$6225.00,#REF!,,,$6225.00').replace(',$992.25,$992.25,', ',$992.25,abc,')
  const errs = plan({ format: 'csv', sheets: [readCsv(sepText, 'Sep')] }, seeded).notImported
  check(errs.length === 2 && errs[0].cell === 'H3' && errs[0].reason === 'Error value' && errs[1].cell === 'H5' && errs[1].reason === 'Not an amount' && errs.every(e => e.sheet === 'Sep'),
    `error and text cells are listed in cell order: ${errs.map(e => `${e.sheet}!${e.cell} - ${e.reason}`).join('; ')}`)

  // Typed-name abbreviations (v0.7 step 10): whole words, any case, rest of the name kept; a rename that shortens a full name keeps the edit.
  const names: [string, string | undefined, string][] = [
    ['Misc', undefined, 'Miscellaneous'], ['misc. stuff', undefined, 'Miscellaneous stuff'], ['Car Ins.', undefined, 'Car Insurance'],
    ['Home Mtg', undefined, 'Home Mortgage'], ['Util.', undefined, 'Utilities'], ['utils', undefined, 'Utilities'], ['Subs', undefined, 'Subscriptions'],
    ['Sub', undefined, 'Subscriptions'], ['Groc.', undefined, 'Groceries'], ['Med. bills', undefined, 'Medical bills'], ['Ent.', undefined, 'Entertainment'],
    ['Car Pmt', undefined, 'Car Payment'], ['Acct fee', undefined, 'Account fee'], ['Dept store', undefined, 'Department store'], ['Govt fees', undefined, 'Government fees'],
    ['Miscible', undefined, 'Miscible'], ['Subway', undefined, 'Subway'], ['Insurance', undefined, 'Insurance'], ['Ins', undefined, 'Ins'],
    ['Car Ins.', 'Car Insurance', 'Car Ins.'], ['Car Ins.', 'Car', 'Car Insurance'], ['Misc', 'Misc', 'Miscellaneous'], ['Misc Pmt', 'Miscellaneous Payment', 'Misc Pmt'],
    ['Misc Pmt', 'Miscellaneous', 'Misc Payment'],
  ]
  for (const [typed, prev, want] of names) {
    const got = expandName(typed, prev)
    check(got === want, `expandName("${typed}"${prev ? `, was "${prev}"` : ''}) = "${got}" (want "${want}")`)
  }
  // Import names (0017 §5, §7): the shared abbreviations, known misspellings, brackets kept, matching key ignores brackets, accents and spelling variants.
  const imported: [string, string][] = [
    ['Car Pmt', 'Car Payment'], ['Gen. Self Care', 'General Self Care'], ['Trad 401k', 'Traditional 401k'], ['Medical Ins. (ck)', 'Medical Insurance (ck)'],
    ['Expences', 'Expenses'], ['maintainance', 'maintenance'], ['Hair  cut', 'Haircut'], ['Child care', 'Childcare'], ['Kid’s Clothes', "Kid's Clothes"],
    ['- Coffee.', 'Coffee'], ['GAS BILL', 'Gas Bill'], ['ROTH IRA', 'Roth IRA'], ['TRAD 401K', 'Traditional 401K'], ['MISC', 'Miscellaneous'], ['IRA', 'IRA'], ['Power 8th', 'Power'], ['Charity (cash / dd)', 'Charity (cash / dd)'], ['Insurance', 'Insurance'],
  ]
  for (const [raw, want] of imported) check(importName(raw) === want, `importName("${raw}") = "${importName(raw)}" (want "${want}")`)
  // Amount text (0017 check 15): dashes as minus, a trailing minus, and "n/a" or a lone dash as no amount.
  const amounts: [string, number | undefined][] = [['–135.50', -135.5], ['—135.50', -135.5], ['135.50-', -135.5], ['$1,000.00-', -1000], ['n/a', undefined], ['N/A', undefined], ['none', undefined], ['—', undefined], ['–', undefined], ['-', undefined], ['$-135.50', -135.5], ['(135.50)', -135.5]]
  for (const [text, want] of amounts) {
    const a = parseAmount({ v: text })
    check(want == null ? a.kind === 'none' : a.kind === 'value' && a.value === want, `parseAmount("${text}") = ${JSON.stringify(a)}`)
  }
  check(parseAmount({ v: 'abc' }).kind === 'bad' && parseAmount({ v: '=1+2' }).kind === 'bad', 'other text is still not an amount')
  check(importNameParts('Power 11th / 13th').due === '11th / 13th', 'a trailing due day is split off the name')
  const same: [string, string][] = [
    ['Medical Insurance (ck)', 'Medical Insurance'], ['Café', 'cafe'], ['Kid’s  Clothes', 'kids clothes'], ['Food & Drink', 'Food and Drink'],
    ['Licence', 'License'], ['Charity (cash / dd)', 'Charity'], ['GROCERIES', 'Groceries'],
  ]
  for (const [a, b] of same) check(nameKey(a) === nameKey(b), `"${a}" matches "${b}"`)
  check(nameKey('Gas') !== nameKey('Gas Bill') && nameRank('Café') > nameRank('Cafe') && nameRank('License') > nameRank('Licence'), 'name rank: accent first, then US spelling')
  // Quarterly and Annual in every category (v0.7 step 11b): the list is the same everywhere and the estimate scales by frequency only.
  check(['quarter', 'annual'].every(f => FREQUENCIES.some(x => x.value === f)), 'every Recurrence list offers Quarterly and Annual')
  for (const [frequency, estimate] of [['quarter', 300], ['annual', 1200]] as const) {
    const groceries: Category = { id: 1, name: 'Groceries', color: '', parentId: 2, selected: true, estimate, frequency }
    const month = estimateFor(groceries, { from: '', to: '' })
    const week = estimateFor(groceries, { from: '', to: '', months: WEEK_MONTHS })
    const year = estimateFor(groceries, { from: '', to: '', months: 12 })
    check(Math.abs(month - 100) < 1e-9 && Math.abs(week - 1200 / 52) < 1e-9 && Math.abs(year - 1200) < 1e-9,
      `${frequency} ${estimate} on Groceries: ${month.toFixed(2)} a month, ${week.toFixed(2)} a week, ${year.toFixed(2)} a year`)
  }
  // Estimate history (v0.8): a period an import gave an estimate for uses it; every other period uses the row's current estimate.
  const past: Category = { id: 1, name: 'Groceries', color: '', parentId: 2, selected: true, estimate: 100, frequency: 'month', estimateHistory: [
    { from: '2023-09-01', to: '2023-09-30', amount: 300, frequency: 'month' }, { from: '2023-09-10', to: '2023-09-16', amount: 70, frequency: 'week' }] }
  const inPast = estimateFor(past, { from: '2023-09-03', to: '2023-09-09', months: 7 / 30 })
  check(Math.abs(inPast - 70) < 1e-9, `a week of the past month uses the month’s 300 (${inPast.toFixed(2)})`)
  check(estimateFor(past, { from: '2023-09-01', to: '2023-09-30', months: 1 }) === 300, 'the whole past month is its estimate')
  check(Math.abs(estimateFor(past, { from: '2023-09-10', to: '2023-09-16', months: WEEK_MONTHS }) - 70 * 52 / 12 * 12 / 52) < 1e-9, 'a past week inside a past month uses the week’s own estimate (the shortest span)')
  check(estimateFor(past, { from: '2023-10-01', to: '2023-10-31', months: 1 }) === 100 && estimateFor(past, { from: '', to: '', months: 1 }) === 100, 'a period no past estimate covers, and a period with no dates, use the current estimate')
  check(estimateFor({ ...past, estimate: undefined }, { from: '2023-10-01', to: '2023-10-31', months: 1 }) === 0 && estimateFor({ ...past, removed: true }, { from: '2023-09-01', to: '2023-09-30', months: 1 }) === 0, 'no current estimate means 0 outside the past periods; a removed row counts nothing')
  // Hostile and malformed files fail with a plain message.
  for (const [name, bytes] of Object.entries(badFiles())) {
    const t0 = performance.now()
    let msg = 'NO ERROR'
    try { plan(await read(name, bytes), seeded) } catch (e) { msg = e instanceof ImportError ? `Invalid: ${e.message}` : `OTHER ${String(e)}` }
    check(msg.startsWith('Invalid: '), `${name}: ${msg} (${Math.round(performance.now() - t0)} ms)`)
  }
  // Many cell notes on a tall sheet read in time proportional to their number (was rows × notes: 28 s for 40,000 notes).
  const notesAt = performance.now()
  const notesBook = await read('manynotes.xlsx', manyNotesXlsx(MANY_NOTES_ROWS, MANY_NOTES))
  const notesMs = Math.round(performance.now() - notesAt)
  check(notesBook.sheets[0].rows.length === MANY_NOTES_ROWS && notesMs < MANY_NOTES_MAX_MS, `${MANY_NOTES} notes on ${MANY_NOTES_ROWS} rows read in ${notesMs} ms (limit ${MANY_NOTES_MAX_MS} ms)`)
  return { totals: Object.fromEntries(totals) }
}
