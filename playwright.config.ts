import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 75000,
  use: {
    viewport: { width: 1440, height: 900 },
    channel: process.env.CHROME_CHANNEL || undefined,
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
})
