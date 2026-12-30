import type { CapacitorConfig } from '@capacitor/cli'

// The Android app wraps the same web build. appId can't change once the app is published.
const config: CapacitorConfig = {
  appId: 'dev.wyrcan.simplebudget',
  appName: 'Simple Budget',
  webDir: 'dist',
}

export default config
