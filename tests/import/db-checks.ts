// Import checks against the database: what `applyImport` writes (0013 §11). IndexedDB is
// fake-indexeddb, installed by run.mjs before Dexie loads.
import { strToU8 } from 'fflate'
import { db } from '../../src/storage/db'
import { addNewItem, budgetItemRepo, categoryRepo, checkBackup, exportBackup, pinItem, saveSetup, SetupConflictError, skipped } from '../../src/storage/repository'
import { seedCategories } from '../../src/storage/seed'
import { applyImport, ImportError, importSnapshot, previewImport, readImportFile, type ImportOptions } from '../../src/import'
import { badFiles, readTestFile, SHEET_YEAR, TEST_FILES, TODAY, UNKNOWN_TOP_CSV } from './fixtures'

type Check = (ok: boolean, msg: string) => void

async function reset(seeded: boolean) {
  await db.transaction('rw', db.categories, db.budgetItems, async () => { await db.categories.clear(); await db.budgetItems.clear() })
  if (seeded) await seedCategories()
}
async function preview(name: string, bytes: Uint8Array, opts: ImportOptions = {}) {
  const wb = await readImportFile(new File([bytes as BlobPart], name))
  return previewImport(wb, await importSnapshot(TODAY), { year: SHEET_YEAR, ...opts })
}
async function state() {
  const cats = await categoryRepo.list(), items = await budgetItemRepo.list()
  return { cats: cats.length, items: items.length, skipped: { ...skipped }, total: items.reduce((t, i) => t + Math.round(i.amount * 100), 0) }
}
/** Runs `write`; returns its error message (or 'NO ERROR') and whether the data is unchanged. */
async function refused(write: () => Promise<unknown>) {
  const before = JSON.stringify(await state())
  let msg = 'NO ERROR'
  try { await write() } catch (e) { msg = e instanceof ImportError ? `Invalid: ${e.message}` : `OTHER ${String(e)}` }
  return { msg, same: before === JSON.stringify(await state()) }
}

export async function run(check: Check) {
  // Every test file into an empty and a seeded database.
  for (const seeded of [false, true]) {
    for (const f of TEST_FILES) {
      await reset(seeded)
      const before = await state()
      const plan = await preview(f, readTestFile(f))
      const res = await applyImport(plan)
      const after = await state()
      const items = await budgetItemRepo.list(), cats = await categoryRepo.list()
      const byId = new Map(cats.map(c => [c.id!, c]))
      const backup = checkBackup(JSON.parse(JSON.stringify(await exportBackup())))
      const onTotal = items.filter(i => cats.some(c => c.parentId === i.categoryId) && !(byId.get(i.categoryId)!.name === 'Charity' && !byId.get(i.categoryId)!.rollup))
      const undated = items.filter(i => i.undated).length
      const tag = `${seeded ? 'seeded' : 'empty'} ${f}:`
      check(after.items - before.items === plan.summary.purchases && res.purchases === plan.summary.purchases, `${tag} ${plan.summary.purchases} purchases written`)
      check(after.total - before.total === Math.round(plan.summary.total * 100), `${tag} stored total equals the preview total`)
      check(after.skipped.items === 0 && after.skipped.categories === 0, `${tag} every stored row passes the shape and tree checks`)
      check(undated === plan.summary.undated, `${tag} ${undated} undated purchases marked`)
      check(backup.budgetItems.length === after.items && backup.budgetItems.filter(i => i.undated).length === undated, `${tag} backup check keeps every purchase and mark`)
      check(onTotal.length === 0, `${tag} no purchase stored on a total row`)
      check(cats.every(c => c.estimate == null || c.selected), `${tag} every row with an estimate is selected`)
      check(cats.every(c => !c.estimateHistory || c.estimate != null) && backup.categories.filter(c => c.estimateHistory).length === cats.filter(c => c.estimateHistory).length, `${tag} past estimates sit on rows with a current estimate, and the backup keeps them`)
    }
  }

  // A restored backup's descriptions are cleaned like typed ones: control and format characters out, and one made only of them dropped (security-v0.6 3.2).
  await reset(true)
  const raw = JSON.parse(JSON.stringify(await exportBackup()))
  const catId = raw.categories.find((c: { parentId: number | null }) => c.parentId != null).id
  const rawItem = { categoryId: catId, amount: 5, date: '2026-01-02', createdAt: 1, updatedAt: 1 }
  const rtlOverride = String.fromCharCode(0x202e), zeroWidth = String.fromCharCode(0x200b), nul = String.fromCharCode(0)
  raw.budgetItems = [{ id: 1, ...rawItem, description: `a${rtlOverride}b${zeroWidth}c${nul} d` }, { id: 2, ...rawItem, description: rtlOverride + zeroWidth }]
  const cleaned = checkBackup(raw).budgetItems
  check(cleaned[0].description === 'abc d' && cleaned[1].description === undefined, 'restore cleans descriptions: format and control characters removed, an empty result is dropped')

  // A restored record id becomes a row id in the sync sheet: malformed or repeated ids are replaced, good ones kept (security-v0.7 3.1).
  const goodUid = 'abc-123_XYZ', longUid = 'x'.repeat(65)
  raw.budgetItems = [{ id: 1, ...rawItem, uid: goodUid }, { id: 2, ...rawItem, uid: goodUid }, { id: 3, ...rawItem, uid: '=cmd|x' }, { id: 4, ...rawItem, uid: longUid }, { id: 5, ...rawItem, uid: 7 }]
  raw.categories[0].uid = 'bad id with spaces'
  const uids = checkBackup(raw)
  check(uids.budgetItems[0].uid === goodUid && uids.budgetItems.slice(1).every(i => i.uid === undefined), 'restore keeps a well-formed id once and drops repeated, long, odd-character and non-text ids')
  check(uids.categories[0].uid === undefined && uids.categories.slice(1).every(c => c.uid === undefined || /^[A-Za-z0-9_-]{1,64}$/.test(c.uid)), 'restore drops a category id with odd characters')

  // Budget setup and wizard saves refuse to write over a budget that changed while they were open (security-v0.5 3.2).
  await reset(true)
  const snap = await categoryRepo.list()
  const kid = snap.find(c => c.parentId != null)!
  const sib = snap.find(c => c.parentId === kid.parentId && c.id !== kid.id)!
  const conflict = async (work: typeof snap) => { try { await saveSetup(work, snap, {}); return 'saved' } catch (e) { return e instanceof SetupConflictError ? 'conflict' : `other ${String(e)}` } }
  check(await conflict(snap.map(c => c.id === kid.id ? { ...c, estimate: 5 } : c)) === 'saved' && (await db.categories.get(kid.id!))?.estimate === 5, 'setup save: an unchanged budget saves')
  const snap2 = await categoryRepo.list()
  await db.categories.update(kid.id!, { estimate: 9 })
  const staleSave = await (async () => { try { await saveSetup(snap2.map(c => c.id === kid.id ? { ...c, estimate: 6 } : c), snap2, {}); return 'saved' } catch (e) { return e instanceof SetupConflictError ? 'conflict' : 'other' } })()
  check(staleSave === 'conflict' && (await db.categories.get(kid.id!))?.estimate === 9, 'setup save: a row changed elsewhere is not overwritten')
  const snap3 = await categoryRepo.list()
  const dup = { ...sib, id: -1, name: sib.name.toUpperCase(), uid: undefined } as typeof sib
  const before3 = (await categoryRepo.list()).length
  const dupResult = await (async () => { try { await saveSetup([...snap3, dup], snap3, {}); return 'saved' } catch (e) { return e instanceof SetupConflictError ? 'conflict' : 'other' } })()
  check(dupResult === 'conflict' && (await categoryRepo.list()).length === before3, 'setup save: a name already used under the same parent is refused, nothing written')
  const gone = await categoryRepo.list()
  const goneParent = gone.find(c => c.parentId == null)!
  await db.categories.delete(goneParent.id!)
  const orphan = { ...sib, id: -2, name: 'Orphaned', parentId: goneParent.id!, uid: undefined } as typeof sib
  const orphanResult = await (async () => { try { await saveSetup([...gone, orphan], gone, {}); return 'saved' } catch (e) { return e instanceof SetupConflictError ? 'conflict' : 'other' } })()
  check(orphanResult === 'conflict', 'setup save: a new row under a parent that was removed is refused')

  // Day sheet times are kept and order the Day table (Q10).
  await reset(true)
  await applyImport(await preview('day.csv', readTestFile('test_csv_day.csv')))
  const times = (await budgetItemRepo.list()).sort((a, b) => a.createdAt - b.createdAt).map(i => new Date(i.createdAt).toTimeString().slice(0, 5))
  check(times.length > 0 && times.every((t, i) => i === 0 || t >= times[i - 1]) && times.some(t => t !== '00:00'), `day sheet times kept: ${times.join(' ')}`)

  // Sheets whose dates already have purchases (0017 rule 9): Merge by default, Do not import, or Overwrite.
  const sep = readTestFile('test_csv_4_wk_mn.csv'), ann = readTestFile('test_csv_annual.csv')
  await reset(true)
  const first = await preview('sep.csv', sep)
  await applyImport(first)
  const again = await preview('sep.csv', sep), left = await preview('sep.csv', sep, { existing: { 0: 'skip' } }), over = await preview('sep.csv', sep, { existing: { 0: 'overwrite' } })
  const ex = again.sheets[0].existing
  check(ex?.purchases === first.summary.purchases && ex.choice === 'merge' && again.summary.purchases === first.summary.purchases && again.overwrite.length === 0,
    `second import: the sheet shows ${ex?.purchases} existing purchases; Merge (the default) adds all ${again.summary.purchases}`)
  check(left.summary.purchases === 0 && left.sheets[0].existing?.choice === 'skip', 'Do not import leaves the sheet out')
  check(over.summary.purchases === first.summary.purchases && over.overwrite.length === 1 && over.overwrite[0].from === first.sheets[0].from && over.overwrite[0].to === first.sheets[0].to, 'Overwrite lists the sheet’s dates to clear')
  // Overwrite: the sheet's dates are cleared and imported once; a purchase outside them stays.
  const anyCat = (await categoryRepo.list()).find(c => c.parentId != null)!
  await budgetItemRepo.add({ categoryId: anyCat.id!, amount: 1.23, date: '2020-01-02' })
  const done = await applyImport(await preview('sep.csv', sep, { existing: { 0: 'overwrite' } }))
  const after = await budgetItemRepo.list()
  check(done.removed === first.summary.purchases && after.length === first.summary.purchases + 1 && after.some(i => i.date === '2020-01-02'),
    `Overwrite removed ${done.removed} purchases in the sheet’s dates and kept the one outside them (${after.length} now)`)
  const annual = await preview('annual.csv', ann), annualLeft = await preview('annual.csv', ann, { existing: { 0: 'skip' } })
  const inSep = (p: typeof annual) => p.purchases.filter(x => x.date.slice(5, 7) === '09').length
  check(!!annual.sheets[0].existing && inSep(annual) > 0 && annualLeft.summary.purchases === 0, 'annual sheet over existing data: Merge by default; Do not import leaves it out')

  // Month sheets and the annual sheet in one workbook (0017 rules 3 and 4).
  const wb = readTestFile('test_xlsx_import_data.xlsx')
  await reset(true)
  const def = await preview('wb.xlsx', wb)
  const annualIdx = def.sheets.find(s => s.kind === 'annual')!.index, sepIdx = def.sheets.find(s => s.kind === 'month' && s.month === 9)!.index
  const months = new Set(def.sheets.filter(s => s.kind === 'month').map(s => s.month))
  const from = (p: typeof def, i: number) => p.purchases.filter(x => x.rowKey.startsWith(`${i}:`))
  const noSep = await preview('wb.xlsx', wb, { excludedSheets: [sepIdx] }), aug = await preview('wb.xlsx', wb, { sheetMonths: { [sepIdx]: 8 } })
  check(from(def, annualIdx).every(x => !months.has(Number(x.date.slice(5, 7)))) && def.sheets[annualIdx].fills!.every(m => !months.has(m))
    && noSep.sheets[annualIdx].fills!.includes(9) && from(noSep, annualIdx).some(x => x.date.slice(5, 7) === '09') && from(noSep, sepIdx).length === 0,
  `month vs annual: the Annual sheet fills only ${def.sheets[annualIdx].fills!.length} months with no month sheet; unticking Sep lets it fill September`)
  check(aug.sheets[sepIdx].month === 8 && aug.sheets[sepIdx].guessedMonth === 9 && aug.sheets[annualIdx].fills!.includes(9) && !aug.sheets[annualIdx].fills!.includes(8)
    && from(aug, sepIdx).length === from(def, sepIdx).length, 'a month sheet set to August keeps its dates; the Annual sheet then fills September, not August')

  // A row that still needs a place (R1) blocks the write.
  await reset(true)
  const unplaced = await refused(async () => applyImport(await preview('unknown.csv', strToU8(UNKNOWN_TOP_CSV))))
  check(unplaced.msg !== 'NO ERROR' && unplaced.same, `rows without a place: ${unplaced.msg}; nothing written`)

  // Bad files: a plain message and no change.
  for (const [name, bytes] of Object.entries(badFiles())) {
    await reset(true)
    const r = await refused(async () => applyImport(await preview(name, bytes)))
    check(r.msg.startsWith('Invalid: ') && r.same, `${name}: ${r.msg}; data unchanged`)
    if (name === 'budget.txt') check(r.msg === 'Invalid: Unsupported file type. Choose a .csv, .xlsx, .ods or .json file.', `${name}: exact message`)
    if (name === 'huge.csv') check(r.msg === 'Invalid: File is larger than 5 MB. Save a copy with fewer sheets and try again.', `${name}: exact message`)
  }

  // A preview made stale by another tab (row deleted) writes nothing.
  await reset(true)
  const stalePlan = await preview('sep.csv', sep)
  await db.categories.delete(stalePlan.purchases.find(p => p.categoryId > 0)!.categoryId)
  const stale = await refused(() => applyImport(stalePlan))
  check(stale.msg !== 'NO ERROR' && stale.same, `stale preview: ${stale.msg}; nothing written`)

  // D003: editing an imported purchase keeps its time and import mark; changing its date drops the mark.
  await reset(true)
  await applyImport(await preview('sep.csv', sep))
  const orig = (await budgetItemRepo.list()).find(i => i.undated)!
  const edited = (await db.budgetItems.get(await budgetItemRepo.replace(orig.id!, { categoryId: orig.categoryId, amount: 1.23, date: orig.date })))!
  check(edited.amount === 1.23 && edited.createdAt === orig.createdAt && edited.undated === true, 'edit keeps the purchase time and its import mark')
  const moved = (await db.budgetItems.get(await budgetItemRepo.replace(edited.id!, { categoryId: orig.categoryId, amount: 1.23, date: '2026-01-02' })))!
  check(moved.createdAt === orig.createdAt && moved.undated === undefined, 'changing the date keeps the time and drops the import mark')
  const parent = (await categoryRepo.list()).find(c => c.name === 'Expenses')!
  await addNewItem({ name: 'D003 Item', parent: { id: parent.id!, name: parent.name }, color: 'lighter-orange', selected: true, amount: 4.56, date: '2026-01-02', replaceId: moved.id })
  const viaNew = (await budgetItemRepo.list()).find(i => i.amount === 4.56)!
  check(viaNew.createdAt === orig.createdAt && viaNew.undated === undefined, 'a new-item edit also keeps the time')
  const same = (await budgetItemRepo.list()).find(i => i.undated)!
  await addNewItem({ name: 'D003 Item Two', parent: { id: parent.id!, name: parent.name }, color: 'lighter-orange', selected: true, amount: 7.89, date: same.date, replaceId: same.id })
  const viaNewSame = (await budgetItemRepo.list()).find(i => i.amount === 7.89)!
  check(viaNewSame.createdAt === same.createdAt && viaNewSame.undated === true, 'a new-item edit with the same date keeps the import mark')

  // After a failed write the same file chosen again is read and previewed from scratch, as for a first import.
  const retryBefore = await state()
  const retryPlan = await preview('sep.csv', sep)
  check(retryPlan.purchases.every(p => p.categoryId < 0 || retryBefore.cats > 0), 'same file again: the new preview sees the current data, not the failed one')
  const retried = await applyImport(retryPlan)
  const retryAfter = await state()
  check(retried.purchases === retryPlan.summary.purchases && retryAfter.items - retryBefore.items === retryPlan.summary.purchases, `same file again after a failed write: ${retried.purchases} purchases written`)

  // Delete items (0019 §5, X1): a removed row keeps its purchases; typing its name again (Add purchase) or a sheet that uses it brings it back, never a second row.
  {
    await reset(true)
    const root = (await categoryRepo.list()).find(c => c.name === 'Expenses')!
    const under = { id: root.id!, name: root.name }
    const gone = (await categoryRepo.add({ name: 'Removed Item', parentId: root.id!, color: 'lighter-orange', selected: true })).id
    const kept = await budgetItemRepo.add({ categoryId: gone, amount: 9.99, date: '2026-01-05' })
    await db.categories.update(gone, { removed: true })
    const named = async (name: string) => (await categoryRepo.list()).filter(c => c.name === name)
    await addNewItem({ name: 'removed item', parent: under, color: 'lighter-orange', selected: true, amount: 1, date: '2026-01-06' })
    const back = await named('Removed Item')
    check(back.length === 1 && back[0].id === gone && !back[0].removed && back[0].selected === true && (await db.budgetItems.get(kept))?.categoryId === gone,
      'Add purchase: typing a removed item’s name brings it back, with its past purchases and no second row')
    check((await db.budgetItems.where('categoryId').equals(gone).count()) === 2, 'Add purchase: the new purchase goes on the brought-back item')
    const live = await refused(async () => { try { await addNewItem({ name: 'Removed Item', parent: under, color: 'lighter-orange', selected: true, amount: 1, date: '2026-01-06' }) } catch (e) { throw new ImportError(String((e as Error).message)) } })
    check(live.msg.includes('already exists') && live.same, 'Add purchase: a name used by a row that was not removed is still refused')

    const sub = (await categoryRepo.add({ name: 'Removed Group', parentId: root.id!, color: 'lighter-orange', selected: true })).id
    const child = (await categoryRepo.add({ name: 'Removed Child', parentId: sub, color: 'even-lighter-orange', selected: true })).id
    await db.categories.where('id').anyOf([sub, child]).modify({ removed: true })
    await addNewItem({ name: 'Removed Child', parent: { newSub: 'Removed Group', root: under, color: 'lighter-orange' }, color: 'even-lighter-orange', selected: true, amount: 2, date: '2026-01-07' })
    const subs = await named('Removed Group'), kids = await named('Removed Child')
    check(subs.length === 1 && subs[0].id === sub && !subs[0].removed && kids.length === 1 && kids[0].id === child && !kids[0].removed, 'Add purchase: a removed subcategory and its item typed again both come back')

    await reset(true)
    await applyImport(await preview('sep.csv', sep))
    const used = [...new Set((await budgetItemRepo.list()).map(i => i.categoryId))]
    await db.categories.where('id').anyOf(used).modify({ removed: true })
    const total = (await categoryRepo.list()).length
    await applyImport(await preview('sep.csv', sep, { existing: { 0: 'overwrite' } }))
    const after = await categoryRepo.list()
    check(after.length === total && after.filter(c => used.includes(c.id!)).every(c => !c.removed), 'import: removed rows the sheet uses come back, with no second row')

    // D010: renaming a row onto a removed sibling's name takes that row's purchases and leaves one row with the name.
    await reset(true)
    const top = (await categoryRepo.list()).find(c => c.name === 'Expenses')!
    const mk = async (name: string, parentId = top.id!) => (await categoryRepo.add({ name, parentId, color: 'lighter-orange', selected: true })).id
    const kept2 = await mk('Live Item'), old = await mk('Old Item')
    await budgetItemRepo.add({ categoryId: kept2, amount: 3, date: '2026-01-05' })
    await budgetItemRepo.add({ categoryId: old, amount: 4, date: '2026-01-06' })
    await db.categories.update(old, { removed: true })
    await categoryRepo.rename(kept2, 'old item')
    const olds = (await categoryRepo.list()).filter(c => c.name.toLowerCase() === 'old item')
    check(olds.length === 1 && olds[0].id === kept2 && !olds[0].removed && (await db.budgetItems.where('categoryId').equals(kept2).count()) === 2 && !(await db.categories.get(old)),
      'rename onto a removed sibling’s name: one row keeps the name and holds both rows’ purchases')
    const grp = await mk('Old Group'), grpKid = await mk('Old Group Kid', grp), plain = await mk('Plain Item')
    await db.categories.where('id').anyOf([grp, grpKid]).modify({ removed: true })
    const clash = await refused(async () => { try { await categoryRepo.rename(plain, 'Old Group') } catch (e) { throw new ImportError(String((e as Error).message)) } })
    check(clash.msg.includes('deleted row') && clash.same, 'rename onto a removed group’s name is refused with a plain message, nothing written')
    const pin = await mk('Pin Me')
    await pinItem(pin)
    const pinned = await db.categories.get(pin)
    check(pinned?.pinned === true && pinned.selected === true, 'Save for future pins an item so it keeps its own Annual row')
    check(await pinItem(999_999).then(() => false, () => true), 'Save for future on an item that no longer exists is refused')
  }

  {
    // Estimate history (v0.8): a sheet's estimate is kept for the sheet's own month and never changes the row's current estimate (0017 rule 13).
    await reset(true)
    const estCsv = (est: string) => strToU8(`September,,,,09/03 - 09/09,,09/10 - 09/16,,Monthly,\n,,,,Est.,Act.,Est.,Act.,Est.,Act.\nExpenses,,,,,,,,,\n,Groceries,,,,10.00,,,${est},10.00\n`)
    await applyImport(await preview('est.csv', estCsv('300.00')))
    const grocer = async () => (await categoryRepo.list()).filter(c => c.name === 'Groceries').at(-1)!
    const first = await grocer()
    check(first.estimate === 300 && JSON.stringify(first.estimateHistory) === JSON.stringify([{ from: '2023-09-01', to: '2023-09-30', amount: 300, frequency: 'month' }]), `import: a row with no estimate gets it, and the sheet’s month is kept as history (${JSON.stringify(first.estimateHistory)})`)
    await db.categories.update(first.id!, { estimate: 100 })
    const again = await preview('est.csv', estCsv('350.00'), { existing: { 0: 'overwrite' } })
    check(again.pastEstimates.length === 1 && again.pastEstimates[0].estimate === 350 && again.checks.some(c => c.kind === 'keepsEstimate'), 'import: the preview keeps the current estimate and holds the sheet’s for its own dates')
    await applyImport(again)
    const second = await grocer()
    check(second.estimate === 100 && second.estimateHistory?.length === 1 && second.estimateHistory[0].amount === 350, 'import again: the current estimate is untouched and the same month’s history is replaced, not doubled')
    const bk = checkBackup(JSON.parse(JSON.stringify(await exportBackup())))
    check(JSON.stringify(bk.categories.find(c => c.id === second.id)?.estimateHistory) === JSON.stringify(second.estimateHistory), 'backup: a row’s past estimates come back unchanged')
    const damaged = JSON.parse(JSON.stringify(await exportBackup()))
    damaged.categories.find((c: { id: number }) => c.id === second.id).estimateHistory = [{ from: '2023-09-30', to: '2023-09-01', amount: 5, frequency: 'month' }]
    check((() => { try { checkBackup(damaged); return false } catch { return true } })(), 'backup: a past estimate that ends before it starts is refused')
    // The estimate moves, with its history, to the Miscellaneous row a subcategory gets when it gains its first item.
    const exp = (await categoryRepo.list()).find(c => c.name === 'Expenses' && c.parentId == null)!
    const holder = (await categoryRepo.add({ name: 'History Holder', parentId: exp.id!, color: 'lighter-orange', selected: true })).id
    await categoryRepo.update(holder, { estimate: 20, frequency: 'month', estimateHistory: second.estimateHistory })
    await categoryRepo.add({ name: 'History Kid', parentId: holder, color: 'even-lighter-orange', selected: true })
    const kids = (await categoryRepo.list()).filter(c => c.parentId === holder)
    const miscKid = kids.find(c => c.name === 'Miscellaneous')
    check(!!miscKid && JSON.stringify(miscKid.estimateHistory) === JSON.stringify(second.estimateHistory) && !(await db.categories.get(holder))?.estimateHistory, 'a subcategory’s first item: the estimate history moves with the estimate to Miscellaneous')
  }
}
