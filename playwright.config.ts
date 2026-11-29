import { defineConfig } from '@playwright/test'

const port = 4173
const path = process.env.VITE_BASE_PATH
const baseURL = `http://127.0.0.1:${port}${path?.startsWith('/') ? path : '/'}`

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  workers: 1,
  use: {
    baseURL,
    browserName: 'chromium',
    viewport: { width: 800, height: 500 },
    deviceScaleFactor: 1,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
    screenshot: 'only-on-failure',
    trace: { mode: 'retain-on-failure', screenshots: false },
  },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    timeout: 30_000,
  },
})
