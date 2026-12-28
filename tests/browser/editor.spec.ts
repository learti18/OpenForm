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

test('open the example assembly with linked parts, labels and isolated editing', async ({
  page,
}) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await page.locator('#file').setInputFiles(resolve('examples/Alder.openform'))
  await expect(page.locator('#rename')).toContainText('Alder Sideboard')
  await expect(page.locator('#dimensions')).toContainText('1800 mm')
  await expect(page.locator('#dimensions')).toContainText('460 mm')
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'docs/alder.png' })
  await page.mouse.dblclick(600, 470)
  await expect(page.locator('#scope')).toContainText('Group 1')
  await page.keyboard.press('Escape')
  await expect(page.locator('#scope')).toBeEmpty()
})
