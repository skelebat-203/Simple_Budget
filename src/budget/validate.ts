import { t } from '../i18n'
// Input rules shared by every form (security-v0.2 2.1, 3.2, 3.5).

export const NAME_MAX = 60
export const DESCRIPTION_MAX = 120
export const MONEY_MAX = 999_999_999.99
/** Misc. Breakdown setting (0014 M4): an Incidentals item bought in this many of the 12 months or fewer is counted in Misc. 0 groups nothing, 12 groups every item. */
export const MISC_MONTHS_DEFAULT = 6
export const MISC_MONTHS_MAX = 12
/** Most past estimates one row keeps (10 years of months); the oldest go first. Keeps a synced record far under its size limit. */
export const PAST_ESTIMATES_MAX = 120

/**
 * Clean a user-typed name: Unicode NFC, drop control and format characters
 * (e.g. right-to-left override, zero-width space), collapse whitespace, trim,
 * cap length.
 */
export function cleanName(s: string): string {
  return s.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
}

/** Common abbreviations in typed names and their full form (v0.7 step 10). A form ending in "." needs the dot; the others may have one. */
const ABBREVIATIONS: [string[], string][] = [
  [['Misc', 'Misc.'], 'Miscellaneous'], [['Ins.'], 'Insurance'], [['Mtg'], 'Mortgage'], [['Util.', 'Utils'], 'Utilities'],
  [['Sub', 'Subs'], 'Subscriptions'], [['Groc.'], 'Groceries'], [['Med.'], 'Medical'], [['Ent.'], 'Entertainment'],
  [['Pmt'], 'Payment'], [['Acct'], 'Account'], [['Dept'], 'Department'], [['Govt'], 'Government'],
  [['Gen', 'Gen.'], 'General'], [['Trad'], 'Traditional'],
]
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const wordRe = (forms: string[]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${forms.map(f => f.endsWith('.') ? esc(f) : `${esc(f)}\\.?`).sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{N}])`, 'giu')
const ABBR_RES = ABBREVIATIONS.map(([forms, full]) => ({ re: wordRe(forms), fullRe: wordRe([full]), full }))

/**
 * Expand common abbreviations in a typed name: whole words, any case; the rest of the
 * name is kept. `previous` is the stored name when renaming: an abbreviation is kept
 * as typed when the previous name had its full form (the user shortened it on purpose).
 * Imports use the same list (0017 rule 8).
 */
export function expandName(typed: string, previous?: string): string {
  let s = cleanName(typed)
  for (const { re, fullRe, full } of ABBR_RES) {
    fullRe.lastIndex = 0
    if (previous && fullRe.test(previous)) continue
    s = s.replace(re, full)
  }
  return cleanName(s)
}

/** Clean an optional description: same rules as a name, up to DESCRIPTION_MAX; '' when nothing is left. */
export function cleanDescription(s: string): string {
  return s.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION_MAX)
}

export type MoneyResult = { ok: true; value: number } | { ok: false; reason: 'empty' | 'format' | 'negative' | 'range' }

/**
 * Parse a money string: plain decimal, optional leading minus, commas ignored,
 * at most 2 decimal places, |value| ≤ MONEY_MAX. No hex, exponents or spaces.
 */
/** The decimal mark the phone's number format uses, so "12,50" means twelve and a half where it should. */
const DECIMAL = new Intl.NumberFormat().formatToParts(1.5).find(p => p.type === 'decimal')?.value ?? '.'

/** A typed number with its grouping marks taken out and "." as the decimal mark. */
export function plainNumber(s: string, decimal = DECIMAL): string {
  if (decimal !== ',') return s.replace(/,/g, '')
  // With a comma for decimals, spaces and dots group thousands. A lone dot before one or two digits is still a decimal (the app's own prefilled amounts).
  return s.replace(/(?<=\d)[\s\u00a0\u202f](?=\d{3})/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(/,/g, '.')
}

export function parseMoney(raw: string, options: { allowNegative: boolean }): MoneyResult {
  return parsePlain(plainNumber(raw.trim()), options)
}

/** `parseMoney` for text already in the "." form. */
function parsePlain(s: string, { allowNegative }: { allowNegative: boolean }): MoneyResult {
  if (s === '') return { ok: false, reason: 'empty' }
  if (!/^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return { ok: false, reason: 'format' }
  const value = Number(s)
  if (value < 0 && !allowNegative) return { ok: false, reason: 'negative' }
  if (Math.abs(value) > MONEY_MAX) return { ok: false, reason: 'range' }
  return { ok: true, value: Object.is(value, -0) ? 0 : value }
}

/**
 * Parse a typed amount that may add or subtract terms, e.g. `12.50+3` or `40-5.25`.
 * Only digits, `.`, `,`, `+` and `-` are read (no evaluator); each term follows the
 * parseMoney format. The sum is worked in whole cents so it never drifts, then
 * checked like a single amount. `expr` is true when more than one term was typed.
 */
export function parseAmount(raw: string, { allowNegative }: { allowNegative: boolean }): MoneyResult & { expr?: boolean } {
  const s = plainNumber(raw.trim().replace(/\s*([+-])\s*/g, '$1'))
  if (!/[+-]/.test(s.slice(1))) return parsePlain(s, { allowNegative })
  const terms = s.match(/[+-]?[^+-]*/g)!.filter(t => t !== '')
  if (terms.some(t => !/^[+-]?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(t))) return { ok: false, reason: 'format' }
  let cents = 0
  for (const term of terms) {
    const r = parsePlain(term.replace(/^\+/, ''), { allowNegative: true })
    if (!r.ok) return r
    cents += Math.round(r.value * 100)
  }
  const value = cents / 100
  if (value < 0 && !allowNegative) return { ok: false, reason: 'negative' }
  if (Math.abs(value) > MONEY_MAX) return { ok: false, reason: 'range' }
  return { ok: true, value: Object.is(value, -0) ? 0 : value, expr: true }
}

/** Field-level message in the digital_accessibility.md format. */
export function moneyError(field: string, r: Exclude<MoneyResult, { ok: true }>, example: string): string {
  switch (r.reason) {
    case 'empty': return t('err_empty', field)
    case 'negative': return t('err_negative', field)
    case 'range': return t('err_range', field, MONEY_MAX.toLocaleString())
    default: return t('err_format', field, example)
  }
}

/** Allowed date range for amounts: Jan 1 1970 to one year from today (lower limit 1970 since 2026-11-11, for imports). */
export function dateBounds(today: Date): { min: string; max: string } {
  const max = new Date(today)
  max.setFullYear(max.getFullYear() + 1)
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { min: '1970-01-01', max: iso(max) }
}

/** Name → id segment (CLAUDE.md id convention): lowercase, every run of other characters becomes '-'. */
export const slug = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')
