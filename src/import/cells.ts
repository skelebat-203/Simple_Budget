// Cell text rules: amounts, header dates, times and names (0013 §3, §4).
import { cleanName, expandName, MONEY_MAX } from '../budget/validate'
import type { Cell } from './grid'

/** No amount (empty, zero), an amount, or text that isn't one. */
export type Amount = { kind: 'none' } | { kind: 'value'; value: number } | { kind: 'bad'; text: string; error?: true }

const MONEY_TEXT = /^-?(\d+(\.\d*)?|\.\d+)$/
/** A spreadsheet error value: `#REF!`, `#DIV/0!`, `#N/A`, `#VALUE!` and so on, or LibreOffice's `Err:502` (0017 check 16). */
export const ERROR_TEXT = /^(#[A-Z0-9/]+[!?]|#N\/A|Err:\d+)$/i
/** Text that means "no amount" (0017 §5, check 15). */
const NO_AMOUNT = /^(n\/?a|none)$/i

/**
 * Amount in a cell (0013 §3.4): strip `$`, spaces, thousands commas, a leading `_(` and a
 * trailing `_)`; `$-135.50` and `(135.50)` are negative; empty and `$0.00` mean no amount.
 * Text that still isn't a plain number (a formula such as `=1+2`, a note) is never evaluated.
 */
export function parseAmount(cell: Cell | undefined): Amount {
  if (cell == null) return { kind: 'none' }
  let n: number
  if (typeof cell.v === 'number') n = cell.v
  else if (ERROR_TEXT.test(cell.v.trim())) return { kind: 'bad', text: cell.v.trim(), error: true }
  else {
    let s = cell.v.replace(/^_\(|_\)$/g, '').replace(/[\s$,]/g, '').replace(/[−–—]/g, '-')
    if (s === '' || s === '-' || NO_AMOUNT.test(s)) return { kind: 'none' }
    let neg = false
    if (/^[^-]+-$/.test(s)) s = `-${s.slice(0, -1)}`
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1) }
    if (!MONEY_TEXT.test(s)) return { kind: 'bad', text: cell.v.trim() }
    n = Number(s) * (neg ? -1 : 1)
  }
  if (!Number.isFinite(n) || Math.abs(n) > MONEY_MAX) return { kind: 'bad', text: String(cell.v).trim() }
  const value = Math.round(n * 100) / 100
  return value === 0 ? { kind: 'none' } : { kind: 'value', value: Object.is(value, -0) ? 0 : value }
}

export interface MonthDay { month: number; day: number }

const validMD = (month: number, day: number) => month >= 1 && month <= 12 && day >= 1 && day <= 31

/** `MM/DD - MM/DD` → the first and last dates of a week header. */
export function weekRange(s: string): { from: MonthDay; to: MonthDay } | undefined {
  const m = /^(\d{1,2})\/(\d{1,2})\s*-\s*(\d{1,2})\/(\d{1,2})$/.exec(s.trim())
  if (!m) return undefined
  const [a, b, c, d] = m.slice(1).map(Number)
  return validMD(a, b) && validMD(c, d) ? { from: { month: a, day: b }, to: { month: c, day: d } } : undefined
}

/** `MM/DD` (a week sheet's day header). */
export function monthDay(s: string): MonthDay | undefined {
  const m = /^(\d{1,2})\/(\d{1,2})$/.exec(s.trim())
  if (!m) return undefined
  const [month, day] = [Number(m[1]), Number(m[2])]
  return validMD(month, day) ? { month, day } : undefined
}

/** `MM/DD/YYYY` (or `YYYY-MM-DD`) → ISO date, only when the date exists. */
export function fullDate(s: string): string | undefined {
  const t = s.trim()
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t)
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t)
  const parts = us ? [us[3], us[1], us[2]] : iso ? [iso[1], iso[2], iso[3]] : undefined
  return parts && isoOf(Number(parts[0]), Number(parts[1]), Number(parts[2]))
}

const pad = (n: number) => String(n).padStart(2, '0')

/** ISO date for a year, month and day, or undefined when the day doesn't exist (e.g. 02/30). */
export function isoOf(y: number, m: number, d: number): string | undefined {
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : undefined
}

/** `9:32 AM`, `5:10 pm`, `17:10` → minutes after midnight. */
export function timeOfDay(s: string): number | undefined {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?$/.exec(s.trim())
  if (!m) return undefined
  let h = Number(m[1])
  const min = Number(m[2])
  if (min > 59) return undefined
  if (m[3]) {
    if (h < 1 || h > 12) return undefined
    h = (h % 12) + (/p/i.test(m[3]) ? 12 : 0)
  } else if (h > 23) return undefined
  return h * 60 + min
}

/** Known misspellings in imported names (0017 §7): whole words, any case. Two-word entries are phrases. */
const MISSPELLINGS: [string[], string][] = [
  [['Expence'], 'Expense'], [['Expences'], 'Expenses'], [['Budjet', 'Buget'], 'Budget'], [['Incom', 'Incume'], 'Income'],
  [['Savins', 'Saveings'], 'Savings'], [['Reciept'], 'Receipt'], [['Balence', 'Ballance'], 'Balance'], [['Catagory', 'Catergory'], 'Category'],
  [['Transacton', 'Tranaction'], 'Transaction'], [['Reimbursment'], 'Reimbursement'], [['Dedutible', 'Deductable'], 'Deductible'],
  [['Subscripton', 'Subcription', 'Subsciption'], 'Subscription'], [['Miscellaneus', 'Miscelaneous', 'Miscellanious'], 'Miscellaneous'],
  [['Intrest'], 'Interest'], [['Morgage', 'Mortage'], 'Mortgage'], [['Insurence', 'Insurrance'], 'Insurance'], [['Aquisition'], 'Acquisition'],
  [['Maintainance', 'Maintenence'], 'Maintenance'], [['Elecricity', 'Electrisity'], 'Electricity'], [['Utilites', 'Utilties'], 'Utilities'],
  [['Grocerys', 'Grocerie', 'Grosery'], 'Groceries'], [['Furnature'], 'Furniture'], [['Apartement'], 'Apartment'], [['Plumbling'], 'Plumbing'],
  [['Refridgerator'], 'Refrigerator'], [['Cleening', 'Cleanning'], 'Cleaning'], [['Laundary'], 'Laundry'], [['Toiletrys'], 'Toiletries'],
  [['Cosmetcs'], 'Cosmetics'], [['Hair cut'], 'Haircut'], [['Entertianment', 'Entertainmnet'], 'Entertainment'],
  [['Restaraunt', 'Resturant'], 'Restaurant'], [['Gim'], 'Gym'], [['Vacaton', 'Vaccation'], 'Vacation'], [['Chairity', 'Charrity'], 'Charity'],
  [['Donaton'], 'Donation'], [['Gifs', 'Giftss'], 'Gifts'], [['Transportaion', 'Transporation'], 'Transportation'],
  [['Gasolene', 'Gasolin'], 'Gasoline'], [['Parkin'], 'Parking'], [['Registraton'], 'Registration'], [['Prescripton', 'Perscription'], 'Prescription'],
  [['Pharmacey', 'Farmacy'], 'Pharmacy'], [['Dentis'], 'Dentist'], [['Physican', 'Physcian'], 'Physician'], [['Medicin'], 'Medicine'],
  [['Medicaton'], 'Medication'], [['Chiropractr'], 'Chiropractor'], [['Accomodation'], 'Accommodation'], [['Occassional'], 'Occasional'],
  [['Necesary', 'Neccessary'], 'Necessary'], [['Reccuring', 'Recuring'], 'Recurring'], [['Withdrawl'], 'Withdrawal'], [['Deposite'], 'Deposit'],
  [['Dividen'], 'Dividend'], [['Retirment'], 'Retirement'], [['Investmant'], 'Investment'], [['Emergancy'], 'Emergency'], [['Tuiton'], 'Tuition'],
  [['Child care'], 'Childcare'], [['Alimoney'], 'Alimony'], [['Taxs'], 'Taxes'], [['Payrol'], 'Payroll'], [['Sallary', 'Salery'], 'Salary'],
  [['Bonous'], 'Bonus'], [['Overdraught'], 'Overdraft'], [['Allowence'], 'Allowance'], [['Beneficary'], 'Beneficiary'], [['Liabilty'], 'Liability'],
]
const WORD_EDGE = ['(?<![\\p{L}\\p{N}])', '(?![\\p{L}\\p{N}])']
const MISSPELLING_RES = MISSPELLINGS.flatMap(([wrongs, right]) => wrongs.map(w => ({
  re: new RegExp(WORD_EDGE[0] + w.replace(' ', '\\s+') + WORD_EDGE[1], 'giu'), right,
})))

/** British spellings that match their US form (0017 §7). Only the key changes; the name is kept as written. */
const BRITISH: Record<string, string> = {
  licence: 'license', utilisation: 'utilization', paycheque: 'paycheck', theatre: 'theater', defence: 'defense', programme: 'program',
}
const BRITISH_RE = new RegExp(`${WORD_EDGE[0]}(${Object.keys(BRITISH).join('|')})${WORD_EDGE[1]}`, 'giu')

/** Acronyms an ALL CAPS name keeps (0017 check 9); words with a digit (401K, 403B) are kept too. */
const ACRONYMS = new Set(['IRA', 'HSA', 'FSA', 'HOA', 'IRS', 'DMV', 'ATM', 'TV', 'PC', 'US', 'USA', 'UK', 'CD', 'ID', 'ATV', 'RV', 'HVAC', 'ISP', 'VPN'])

/** "GAS BILL" → "Gas Bill", "ROTH IRA" → "Roth IRA"; a name with any lower-case letter is left as it is. */
function unCaps(s: string): string {
  if (/\p{Ll}/u.test(s) || !/\p{Lu}{2}/u.test(s)) return s
  return s.replace(/[\p{L}\p{N}']+/gu, w => (ACRONYMS.has(w) || /\d/.test(w) ? w : w[0] + w.slice(1).toLowerCase()))
}

/** A trailing due day such as "8th" or "11th / 13th". */
const DUE_DAY = /\s+(\d{1,2}(?:st|nd|rd|th)(?:\s*\/\s*\d{1,2}(?:st|nd|rd|th))*)\s*$/i

const stripAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC')

/**
 * Sheet name → app name (0017 §5): an ALL CAPS name in Title Case, curly quotes and odd dashes made plain, leading bullets and
 * trailing punctuation dropped, the shared abbreviations and the known misspellings fixed, then
 * the app's name rules. Text in brackets stays. A trailing due day is split off, for the purchase description.
 */
export function importNameParts(raw: string): { name: string; due?: string } {
  let s = expandName(unCaps(raw).replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[‐‑‒–—―]/g, '-'))
  for (const { re, right } of MISSPELLING_RES) s = s.replace(re, w => (w[0] === w[0].toLowerCase() && w[0] !== w[0].toUpperCase() ? right[0].toLowerCase() + right.slice(1) : right))
  s = s.replace(/^[-•*·]+\s*/, '').replace(/[.,;:]+$/, '')
  const due = DUE_DAY.exec(s)?.[1]
  if (due) s = s.replace(DUE_DAY, '')
  return { name: cleanName(s), ...(due ? { due } : {}) }
}

/** The app name of a sheet name (importNameParts without the due day). */
export const importName = (raw: string) => importNameParts(raw).name

/**
 * Matching key (0017 §5, checks 1 to 4 and Q13): ignores case, accents, spaces, punctuation and
 * text in brackets ("Medical Insurance (ck)" is "Medical Insurance"); "&" is "and"; British
 * spellings match their US form. When only brackets are left, their text is the key.
 */
export function nameKey(name: string): string {
  const flat = (t: string) => stripAccents(t).toLowerCase().replace(/&/g, ' and ').replace(BRITISH_RE, w => BRITISH[w.toLowerCase()]).replace(/[^\p{L}\p{N}]+/gu, '')
  let outside = name
  for (let prev = ''; prev !== outside;) { prev = outside; outside = outside.replace(/\([^()]*\)/g, ' ') }
  return flat(outside.replace(/[()]/g, ' ')) || flat(name)
}

/** Which of two spellings of one name to keep: the accented form, then the US spelling (0017 §5, check 4 and §7). */
export function nameRank(name: string): number {
  BRITISH_RE.lastIndex = 0
  return (stripAccents(name) !== name ? 2 : 0) + (BRITISH_RE.test(name) ? 0 : 1)
}
