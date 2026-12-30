// Names and rules shared by the data layer and the screens for Balances (0022). No imports from storage.

/** A seed Savings item: its fixed key (kept when the item is renamed), its name, and how the automatic draw treats it (0022 §2). */
export interface SavingsSeed { key: string; name: string; draw: 'default' | 'off' | 'never'; medicalOnly?: boolean }

export const SAVINGS_SEEDS: SavingsSeed[] = [
  { key: 'general-maintenance', name: 'General Maintenance', draw: 'default' },
  { key: 'emergency', name: 'Emergency', draw: 'default' },
  { key: 'brokerage', name: 'Brokerage', draw: 'off' },
  { key: 'roth-401k', name: 'Roth 401k', draw: 'never' },
  { key: 'traditional-401k', name: 'Traditional 401k', draw: 'never' },
  { key: 'roth-ira', name: 'Roth IRA', draw: 'never' },
  { key: 'ira', name: 'IRA', draw: 'never' },
  { key: '403b', name: '403b', draw: 'never' },
  { key: 'hsa', name: 'HSA', draw: 'never', medicalOnly: true },
  { key: 'fsa', name: 'FSA', draw: 'never', medicalOnly: true },
]

const SEED_BY_KEY = new Map(SAVINGS_SEEDS.map(s => [s.key, s]))
const SEED_BY_NAME = new Map(SAVINGS_SEEDS.map(s => [s.name, s]))

export const SEED_KEY_RE = /^[a-z0-9-]{1,40}$/
export const isSeedKey = (k: unknown): k is string => typeof k === 'string' && SEED_BY_KEY.has(k)
/** The seed key of an existing Savings item with a seed item's name (used once, by the database upgrade). */
export const seedKeyForName = (name: string): string | undefined => SEED_BY_NAME.get(name)?.key
/** Never in the automatic draw (retirement accounts, HSA, FSA). */
export const isNeverDrawn = (seedKey: string | undefined) => !!seedKey && SEED_BY_KEY.get(seedKey)?.draw === 'never'
/** Offered in Paid from for Medical items only. */
export const isMedicalOnly = (seedKey: string | undefined) => !!seedKey && !!SEED_BY_KEY.get(seedKey)?.medicalOnly
/** Seed keys the automatic draw includes until the user changes the order. */
export const DEFAULT_DRAW_KEYS = SAVINGS_SEEDS.filter(s => s.draw === 'default').map(s => s.key)

/** Most accounts a draw order lists; the savings items a budget can hold are far fewer. */
export const DRAW_ORDER_MAX = 100

/** The minimum a category needs for the Savings-item check. */
interface Node { id?: number; uid?: string; name: string; parentId: number | null }

/** Ids of the Savings items: rows under the top-level Savings row that have no rows of their own (an item, not a group). */
export function savingsItemIds(cats: Node[]): Set<number> {
  const root = cats.find(c => c.parentId === null && c.name === 'Savings')
  if (!root) return new Set()
  const parents = new Set(cats.map(c => c.parentId))
  return new Set(cats.filter(c => c.parentId === root.id && !parents.has(c.id!)).map(c => c.id!))
}

/** Record ids (uids) of the Savings items: what `paidFrom` and the draw order hold. */
export function savingsItemUids(cats: Node[]): Set<string> {
  const ids = savingsItemIds(cats)
  return new Set(cats.filter(c => ids.has(c.id!) && c.uid).map(c => c.uid!))
}

/** A draw order with only known Savings items, each once, in order. */
export const keepKnownUids = (order: string[] | undefined, known: Set<string>): string[] | undefined =>
  order && [...new Set(order.filter(u => known.has(u)))]
