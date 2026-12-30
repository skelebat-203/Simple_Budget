// Mode (light or dark) and theme (Default or Glow). Both belong to this device, so they are kept in localStorage and never synced.
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

export type Mode = 'device' | 'light' | 'dark'
export type Theme = 'default' | 'glow'

const MODE_KEY = 'sb-mode'
const THEME_KEY = 'sb-theme'
const dark = matchMedia('(prefers-color-scheme: dark)')

function read(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch { /* blocked storage: the choice lasts until the page closes */ }
}

export function savedMode(): Mode {
  const m = read(MODE_KEY)
  return m === 'light' || m === 'dark' ? m : 'device'
}
export function savedTheme(): Theme {
  return read(THEME_KEY) === 'glow' ? 'glow' : 'default'
}

/** Puts the choices in use on <html> (tokens.css and glow.css read them) and matches the browser's and phone's bars. */
function apply(mode: Mode, theme: Theme) {
  const isDark = mode === 'dark' || (mode === 'device' && dark.matches)
  const root = document.documentElement
  root.dataset.mode = isDark ? 'dark' : 'light'
  root.dataset.theme = theme
  const background = getComputedStyle(root).getPropertyValue('--color-background-page').trim()
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(m => { m.content = background })
  // Android: the style is named for the background it sits on.
  if (Capacitor.isNativePlatform()) void SystemBars.setStyle({ style: isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
}

export function setMode(mode: Mode) {
  write(MODE_KEY, mode === 'device' ? null : mode)
  apply(mode, savedTheme())
}
export function setTheme(theme: Theme) {
  write(THEME_KEY, theme === 'default' ? null : theme)
  apply(savedMode(), theme)
}

/** At startup, and again whenever the device changes between light and dark. */
export function startTheme() {
  apply(savedMode(), savedTheme())
  dark.addEventListener('change', () => apply(savedMode(), savedTheme()))
}
