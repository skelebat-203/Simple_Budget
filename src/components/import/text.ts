/** Sheet names listed in a message before "and {n} more". */
const MAX_NAMED_SHEETS = 3

/** "1 purchase", "3 purchases". */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** "Jan", "Jan and Feb", "Jan, Feb, Mar and 9 more". */
export function sheetList(names: string[]): string {
  const shown = names.slice(0, MAX_NAMED_SHEETS)
  const more = names.length - shown.length
  if (more > 0) return `${shown.join(', ')} and ${more} more`
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}` : shown.join('')
}

export const LOST_VALUES_TITLE = 'Some values may be missing'

/** Review warning for an ODS file with empty cells under merges in its amount area (plan step 13a). */
export function lostValuesText(cells: number, sheets: string[]): string {
  const where = sheets.length ? ` ${sheets.length === 1 ? 'Sheet' : 'Sheets'}: ${sheetList(sheets)}.` : ''
  return `This .ods file has ${plural(cells, 'cell')} that ${cells === 1 ? 'looks' : 'look'} empty because of merged cells.${where} LibreOffice can drop values under merges when it saves. Totals may be too low. Check the totals below, or save the file as .xlsx and import that.`
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** Shortest run of months written as "January to March". */
const MONTH_RUN_MIN = 3

/** "Sep 1 to Sep 30" (the year is added when the two differ). */
export function rangeText(from: string, to: string): string {
  const part = (iso: string) => `${MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`
  return from.slice(0, 4) === to.slice(0, 4) ? `${part(from)} to ${part(to)}` : `${part(from)}, ${from.slice(0, 4)} to ${part(to)}, ${to.slice(0, 4)}`
}

/** [1, 2, 3, 5] → "January to March, May". */
export function monthsText(months: number[]): string {
  const ms = [...months].sort((a, b) => a - b)
  const out: string[] = []
  for (let i = 0; i < ms.length; i++) {
    let j = i
    while (ms[j + 1] === ms[j] + 1) j++
    out.push(j - i + 1 >= MONTH_RUN_MIN ? `${MONTHS_LONG[ms[i] - 1]} to ${MONTHS_LONG[ms[j] - 1]}` : ms.slice(i, j + 1).map(m => MONTHS_LONG[m - 1]).join(', '))
    i = j
  }
  return out.join(', ')
}

/** Titles of the grouped things to check (0017 Q8), by kind and count. */
export const CHECK_TITLES: Record<string, (n: number) => string> = {
  outsideDates: n => `${plural(n, 'cell')} ${n === 1 ? 'has a date' : 'have dates'} outside the allowed years, so ${n === 1 ? 'it is' : 'they are'} not imported`,
  unnamed: n => `${plural(n, 'sheet')} ${n === 1 ? 'has' : 'have'} rows with amounts but no name, so they are not imported`,
  newIncidentals: n => `${plural(n, 'row')} ${n === 1 ? 'is a new item' : 'are new items'} under Incidentals`,
  sameName: n => `${plural(n, 'name')} ${n === 1 ? 'is' : 'are'} under different parents`,
  sheetName: n => `${plural(n, 'sheet name')} ${n === 1 ? 'does' : 'do'} not match ${n === 1 ? 'its' : 'their'} dates`,
  overlap: n => `${plural(n, 'row')} may be counted twice`,
  toMisc: n => `${plural(n, 'row')} ${n === 1 ? 'goes' : 'go'} to a Miscellaneous item`,
  keepsEstimate: n => `${plural(n, 'row')} ${n === 1 ? 'keeps' : 'keep'} the estimate the app has`,
  badTime: n => `${plural(n, 'time')} could not be read`,
}
