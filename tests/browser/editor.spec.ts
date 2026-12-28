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

test('camera modes, true iso, field of view and history, zoom window and walking', async ({
  page,
}) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  const click = async (s: string) =>
    page
      .locator('[data-action="' + s + '"]')
      .first()
      .click()
  const camera = async (s: string) => {
    await click('Camera')
    await click(s)
  }
  const save = async (name: string) => {
    await click('View')
    await click('Scenes')
    await click('saveView')
    await page.locator('dialog input').fill(name)
    await page.locator('dialog .primary').click()
    return page.evaluate(() => JSON.parse(localStorage.getItem('openform.v1.model')!).views.at(-1))
  }
  await expect(page.locator('#projection')).toHaveText('Perspective')
  await camera('Standard')
  await click('view:Iso')
  const iso = await save('Iso')
  expect(iso.fov).toBe(35)
  const dir = iso.eye.map((v: number, i: number) => v - iso.target[i])
  expect(dir[0]).toBeCloseTo(dir[1], 5)
  expect(dir[0]).toBeCloseTo(dir[2], 5)
  await camera('TwoPoint')
  const level = await save('Level')
  expect(level.twoPoint).toBe(true)
  expect(level.eye[1]).toBeCloseTo(level.target[1], 6)
  await camera('Parallel')
  await camera('previous')
  await expect(page.locator('#projection')).toHaveText('Two-point')
  await camera('next')
  await expect(page.locator('#projection')).toHaveText('Parallel')
  const z = await save('Full')
  await camera('nav:Zoom Window')
  await page.mouse.move(405, 315)
  await page.mouse.down()
  await page.mouse.move(720, 625)
  await page.mouse.up()
  expect((await save('Zoom')).zoom).toBeGreaterThan(z.zoom)
  await camera('lens')
  await page.locator('dialog input').fill('52')
  await page.locator('dialog .primary').click()
  expect((await save('Wide')).fov).toBe(52)
  await camera('nav:Walk')
  await page.keyboard.down('w')
  await page.waitForTimeout(320)
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  expect((await save('Moved')).eye).not.toEqual(z.eye)
})

test('perspective positions the eye and aligns the view with a vertical face', async ({ page }) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  const click = async (s: string) =>
    page
      .locator('[data-action="' + s + '"]')
      .first()
      .click()
  await click('Camera')
  await page.screenshot({ path: 'docs/camera.png' })
  await click('Standard')
  await click('view:Top')
  await click('Camera')
  await click('position')
  await page.locator('dialog input').fill('1.65m')
  await page.locator('dialog .primary').click()
  await page.mouse.click(605, 455)
  await expect(page.locator('#hint b')).toHaveText('Look Around')
  await page.mouse.move(605, 455)
  await page.mouse.down()
  await page.mouse.move(700, 405, { steps: 3 })
  await page.mouse.up()
  await page.keyboard.press('Escape')
  await click('Camera')
  await click('Standard')
  await click('view:Front')
  await click('Camera')
  await click('nav:Align View')
  await page.mouse.click(609, 460)
  await expect(page.locator('#hint b')).toHaveText('Select')
  await click('Tools')
  await page.screenshot({ path: 'docs/tool-menu.png' })
})

test('local photo matching accepts two perpendicular vanishing directions', async ({ page }) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await page.locator('#referencePhoto').setInputFiles(resolve('docs/editor.png'))
  await expect(page.locator('#matching')).toBeVisible()
  const bounds = (await page.locator('#matching').boundingBox())!
  for (const [x, y] of [
    [209, 320],
    [409, 280],
    [209, 480],
    [409, 520],
    [649, 280],
    [849, 320],
    [649, 520],
    [849, 480],
  ])
    await page.mouse.click(bounds.x + x, bounds.y + y)
  await page.locator('#useLens').click()
  await expect(page.locator('#matching')).toBeHidden()
  await expect(page.locator('#notice')).toContainText('58.1°')
  await page.locator('[data-action="Camera"]').click()
  await page.locator('[data-action="clearPhoto"]').click()
  await expect(page.locator('#photo')).toBeHidden()
})

test('two-point lens shift keeps the eye level and survives view history and file recall', async ({
  page,
}) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  const click = async (s: string) =>
    page
      .locator('[data-action="' + s + '"]')
      .first()
      .click()
  const save = async () => {
    await click('View')
    await click('Scenes')
    await click('saveView')
    await page.locator('dialog .primary').click()
    return page.evaluate(() => JSON.parse(localStorage.getItem('openform.v1.model')!).views.at(-1))
  }
  await click('Camera')
  await click('TwoPoint')
  const start = await save()
  await click('Camera')
  await click('shiftLens')
  await page.locator('dialog input').fill('-6%')
  await page.locator('dialog .primary').click()
  const shifted = await save()
  expect(shifted.eye).toEqual(start.eye)
  expect(shifted.target).toEqual(start.target)
  expect(shifted.eye[1]).toBeCloseTo(shifted.target[1], 6)
  expect(shifted.shift).toBe(-0.06)
  await page.mouse.move(20, 22)
  await expect(page.locator('#lensShift')).toHaveValue('-6')
  await page.screenshot({ path: 'docs/two-point.png' })
  await page.locator('#lensShift').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#lensShift')).toHaveValue('-5.9')
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.locator('#lensShift')).toHaveValue('-6')
  await page.reload()
  await click('View')
  await click('Scenes')
  await click('recall:1')
  await expect(page.locator('#lensShift')).toHaveValue('-6')
  await page.keyboard.press('Shift+z')
  await expect(page.locator('#lensShift')).toHaveValue('0')
})

test('placing facade guides in perspective leaves the model geometry unchanged', async ({
  page,
}) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  const move = async (x: number, y: number) => page.mouse.move(x, y)
  const enter = async (s: string) => {
    await page.keyboard.type(s)
    await page.keyboard.press('Enter')
  }
  await page.keyboard.press('t')
  await page.mouse.click(463, 226)
  await move(466, 292)
  await enter('1m')
  await page.mouse.click(402, 337)
  await move(460, 335)
  await enter('1.25m')
  await expect(page.locator('#construction line')).toHaveCount(2)
  await page.keyboard.press('l')
  await move(402, 337)
  await page.mouse.click(462, 331)
  await move(531, 341)
  await move(587, 350)
  await expect(page.locator('#inference')).toHaveAttribute('data-kind', 'Perpendicular')
  await expect(page.locator('#tracking line')).toHaveCount(2)
  await page.screenshot({ path: 'docs/guides.png' })
  await page.keyboard.press('Escape')
  const parts = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('openform.v1.model')!).parts)
  const before = await parts()
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expect(page.locator('#construction line')).toHaveCount(0)
  expect(await parts()).toEqual(before)
})
