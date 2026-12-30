import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Headings (Wyrcan Design System). Bundled, so it works offline and under the CSP's font-src 'self'.
import '@fontsource/fraunces/latin-600-italic.css'
import '@fontsource/fraunces/latin-ext-600-italic.css'
import './styles/tokens.css'
import './index.css'
import './App.css'
import './styles/glow.css'
import App from './App.tsx'
import { AppSignIn } from './components/AppSignIn'
import { readRequest, type HandoffRequest } from './storage/sync/handoff'
import { redirectResult } from './storage/sync/googleSheets'
import { seedCategories } from './storage/seed'
import { startTheme } from './theme'
import { ErrorBoundary, StartupError } from './components/ErrorBoundary'

startTheme()
const root = createRoot(document.getElementById('root')!)

/** Plain-language reason the database couldn't open (security-v0.2 8.1). */
function startupMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : ''
  if (name === 'QuotaExceededError') return 'Your device is out of storage space. Free up some space, then reload the page.'
  if (name === 'VersionError') return 'This copy of the app is older than your saved data. Reload the page to get the latest version.'
  if (name === 'DatabaseClosedError' || name === 'OpenFailedError' || name === 'InvalidStateError' || name === 'MissingAPIError')
    return 'Your browser is blocking storage for this app, for example in a private window. Open the app in a normal window, then reload.'
  return 'Your budget data couldn’t be opened. Reload the page to try again. If this keeps happening, export a backup from another device or browser where the app works.'
}

const HANDOFF_KEY = 'sb-app-signin'

/** The Android app's sign-in request: from the address, or kept across the trip to Google and back. */
function appSignInRequest(): HandoffRequest | null {
  const asked = readRequest(location.hash)
  if (asked) { sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(asked)); history.replaceState(null, '', location.pathname); return asked }
  if (redirectResult()?.returnTo !== 'app') return null
  return JSON.parse(sessionStorage.getItem(HANDOFF_KEY) ?? 'null') as HandoffRequest | null
}

const handoff = appSignInRequest()
if (handoff) root.render(<StrictMode><AppSignIn request={handoff} /></StrictMode>)
else seedCategories()
  .then(() => {
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    )
  })
  .catch(err => {
    console.error('Startup error:', err instanceof Error ? `${err.name}: ${err.message}` : 'unknown')
    root.render(<StartupError message={startupMessage(err)} />)
  })
