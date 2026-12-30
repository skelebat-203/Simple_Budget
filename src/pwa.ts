import { registerSW } from 'virtual:pwa-register'

/**
 * Service worker updates. A new version waits until the person taps Reload (never an automatic reload,
 * which could lose a half-filled form). The app also asks for a new version whenever it is shown again,
 * so an installed app that is never closed still finds one.
 */
let registration: ServiceWorkerRegistration | undefined
let applyUpdate: ((reload?: boolean) => Promise<void>) | undefined
const listeners = new Set<() => void>()

/** Calls `onReady` when a new version has been downloaded. Returns the stop function. */
export function watchForUpdates(onReady: () => void): () => void {
  listeners.add(onReady)
  applyUpdate ??= registerSW({
    immediate: true, // the page has already finished loading when this runs
    onNeedRefresh: () => listeners.forEach(f => f()),
    onRegisteredSW: (_url, r) => { registration = r },
  })
  const onVisible = () => { if (document.visibilityState === 'visible') registration?.update().catch(() => { /* offline: try again next time */ }) }
  document.addEventListener('visibilitychange', onVisible)
  return () => { listeners.delete(onReady); document.removeEventListener('visibilitychange', onVisible) }
}

/** Switches to the waiting version and reloads the page. */
export const reloadForUpdate = () => applyUpdate?.(true)
