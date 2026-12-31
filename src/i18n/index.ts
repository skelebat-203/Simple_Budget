// Every translatable word the app shows lives in strings.json, in English. The Android build turns it into
// string resources (android/app/build.gradle), which Play translates, and AppStringsPlugin hands them back
// in the phone's language. English is the fallback, and the only language of the web app.
import { Capacitor, registerPlugin } from '@capacitor/core'
import updates from '../updates/updates.json'
import english from './strings.json'

export type StringKey = keyof typeof english

interface Loaded { lang: string; strings: Record<string, string> }
const AppStrings = registerPlugin<{ load(options: { keys: string[] }): Promise<Loaded> }>('AppStrings')

/** The release notes and known issues, keyed as build.gradle keys them, and found again by their English text. */
const notes = Object.fromEntries([
  ...updates.releases.flatMap(r => r.changes.map((text, i) => [`update_${r.version.replace(/\W/g, '_')}_${i}`, text])),
  ...(updates.knownIssues as { id: string; text: string }[]).map(k => [`issue_${k.id.replace(/\W/g, '_')}`, k.text]),
]) as Record<string, string>
const noteKeys = new Map(Object.entries(notes).map(([key, text]) => [text, key]))

const FALLBACK_LOCALE = 'en-US'
let strings: Record<string, string> = { ...english, ...notes }
/** Language of the words on screen. */
export let lang = 'en'
/** Locale for month and day names: the phone's when it speaks the language on screen, so dates never mix languages. */
export let dateLocale = FALLBACK_LOCALE

const deviceLocale = () => (typeof navigator === 'undefined' ? undefined : navigator.language) || FALLBACK_LOCALE
const sameLanguage = (a: string, b: string) => a.split('-')[0] === b.split('-')[0]

/** Call once before any module that uses `t` at load time is imported. */
export async function loadStrings(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      const loaded = await AppStrings.load({ keys: [...Object.keys(english), ...Object.keys(notes)] })
      strings = { ...strings, ...loaded.strings }
      lang = loaded.lang
    } catch { /* English stays. */ }
  }
  dateLocale = sameLanguage(deviceLocale(), lang) ? deviceLocale() : lang === 'en' ? FALLBACK_LOCALE : lang
  if (typeof document !== 'undefined') document.documentElement.lang = lang
}

/** A release note or known issue in the phone's language. */
export const note = (text: string) => strings[noteKeys.get(text) ?? ''] ?? text

/** The string for `key`, with %1$s, %2$s… filled in. A translation may use them in any order. */
export function t(key: StringKey, ...args: (string | number)[]): string {
  return (strings[key] ?? english[key]).replace(/%(\d)\$s/g, (whole, n) => String(args[Number(n) - 1] ?? whole))
}
