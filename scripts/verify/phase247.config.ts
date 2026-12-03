import { defineConfig } from '@playwright/test'
import base from '../../playwright.config'

// Runs the original acceptance drivers against the already served production build.
// Example: PHASE247_URL=http://127.0.0.1:4173/game/ npx playwright test \
//   -c scripts/verify/phase247.config.ts integrated-driving --output=/tmp/phase247-run
if (!process.env.PHASE247_URL) throw new Error('Set PHASE247_URL to the running game directory')
const address = new URL(process.env.PHASE247_URL)
if (!['https:', 'http:'].includes(address.protocol) || address.search || address.hash ||
    address.username || address.password) throw new Error('Use a clean HTTP(S) directory URL')
if (!address.pathname.endsWith('/')) address.pathname += '/'

export default defineConfig({
  ...base,
  testDir: '../../tests/e2e',
  webServer: undefined,
  use: {
    ...base.use,
    baseURL: address.href,
    proxy: address.protocol === 'https:' && process.env.HTTPS_PROXY
      ? {server: process.env.HTTPS_PROXY} : undefined,
    storageState: process.env.PHASE247_STORAGE_STATE,
    trace: 'off',
    video: process.env.PHASE247_VIDEO === '1' ? {mode:'on',size:{width:640,height:384}} : 'off',
  },
})
