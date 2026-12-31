import { parseIso } from '../../budget/tree'
import { dateLocale, t } from '../../i18n'

/** Sheet names listed in a message before "and {n} more". */
const MAX_NAMED_SHEETS = 3

/** "Jan", "Jan and Feb", "Jan, Feb, Mar and 9 more". */
export function sheetList(names: string[]): string {
  const shown = names.slice(0, MAX_NAMED_SHEETS)
  const more = names.length - shown.length
  if (more > 0) return t('and_n_more', shown.join(', '), more)
  return shown.length > 1 ? t('and_last', shown.slice(0, -1).join(', '), shown[shown.length - 1]) : shown.join('')
}

export const LOST_VALUES_TITLE = t('maybe_missing')

/** Review warning for an ODS file with empty cells under merges in its amount area (plan step 13a). */
export function lostValuesText(cells: number, sheets: string[]): string {
  const where = sheets.length ? ' ' + t('lost_values_sheets', sheetList(sheets)) : ''
  return `${t('lost_cells', cells)}${where} ${t('lost_why')}`
}

/** Shortest run of months written as "January to March". */
const MONTH_RUN_MIN = 3

/** "Sep 1 to Sep 30" (the year is added when the two differ). */
export function rangeText(from: string, to: string): string {
  const part = (iso: string) => parseIso(iso).toLocaleDateString(dateLocale, { month: 'short', day: 'numeric' })
  return from.slice(0, 4) === to.slice(0, 4) ? t('range_to', part(from), part(to)) : t('short_range_years', part(from), from.slice(0, 4), part(to), to.slice(0, 4))
}

const long = (month: number) => new Date(2000, month - 1, 1).toLocaleDateString(dateLocale, { month: 'long' })

/** [1, 2, 3, 5] → "January to March, May". */
export function monthsText(months: number[]): string {
  const ms = [...months].sort((a, b) => a - b)
  const out: string[] = []
  for (let i = 0; i < ms.length; i++) {
    let j = i
    while (ms[j + 1] === ms[j] + 1) j++
    out.push(j - i + 1 >= MONTH_RUN_MIN ? t('range_to', long(ms[i]), long(ms[j])) : ms.slice(i, j + 1).map(long).join(', '))
    i = j
  }
  return out.join(', ')
}

/** Titles of the grouped things to check (0017 Q8), by kind and count. */
export const CHECK_TITLES: Record<string, (n: number) => string> = {
  outsideDates: n => t('chk_outsideDates', n),
  unnamed: n => t('chk_unnamed', n),
  newIncidentals: n => t('chk_newIncidentals', n),
  sameName: n => t('chk_sameName', n),
  sheetName: n => t('chk_sheetName', n),
  overlap: n => t('chk_overlap', n),
  toMisc: n => t('chk_toMisc', n),
  keepsEstimate: n => t('chk_keepsEstimate', n),
  badTime: n => t('chk_badTime', n),
}
