import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import type { Project } from '../../src/model'
const model = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('openform.v1.model')!) as Project)
const click = (page: Page, action: string) =>
  page
    .locator('[data-action="' + action + '"]')
    .first()
    .click()
async function enter(page: Page, value: string) {
  await page.keyboard.type(value)
  await page.keyboard.press('Enter')
}
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await click(page, 'File')
  await click(page, 'new')
  await page.locator('dialog .primary').click()
  await expect(page.locator('#rename')).toHaveText('Untitled')
})
async function box(page: Page, dimensions: string, at = '0,0,0', type = 'box') {
  await click(page, 'Tools')
  await click(page, type)
  await page.locator('dialog input').first().fill(dimensions)
  await page.locator('dialog input').last().fill(at)
  await page.locator('dialog .primary').click()
}
test('keyboard modeling with precise measurements, undo and browser recovery', async ({ page }) => {
  await page.keyboard.press('r')
  await page.mouse.click(555, 420)
  await enter(page, '4m, 3m')
  expect((await model(page)).parts).toMatchObject([{ w: 4, d: 3, h: 0 }])
  await page.keyboard.press('Shift+z')
  await page.keyboard.press('p')
  await page.mouse.click(575, 450)
  await enter(page, '250cm')
  expect((await model(page)).parts[0].h).toBe(2.5)
  await page.keyboard.press('Control+z')
  expect((await model(page)).parts[0].h).toBe(0)
  await page.keyboard.press('Control+y')
  await page.reload()
  await expect(page.locator('#rename')).toHaveText('Untitled')
  expect((await model(page)).parts[0].h).toBe(2.5)
  await page.keyboard.press('Control+a')
  await expect(page.locator('.metrics')).toContainText('30 m³')
})
test('a cylindrical through-hole changes the actual volume', async ({ page }) => {
  await box(page, '4, 3, 2')
  await box(page, '1, 4', '0,0,-1', 'cylinder')
  await page.keyboard.press('Control+a')
  await click(page, 'Solids')
  await click(page, 'subtract')
  await expect.poll(async () => (await model(page)).parts.length, { timeout: 10000 }).toBe(1)
  const [part] = (await model(page)).parts
  expect(part.kind).toBe('mesh')
  const stats = await page.locator('.metrics').textContent()
  expect(parseFloat(stats!.split('·')[1])).toBeCloseTo(24 - Math.PI / 2, 2)
  await page.keyboard.press('Control+z')
  expect((await model(page)).parts).toHaveLength(2)
})
test('project, STL, OBJ, GLB and PNG round trip or have valid headers', async ({ page }) => {
  await box(page, '30cm, 20cm, 50mm')
  for (const format of ['save', 'stl', 'obj', 'glb', 'png']) {
    const waiting = page.waitForEvent('download')
    if (format !== 'save') await click(page, 'Export')
    await click(page, format)
    const item = await waiting
    const data = await readFile(await item.path())
    if (format === 'glb') expect(data.toString('ascii', 0, 4)).toBe('glTF')
    else if (format === 'png') expect(data.toString('ascii', 1, 4)).toBe('PNG')
    else {
      await page.keyboard.press('Control+a')
      await page.keyboard.press('Delete')
      await page.locator('#file').setInputFiles({
        name: item.suggestedFilename(),
        mimeType: 'application/octet-stream',
        buffer: data,
      })
      await expect.poll(async () => (await model(page)).parts.length).toBe(1)
      const [part] = (await model(page)).parts
      expect(part.w).toBeCloseTo(0.3)
      expect(part.d).toBeCloseTo(0.2)
      expect(part.h).toBeCloseTo(0.05)
    }
  }
})
test('array, layer visibility and paint', async ({ page }) => {
  await box(page, '1,2,3')
  await click(page, 'paint:#cb955f')
  await click(page, 'Edit')
  await click(page, 'array')
  await page.locator('dialog .primary').click()
  const doc = await model(page)
  expect(doc.parts.map((p) => p.x)).toEqual([0, 1, 2, 3, 4])
  expect(doc.parts.every((p) => p.finish === '#cb955f')).toBe(true)
  await click(page, 'hide:0')
  expect((await model(page)).layers[0].hidden).toBe(true)
  await expect(page.locator('.metrics')).toHaveCount(0)
})

test('push a profile into a vertical wall to cut it', async ({ page }) => {
  await box(page, '6, 0.3, 4')
  await click(page, 'Projection')
  await click(page, 'view:Front')
  await page.keyboard.press('c')
  await page.mouse.click(590, 455)
  await enter(page, '0.75')
  const face = (await model(page)).parts[1]
  expect(face.z).toBeCloseTo(0.15)
  expect(face.w).toBe(1.5)
  await page.keyboard.press('p')
  await page.mouse.click(592, 455)
  await enter(page, '-0.4')
  await expect.poll(async () => (await model(page)).parts.length).toBe(1)
  const [part] = (await model(page)).parts
  expect(part.kind).toBe('mesh')
  const stats = await page.locator('.metrics').textContent()
  expect(parseFloat(stats!.split('·')[1])).toBeCloseTo(7.2 - Math.PI * 0.75 ** 2 * 0.3, 2)
  await page.screenshot({ path: 'docs/opening.png' })
})
test('dragging, revising the size and selecting an individual part', async ({ page }) => {
  await page.keyboard.press('r')
  await page.mouse.move(440, 360)
  await page.mouse.down()
  await page.mouse.move(740, 470, { steps: 4 })
  await page.mouse.up()
  await enter(page, '6, 3')
  expect((await model(page)).parts).toMatchObject([{ w: 6, d: 3 }])
  await page.keyboard.press('Shift+z')
  await page.keyboard.press('p')
  await page.mouse.move(590, 453)
  await page.mouse.down()
  await page.mouse.move(590, 390, { steps: 4 })
  await page.mouse.up()
  const height = (await model(page)).parts[0].h
  expect(height).toBeGreaterThan(0)
  await enter(page, '2')
  expect((await model(page)).parts[0].h).toBe(2)
})

test('linked copies share dimensions until detached', async ({ page }) => {
  await box(page, '1,2,3')
  await click(page, 'Edit')
  await click(page, 'linked')
  await page.locator('[data-field="w"]').fill('18in')
  await page.keyboard.press('Enter')
  expect((await model(page)).parts.map((p) => p.w)).toEqual([0.4572, 0.4572])
  await click(page, 'unique')
  await page.locator('[data-field="w"]').fill('2')
  await page.keyboard.press('Enter')
  expect((await model(page)).parts.map((p) => p.w)).toEqual([0.4572, 2])
})
test('union, intersection and planar stretching of a boolean mesh', async ({ page }) => {
  await box(page, '2,2,2')
  await box(page, '2,2,2', '1,0,0')
  for (const op of ['intersect', 'add']) {
    await page.keyboard.press('Control+a')
    await click(page, 'Solids')
    await click(page, op)
    await expect.poll(async () => (await model(page)).parts.length).toBe(1)
    await expect(page.locator('.metrics')).toContainText(op === 'intersect' ? '4 m³' : '12 m³')
    if (op === 'intersect') await page.keyboard.press('Control+z')
  }
  await click(page, 'Projection')
  await click(page, 'view:Front')
  await page.keyboard.press('p')
  await page.mouse.click(630, 465)
  await enter(page, '0.5')
  await expect(page.locator('.metrics')).toContainText('15 m³')
})

test('a rectangular footprint becomes an editable wall ring', async ({ page }) => {
  await box(page, '5,4,3')
  await click(page, 'Tools')
  await click(page, 'Profiles')
  await click(page, 'walls')
  await page.locator('dialog input').first().fill('200 mm')
  await page.locator('dialog .primary').click()
  await expect.poll(async () => (await model(page)).parts[0].kind).toBe('mesh')
  await expect(page.locator('.metrics')).toContainText('10.32 m³')
  await click(page, 'dims')
  await expect(page.locator('#dimensions text')).toHaveCount(3)
  await click(page, 'View')
  await click(page, 'Scenes')
  await click(page, 'saveView')
  await page.locator('dialog .primary').click()
  await click(page, 'hide:0')
  await click(page, 'View')
  await click(page, 'Scenes')
  await click(page, 'recall:0')
  expect((await model(page)).layers[0].hidden).toBe(false)
})
test('tapered and revolved parts have predictable volumes', async ({ page }) => {
  await box(page, '1,1,1')
  for (const op of ['loft', 'revolve']) {
    await click(page, 'Tools')
    await click(page, 'Profiles')
    await click(page, op)
    await page.locator('dialog .primary').click()
    await expect.poll(async () => (await model(page)).parts[0].kind).toBe('mesh')
    const stats = await page.locator('.metrics').textContent()
    expect(parseFloat(stats!.split('·')[1])).toBeCloseTo(
      op === 'loft' ? (1 + 0.6 + 0.36) / 3 : Math.PI,
      2,
    )
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+a')
  }
})

test('line tool closes a polygon and extrudes it on a front work plane', async ({ page }) => {
  await click(page, 'Projection')
  await click(page, 'view:Front')
  await page.keyboard.press('l')
  for (const [x, y] of [
    [430, 320],
    [750, 320],
    [750, 560],
    [430, 560],
    [430, 320],
  ])
    await page.mouse.click(x, y)
  expect((await model(page)).parts[0].kind).toBe('path')
  await page.keyboard.press('p')
  await page.mouse.click(590, 460)
  await enter(page, '300 mm')
  expect((await model(page)).parts[0].h).toBe(0.3)
})
test('invalid imports leave the project intact', async ({ page }) => {
  await box(page, '3,4,5')
  const before = await model(page)
  await page.locator('#file').setInputFiles({
    name: 'bad.openform',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":3}'),
  })
  await expect(page.locator('#notice')).toContainText('Could not open')
  expect(await model(page)).toEqual(before)
})
test('a compact layout keeps the canvas accessible and can show the inspector', async ({
  page,
}) => {
  await page.setViewportSize({ width: 720, height: 650 })
  await page.reload()
  await expect(page.locator('aside')).toBeHidden()
  await click(page, 'panel')
  await expect(page.locator('aside')).toBeVisible()
  await click(page, 'panel')
  await expect(page.locator('canvas')).toBeVisible()
})

test('Collada imports transformed instances with Z up and centimeter units offline', async ({
  page,
}) => {
  const external: string[] = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) external.push(r.url())
  })
  const dae = `<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
 <asset><unit meter="0.01" name="centimeter"/><up_axis>Z_UP</up_axis></asset>
 <library_images><image id="image"><init_from>https://example.invalid/material.png</init_from></image></library_images>
 <library_geometries><geometry id="panel"><mesh>
 <source id="p"><float_array id="a" count="9">0 0 0 200 0 0 200 0 100</float_array>
 <technique_common><accessor source="#a" count="3" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>
 <vertices id="v"><input semantic="POSITION" source="#p"/></vertices>
 <triangles count="1"><input semantic="VERTEX" source="#v" offset="0"/><p>0 1 2</p></triangles>
 </mesh></geometry></library_geometries>
 <library_visual_scenes><visual_scene id="Scene"><node id="assembly"><translate>100 0 0</translate>
 <node id="wall"><instance_geometry url="#panel"/></node><node id="second"><translate>300 0 0</translate><instance_geometry url="#panel"/></node>
 </node></visual_scene></library_visual_scenes><scene><instance_visual_scene url="#Scene"/></scene>
 </COLLADA>`
  await page.locator('#file').setInputFiles({
    name: 'panel.dae',
    mimeType: 'model/vnd.collada+xml',
    buffer: Buffer.from(dae),
  })
  await expect.poll(async () => (await model(page)).parts.length).toBe(2)
  const parts = (await model(page)).parts
  expect(parts[0].w).toBeCloseTo(2)
  expect(parts[0].h).toBeCloseTo(1)
  expect(parts[0].x).toBeCloseTo(2)
  expect(parts[1].x).toBeCloseTo(5)
  expect(external).toHaveLength(0)
})
test('the guide creates a room, cuts a window, exports a section and quantity list', async ({
  page,
}) => {
  await box(page, '5,4,3')
  await click(page, 'Tools')
  await click(page, 'Profiles')
  await click(page, 'walls')
  await page.locator('dialog input').first().fill('200 mm')
  await page.locator('dialog .primary').click()
  await expect.poll(async () => (await model(page)).parts[0].kind).toBe('mesh')
  await click(page, 'Projection')
  await click(page, 'view:Front')
  await page.keyboard.press('c')
  await page.mouse.click(590, 455)
  await enter(page, '600mm')
  await page.keyboard.press('p')
  await page.mouse.click(590, 455)
  await enter(page, '-250mm')
  await expect.poll(async () => (await model(page)).parts.length).toBe(1)
  const stats = await page.locator('.metrics').textContent()
  expect(parseFloat(stats!.split('·')[1])).toBeCloseTo(10.32 - Math.PI * 0.6 ** 2 * 0.2, 2)
  await click(page, 'Projection')
  await click(page, 'view:Home')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'docs/room.png' })
  for (const format of ['plan', 'list']) {
    const waiting = page.waitForEvent('download')
    await click(page, 'Export')
    await click(page, format)
    if (format === 'plan') await page.locator('dialog .primary').click()
    const item = await waiting
    const content = await readFile(await item.path(), 'utf8')
    expect(content).toContain(format === 'plan' ? '5 m</text>' : 'Offset walls')
  }
})

test('command search, polygon and per-face painting survive reloading', async ({ page }) => {
  await page.keyboard.press('Control+k')
  await page.locator('#query').fill('Polygon')
  await page.keyboard.press('Enter')
  await page.mouse.click(606, 457)
  await enter(page, '2,8')
  expect((await model(page)).parts[0].points).toHaveLength(8)
  await page.keyboard.press('Shift+z')
  await page.keyboard.press('p')
  await page.mouse.click(606, 457)
  await enter(page, '1')
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('b')
  await click(page, 'paint:#c97853')
  await page.mouse.click(606, 457)
  const [p] = (await model(page)).parts
  expect(Object.keys(p.faceFinishes ?? {})).toHaveLength(6)
  expect(p.finish).not.toBe('#c97853')
  await page.reload()
  await expect(page.locator('canvas')).toBeVisible()
  expect((await model(page)).parts[0].faceFinishes).toEqual(p.faceFinishes)
})
test('arc plus chord closes a semicircular profile', async ({ page }) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('a')
  await page.mouse.click(475, 460)
  await enter(page, '4,0')
  await enter(page, '2')
  const [arc] = (await model(page)).parts
  expect(arc.kind).toBe('line')
  expect(arc.points!.length).toBeGreaterThan(20)
  await page.keyboard.press('l')
  await page.mouse.click(475, 460)
  await enter(page, '4,0')
  await page.keyboard.press('Enter')
  expect((await model(page)).parts).toMatchObject([{ kind: 'path' }])
  await expect(page.locator('.metrics')).toContainText('6.27')
})
test('a chord partitions an existing face into two parts', async ({ page }) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('r')
  await page.mouse.click(480, 340)
  await enter(page, '4,4')
  await page.keyboard.press('l')
  await page.mouse.click(480, 340)
  await enter(page, '4,4')
  await page.keyboard.press('Enter')
  const parts = (await model(page)).parts
  expect(parts.map((p) => p.points?.length)).toEqual([3, 3])
  await page.keyboard.press('Control+z')
  expect((await model(page)).parts[0].kind).toBe('box')
})

test('rectangle center, axis-constrained move and a vertical line have exact dimensions', async ({
  page,
}) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('r')
  await page.keyboard.press('Control')
  await expect(page.locator('#constraint')).toContainText('From center')
  await page.mouse.click(609, 460)
  await enter(page, '4,2')
  let [part] = (await model(page)).parts
  expect(part.w).toBe(4)
  expect(part.d).toBe(2)
  expect(Math.abs(part.x)).toBeLessThan(0.2)
  await page.keyboard.press('m')
  await page.mouse.click(609, 460)
  await page.keyboard.press('ArrowUp')
  await enter(page, '2.5')
  expect((await model(page)).parts[0].y).toBeCloseTo(2.5)
  await click(page, 'Projection')
  await click(page, 'view:Home')
  await page.keyboard.press('l')
  await page.mouse.click(600, 450)
  await page.keyboard.press('ArrowUp')
  await enter(page, '3')
  await page.keyboard.press('Enter')
  const line = (await model(page)).parts[1]
  expect(line.kind).toBe('line')
  expect(line.d).toBe(3)
})
test('GLB reopens at the same dimensions and position', async ({ page }) => {
  await box(page, '1,2,3', '4,5,6')
  const waiting = page.waitForEvent('download')
  await click(page, 'Export')
  await click(page, 'glb')
  const item = await waiting
  const buffer = await readFile(await item.path())
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Delete')
  await page
    .locator('#file')
    .setInputFiles({ name: 'sample.glb', mimeType: 'model/gltf-binary', buffer })
  await expect.poll(async () => (await model(page)).parts.length).toBe(1)
  expect((await model(page)).parts[0]).toMatchObject({
    kind: 'mesh',
    x: 4,
    z: 5,
    y: 6,
    w: 1,
    d: 2,
    h: 3,
  })
})
test('sweep profile around a polyline using the tools menu', async ({ page }) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('r')
  await page.mouse.click(300, 300)
  await enter(page, '0.4,0.5')
  await page.keyboard.press('l')
  await page.mouse.click(500, 500)
  await enter(page, '5,0')
  await enter(page, '5,2')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Control+a')
  await click(page, 'Tools')
  await click(page, 'Profiles')
  await click(page, 'follow')
  await expect(page.locator('.metrics')).toContainText('1.4 m³')
})

test('attached dimensions update, export with PNG, reopen and undo deletion', async ({ page }) => {
  await box(page, '4,3,2')
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('d')
  await page.mouse.click(510, 445)
  await page.mouse.click(708, 445)
  await page.mouse.click(650, 300)
  const label = page.locator('#dimensions [data-action="dimension:0"]')
  await expect(label).toBeVisible()
  const [m] = (await model(page)).dimensions!
  expect([m.start.part, m.end.part]).toEqual([1, 1])
  const length = parseFloat((await label.textContent())!)
  expect(length).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+a')
  await enter(page, '8,3,2')
  await expect(label).toHaveText(length * 2 + ' m')
  await label.click()
  await page.locator('dialog select').selectOption('mm')
  await page.locator('dialog .primary').click()
  await expect(label).toHaveText(Math.round(length * 2000) + ' mm')
  await page.reload()
  await expect(label).toContainText('mm')
  const download = page.waitForEvent('download', { timeout: 6000 })
  await click(page, 'Export')
  await click(page, 'png')
  const data = await readFile(await (await download).path())
  expect(data.toString('ascii', 1, 4)).toBe('PNG')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Delete')
  await expect(label).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(label).toContainText('mm')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+d')
  expect((await model(page)).dimensions?.[1].start.part).toBe(2)
  await page.keyboard.press('Control+z')
  await page.keyboard.press('e')
  await label.click()
  await expect(label).toHaveCount(0)
  expect((await model(page)).parts).toHaveLength(1)
})

test('nested groups isolate, add new members, duplicate and ungroup one level', async ({
  page,
}) => {
  await box(page, '2,1,1', '-2,0,0')
  await box(page, '2,1,1', '1,0,0')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+g')
  await box(page, '1,1,2', '4,0,0')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+g')
  const doc = await model(page)
  expect(doc.parts.map((p) => [p.parents, p.group])).toEqual([
    [[2], 1],
    [[2], 1],
    [undefined, 2],
  ])
  await click(page, 'editGroup')
  await expect(page.locator('#scope')).toContainText('Group 2')
  await page.keyboard.press('Control+a')
  await expect(page.locator('#side')).toContainText('3 objects selected')
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.mouse.dblclick(609, 460)
  await expect(page.locator('#scope')).toContainText('Group 1')
  await page.keyboard.press('Control+a')
  await expect(page.locator('#side')).toContainText('2 objects selected')
  await box(page, '1,1,1', '0,2,0')
  expect((await model(page)).parts[3]).toMatchObject({ parents: [2], group: 1 })
  await page.keyboard.press('Escape')
  await expect(page.locator('#scope')).not.toContainText('Group 1')
  await page.keyboard.press('Control+d')
  const copies = (await model(page)).parts.slice(4)
  expect(copies.map((p) => [p.parents, p.group])).toEqual([
    [[2], 3],
    [[2], 3],
    [[2], 3],
  ])
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+Shift+g')
  expect((await model(page)).parts.map((p) => p.group)).toEqual([1, 1, undefined, 1, 3, 3, 3])
  await page.keyboard.press('Control+z')
  await page.reload()
  expect((await model(page)).parts[5]).toMatchObject({ parents: [2], group: 3 })
})

test('rotated rectangle, offset, lasso and flip work through the menus', async ({ page }) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await click(page, 'Draw')
  await click(page, 'tool:19')
  await page.mouse.click(500, 430)
  await enter(page, '3,4')
  await enter(page, '2')
  const [rect] = (await model(page)).parts
  expect(rect.kind).toBe('path')
  expect(rect.w).toBeCloseTo(4.6)
  await click(page, 'Tools')
  await click(page, 'offset')
  await page.locator('dialog .primary').click()
  await expect.poll(async () => (await model(page)).parts.length).toBe(2)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift+z')
  await click(page, 'Tools')
  await click(page, 'tool:18')
  await page.mouse.move(180, 190)
  await page.mouse.down()
  for (const [x, y] of [
    [950, 190],
    [950, 710],
    [180, 710],
    [180, 190],
  ])
    await page.mouse.move(x, y)
  await page.mouse.up()
  await expect(page.locator('#side')).toContainText('2 objects selected')
  await click(page, 'Tools')
  await click(page, 'flip')
  await page.locator('dialog .primary').click()
  expect((await model(page)).parts[0].points![0][0]).toBeCloseTo(-rect.points![0][0])
})
test('pie and freehand create editable geometry', async ({ page }) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await click(page, 'Draw')
  await click(page, 'tool:22')
  await page.mouse.click(460, 350)
  await enter(page, '2')
  await enter(page, '90')
  expect((await model(page)).parts[0]).toMatchObject({ kind: 'path', w: 2, d: 2 })
  await page.keyboard.press('j')
  await page.mouse.move(650, 600)
  await page.mouse.down()
  await page.mouse.move(780, 660, { steps: 8 })
  await page.mouse.up()
  expect((await model(page)).parts[1].kind).toBe('line')
})

test('3D lettering and editable text notes use local outlines and escape markup', async ({
  page,
}) => {
  await click(page, 'Tools')
  await click(page, 'text3d')
  await page.locator('dialog input').first().fill('AB')
  await page.locator('dialog .primary').click()
  const [sign] = (await model(page)).parts
  expect(sign.kind).toBe('mesh')
  expect(sign.d).toBeCloseTo(0.02)
  expect(sign.h).toBeCloseTo(0.2, 2)
  await click(page, 'Tools')
  await click(page, 'text')
  await page.locator('dialog input').fill('A & B <sign>')
  await page.locator('dialog .primary').click()
  await page.mouse.click(600, 445)
  const label = page.locator('#dimensions text')
  await expect(label).toHaveText('A & B <sign>')
  await label.click()
  await page.locator('dialog input').first().fill('Entry')
  await page.locator('dialog .primary').click()
  await page.reload()
  await expect(label).toHaveText('Entry')
})

test('split, trim and outer shell produce separate solid results', async ({ page }) => {
  await box(page, '2,2,2')
  await box(page, '2,2,2', '1,0,0')
  for (const [op, n] of [
    ['split', 3],
    ['trim', 2],
    ['shell', 1],
  ] as const) {
    await page.keyboard.press('Control+a')
    await click(page, 'Solids')
    await click(page, op)
    await expect
      .poll(async () => (await model(page)).parts.filter((p) => p.kind === 'mesh').length)
      .toBe(op === 'trim' ? 1 : n)
    expect((await model(page)).parts).toHaveLength(n)
    await page.keyboard.press('Control+z')
  }
})

test('terrain brush and travel are persistent, reversible actions', async ({ page }) => {
  await click(page, 'Tools')
  await click(page, 'Sandbox')
  await click(page, 'terrain')
  await page.locator('dialog .primary').click()
  expect((await model(page)).parts[0].terrain).toBe(true)
  await click(page, 'Tools')
  await click(page, 'Sandbox')
  await click(page, 'brush')
  await page.locator('dialog .primary').click()
  await page.mouse.click(609, 460)
  expect((await model(page)).parts[0].h).toBeGreaterThan(0.4)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+a')
  await click(page, 'Tools')
  await click(page, 'travel')
  await page.locator('dialog .primary').click()
  await page.mouse.click(609, 460)
  expect((await model(page)).parts[0].z).toBeCloseTo(0.3)
  await page.mouse.click(609, 460)
  expect((await model(page)).parts[0].z).toBeCloseTo(0)
})
test('custom horizontal axes change the drawing plane and rectangle orientation', async ({
  page,
}) => {
  await click(page, 'Tools')
  await click(page, 'axesSetup')
  await page.locator('dialog input').first().fill('0,0,1.2')
  await page.locator('dialog input').last().fill('30')
  await page.locator('dialog .primary').click()
  await page.keyboard.press('r')
  await page.mouse.click(609, 460)
  await enter(page, '2,1')
  const [part] = (await model(page)).parts
  expect(part.y).toBeCloseTo(1.2)
  expect(part.q![1]).toBeCloseTo(Math.sin(Math.PI / 12))
})

test('Eraser previews a shared seam, merges it and supports undo and the Draw menu', async ({
  page,
}) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('r')
  await page.mouse.click(480, 340)
  await enter(page, '4,4')
  await page.keyboard.press('l')
  await page.mouse.click(480, 340)
  await enter(page, '4,4')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift+z')
  await page.keyboard.press('e')
  await page.mouse.move(609, 460)
  await expect(page.locator('#pointerLabel')).toHaveText('Merge faces')
  await page.mouse.click(609, 460)
  expect((await model(page)).parts).toHaveLength(1)
  expect((await model(page)).parts[0].points).toHaveLength(4)
  await page.keyboard.press('Control+z')
  expect((await model(page)).parts).toHaveLength(2)
  await page.keyboard.press('Control+a')
  await click(page, 'Draw')
  await click(page, 'mergeFaces')
  expect((await model(page)).parts).toHaveLength(1)
})
test('a nested circle leaves a real opening through extrusion, reload and taper', async ({
  page,
}) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('r')
  await page.keyboard.press('Control')
  await page.mouse.click(609, 460)
  await enter(page, '6,4')
  await page.keyboard.press('c')
  await page.mouse.click(609, 460)
  await enter(page, '1')
  const drawn = (await model(page)).parts
  expect(drawn).toHaveLength(2)
  expect(drawn.find((p) => p.holes)?.holes![0]).toHaveLength(64)
  await page.keyboard.press('Delete')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift+z')
  await page.keyboard.press('p')
  await page.mouse.click(885, 460)
  await enter(page, '1.5')
  const expected = 24 - 32 * Math.sin(Math.PI / 32)
  const volume = async () =>
    parseFloat((await page.locator('.metrics').textContent())!.split('·')[1])
  expect(await volume()).toBeCloseTo(expected * 1.5, 2)
  await page.reload()
  await page.keyboard.press('Control+a')
  expect(await volume()).toBeCloseTo(expected * 1.5, 2)
  await click(page, 'Tools')
  await click(page, 'Profiles')
  await click(page, 'loft')
  await page.locator('dialog .primary').click()
  await expect.poll(async () => (await model(page)).parts[0].kind).toBe('mesh')
  expect(await volume()).toBeCloseTo((expected * 1.5 * (1 + 0.6 + 0.36)) / 3, 2)
})

test('position by dragging, change eye height, and drag to walk toward a target', async ({
  page,
}) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await click(page, 'Camera')
  await click(page, 'position')
  await page.locator('dialog .primary').click()
  await page.mouse.move(489, 460)
  await page.mouse.down()
  await page.mouse.move(748, 460)
  await page.mouse.up()
  await expect(page.locator('#hint b')).toHaveText('Look Around')
  await enter(page, '180cm')
  const save = async () => {
    await click(page, 'View')
    await click(page, 'Scenes')
    await click(page, 'saveView')
    await page.locator('dialog .primary').click()
    return (await model(page)).views!.at(-1)!
  }
  const a = await save()
  expect(a.eye[1]).toBeCloseTo(1.8)
  expect(a.target[0]).toBeGreaterThan(a.eye[0])
  expect(a.target[1]).toBeLessThan(a.eye[1])
  await click(page, 'Camera')
  await click(page, 'nav:Walk')
  await page.mouse.move(609, 460)
  await page.mouse.down()
  await page.mouse.move(609, 330)
  await expect(page.locator('#walkOrigin')).toBeVisible()
  await page.waitForTimeout(500)
  await page.mouse.up()
  await expect(page.locator('#walkOrigin')).toBeHidden()
  const b = await save()
  expect(b.eye[0]).toBeGreaterThan(a.eye[0] + 0.04)
  expect(b.eye[1]).toBeCloseTo(1.8)
})

test('Large Tool Set, alternate toolbar and familiar keyboard commands', async ({ page }) => {
  const bar = page.getByRole('toolbar', { name: 'Large Tool Set' })
  await expect(bar.locator('button')).toHaveCount(40)
  for (const height of [900, 768, 660, 650]) {
    await page.setViewportSize({ width: 1366, height })
    await expect(bar.getByRole('button', { name: 'Section Plane' })).toBeInViewport({ ratio: 0.98 })
  }
  await bar.getByRole('button', { name: '2-Point Arc' }).click()
  await expect(page.locator('#hint b')).toHaveText('Arc')
  await page.keyboard.press('Shift+g')
  await expect(page.locator('#hint b')).toHaveText('Polygon')
  await page.keyboard.press('Shift+s')
  await expect(page.locator('#query')).toBeVisible()
  await page.keyboard.press('Escape')
  await click(page, 'View')
  await click(page, 'Toolbars')
  await click(page, 'labels')
  await page.reload()
  await expect(page.locator('#tools')).toContainText('Rectangle')
  await click(page, 'View')
  await click(page, 'Toolbars')
  await click(page, 'largeTools')
  await expect(bar).toBeVisible()
})
test('Offset uses inward pointer direction and typed distance, preserving the outer profile', async ({
  page,
}) => {
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('r')
  await page.keyboard.press('Control')
  await page.mouse.click(609, 460)
  await enter(page, '6,4')
  await page.keyboard.press('Shift+z')
  await page.keyboard.press('f')
  await expect(page.locator('#hint b')).toHaveText('Offset')
  await page.mouse.click(995, 460)
  await page.mouse.move(889, 460)
  await expect(page.locator('#pointerLabel')).toContainText('-')
  await enter(page, '250mm')
  await expect.poll(async () => (await model(page)).parts.length).toBe(2)
  const d = await model(page)
  expect(d.parts.find((p) => p.holes)).toMatchObject({ w: 6, d: 4 })
  expect(d.parts.find((p) => !p.holes)).toMatchObject({ w: 5.5, d: 3.5 })
  await page.keyboard.press('Control+z')
  expect((await model(page)).parts).toHaveLength(1)
})
test('G makes a component and Ctrl Move makes a linked copy in a single undo step', async ({
  page,
}) => {
  await box(page, '2,2,1')
  await page.keyboard.press('g')
  await page.locator('dialog input').fill('Plinth')
  await page.locator('dialog .primary').click()
  const original = (await model(page)).parts[0]
  expect(original.component).toBeDefined()
  await page.keyboard.press('m')
  await page.mouse.click(609, 460)
  await page.keyboard.press('Control')
  await expect(page.locator('#constraint')).toHaveText('Copy')
  await enter(page, '3,0,0')
  const d = await model(page)
  expect(d.parts).toHaveLength(2)
  expect(d.parts[0]).toEqual(original)
  expect(d.parts[1]).toMatchObject({ name: 'Plinth', x: 3, component: original.component })
  await page.keyboard.press('Control+z')
  expect((await model(page)).parts).toEqual([original])
})

test('Move arrays multiply and divide the same displacement without accumulating copies', async ({
  page,
}) => {
  await box(page, '1,1,1')
  await page.keyboard.press('m')
  await page.mouse.click(555, 410)
  await page.keyboard.press('Control')
  await enter(page, '4,0,0')
  await enter(page, 'x3')
  expect((await model(page)).parts.map((p) => p.x)).toEqual([0, 4, 8, 12])
  await enter(page, '/4')
  expect((await model(page)).parts.map((p) => p.x)).toEqual([0, 1, 2, 3, 4])
})
test('double-clicking the next cap repeats the Push/Pull distance', async ({ page }) => {
  await box(page, '2,2,1', '-2,0,0')
  await box(page, '2,2,1', '2,0,0')
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('p')
  await page.mouse.click(315, 460)
  await enter(page, '0.75')
  await page.mouse.dblclick(905, 460)
  expect((await model(page)).parts.map((p) => p.h)).toEqual([1.75, 1.75])
})

test('right-click edits the picked part while right-drag only pans', async ({ page }) => {
  await box(page, '2,2,1', '-2,0,0')
  await box(page, '2,2,1', '2,0,0')
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.mouse.click(315, 460, { button: 'right' })
  await page.locator('#popup [data-action="sameLayer"]').click()
  await expect(page.locator('#side')).toContainText('2 objects selected')
  await page.mouse.click(905, 460, { button: 'right' })
  await page.locator('#popup [data-action="group"]').click()
  const [a, b] = (await model(page)).parts
  expect(a.group).toBeDefined()
  expect(b.group).toBe(a.group)
  await page.mouse.move(315, 460)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(420, 470, { steps: 4 })
  await page.mouse.up({ button: 'right' })
  await expect(page.locator('#popup')).toBeHidden()
  await page.mouse.click(420, 470, { button: 'right' })
  await expect(page.locator('#popup')).toContainText('Edit Group')
  await page.locator('#popup [data-action="editGroup"]').click()
  await expect(page.locator('#scope')).toContainText('Group')
})

test('guide lines and points persist, snap, hide, erase and undo without changing faces', async ({
  page,
}) => {
  await click(page, 'Projection')
  await click(page, 'Parallel')
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('r')
  await page.keyboard.press('Control')
  await page.mouse.click(609, 460)
  await enter(page, '6,4')
  await page.keyboard.press('Shift+z')
  await page.keyboard.press('t')
  const marker = page.locator('#inference')
  await page.mouse.move(609, 166)
  await expect(marker).toHaveAttribute('data-kind', 'Midpoint')
  await page.mouse.click(609, 166)
  await page.mouse.move(609, 320)
  await enter(page, '1m')
  const [guide] = (await model(page)).guides!
  expect(guide.point[2]).toBeCloseTo(-1, 4)
  expect(Math.abs(guide.direction![0])).toBe(1)
  await page.mouse.click(170, 460)
  await page.mouse.move(420, 460)
  await enter(page, '2m')
  await expect(page.locator('#construction line')).toHaveCount(2)
  await page.keyboard.press('Control')
  await expect(page.locator('#hint b')).toContainText('Guide points')
  await page.mouse.click(609, 460)
  await page.mouse.move(738, 460)
  await enter(page, '1m')
  await expect(page.locator('#construction path')).toHaveCount(1)
  await page.keyboard.press('Control')
  await expect(page.locator('#hint b')).toContainText('Distance')
  await page.mouse.click(609, 460)
  await page.mouse.click(755, 460)
  expect((await model(page)).guides).toHaveLength(3)
  await page.reload()
  await click(page, 'Projection')
  await click(page, 'Parallel')
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('l')
  await page.mouse.move(464, 315)
  await expect(marker).toHaveAttribute('data-kind', 'Intersection')
  await page.mouse.click(464, 315)
  await page.mouse.move(751, 314)
  await expect(marker).toHaveAttribute('data-kind', 'On guide')
  await page.keyboard.press('Escape')
  await click(page, 'View')
  await click(page, 'guides')
  await expect(page.locator('#construction line')).toHaveCount(0)
  await click(page, 'View')
  await click(page, 'guides')
  await page.keyboard.press('e')
  await page.mouse.click(755, 460)
  expect((await model(page)).guides).toHaveLength(2)
  await click(page, 'Edit')
  await click(page, 'deleteGuides')
  expect((await model(page)).guides).toBeUndefined()
  await page.keyboard.press('Control+z')
  expect((await model(page)).guides).toHaveLength(2)
  expect((await model(page)).parts).toMatchObject([{ kind: 'box', w: 6, d: 4 }])
})
test('line inference locks a perpendicular to the last slanted segment and Alt cycles modes', async ({
  page,
}) => {
  await click(page, 'Projection')
  await click(page, 'Parallel')
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await page.keyboard.press('l')
  await page.mouse.click(480, 300)
  await enter(page, '3,2')
  await page.mouse.move(540, 594)
  await expect(page.locator('#inference')).toHaveAttribute('data-kind', 'Perpendicular')
  await expect(page.locator('#tracking line')).toHaveCount(2)
  await page.keyboard.press('Alt')
  await expect(page.locator('#constraint')).toContainText('off')
  await page.mouse.move(539, 592)
  await expect(page.locator('#inference')).toHaveAttribute('data-kind', 'Grid')
  await page.keyboard.press('Alt')
  await page.mouse.move(540, 594)
  await expect(page.locator('#inference')).toHaveAttribute('data-kind', 'Perpendicular')
  await page.keyboard.down('Shift')
  await page.mouse.move(730, 710)
  await expect(page.locator('#constraint')).toContainText('Locked')
  await page.mouse.click(730, 710)
  await page.keyboard.up('Shift')
  await page.keyboard.press('Enter')
  const [p] = (await model(page)).parts
  const [a, b, c] = p.points!.map(([x, z]) => [x * p.w, z * p.d])
  expect((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])).toBeCloseTo(0, 4)
})

test('geometry-only snapping keeps unrounded input and snaps Move to an exact remote corner', async ({
  page,
}) => {
  await box(page, '2,2,1', '-2,0,0')
  await box(page, '2,2,1', '2,0,0')
  await click(page, 'Projection')
  await click(page, 'Parallel')
  await click(page, 'Projection')
  await click(page, 'view:Top')
  await click(page, 'Spacing')
  await click(page, 'step:-1')
  await expect(page.locator('[data-action="Spacing"]')).toHaveText('Geometry')
  await page.keyboard.press('m')
  await page.mouse.move(756, 315)
  await expect(page.locator('#inference')).toHaveAttribute('data-kind', 'Endpoint')
  await page.mouse.click(756, 315)
  await page.mouse.move(616, 329)
  await expect(page.locator('#measure')).not.toHaveValue('-1, 0, 0')
  await page.mouse.move(461, 314)
  await expect(page.locator('#inference')).toHaveAttribute('data-kind', 'Endpoint')
  await page.mouse.click(461, 314)
  expect((await model(page)).parts.map((p) => p.x)).toEqual([-2, 0])
  await click(page, 'snap')
  await expect(page.locator('[data-action="Spacing"]')).toHaveText('Off')
  await click(page, 'snap')
  await expect(page.locator('[data-action="Spacing"]')).toHaveText('Geometry')
})
