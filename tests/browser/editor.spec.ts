import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
test('open the bundled application offline', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => {
    console.log(e)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await expect(page.locator('#rename')).toContainText('Cedar House')
  await page.waitForTimeout(1700)
  await page.screenshot({ path: 'docs/editor.png' })
  expect(errors).toEqual([])
})
