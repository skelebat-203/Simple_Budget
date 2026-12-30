import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// Production-only Content Security Policy (security-v0.2 4.1). The dev server
// injects inline scripts for hot reload, so it isn't applied there. Hosting
// must still send this as a header, plus frame-ancestors (security-v0.2 5.1).
const CSP = [
  "default-src 'self'",
  // Google sign-in and the Picker for sync: exact hosts only, no wildcards (0015 §7.1).
  "script-src 'self' https://accounts.google.com/gsi/client https://apis.google.com",
  // 'unsafe-inline' for styles only: Google's Picker and sign-in add inline styles, and without them the Picker's file list is invisible (D005).
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://sheets.googleapis.com https://www.googleapis.com",
  "frame-src https://accounts.google.com https://docs.google.com",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

const cspMeta = (): Plugin => ({
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
})
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// The app is served at the root of budget.wyrcan.dev; BASE_PATH is only for serving it under a folder.
const BASE_PATH = process.env.BASE_PATH ?? '/'

// The app shows its version (package.json) at the top of the page.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// The dev server watches only what the app is built from. The project folder also holds the Android tools
// (about a million files), git worktrees and docs, which used up the system's file watchers (ENOSPC).
const WATCH_IGNORED = ['**/tools/**', '**/.worktrees/**', '**/docs/**', '**/dist/**']

export default defineConfig({
  base: BASE_PATH,
  server: { watch: { ignored: WATCH_IGNORED } },
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    cspMeta(),
    VitePWA({
      // 'prompt': a new version waits until the person taps Reload in the app (src/pwa.ts), so a page is never reloaded under a half-filled form.
      registerType: 'prompt',
      manifest: {
        name: 'Simple Budget',
        short_name: 'Budget',
        description: 'So simple my partner will use it.',
        theme_color: '#1f1340',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: BASE_PATH,
        scope: BASE_PATH,
        icons: [
          // The dark wallet: an installed icon can't follow light or dark mode. The tab icon (favicon.svg) does.
          { src: `${BASE_PATH}icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${BASE_PATH}icon-512.png`, sizes: '512x512', type: 'image/png' },
          { src: `${BASE_PATH}icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
      },
    }),
  ],
})
