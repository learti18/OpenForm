import { expect, test } from 'vitest'
import { Vector3 } from 'three'
import { dxfParts, type DxfDrawing } from '../../src/dxf'
import { addPart, empty, parseProject } from '../../src/model'
import { orient, position, worldGeometry } from '../../src/geometry'
test('arbitrary DXF plane becomes an editable vertical circle and elevated face', () => {
  const drawing: DxfDrawing = {
    items: [],
    profiles: [
      {
        layer: 'Balcony',
        normal: [1, 0, 0],
        elevation: 3,
        radius: 2,
        closed: true,
        points: [[1, 2]],
      },
      {
        layer: 'Floor',
        normal: [0, 0, 1],
        elevation: 4,
        radius: null,
        closed: true,
        points: [
          [0, 0],
          [2, 0],
          [2, 3],
          [0, 3],
        ],
      },
    ],
    skipped: 0,
  }
  const doc = empty()
  const [circle, face] = dxfParts(drawing).map((s) => addPart(doc, s))
  expect(position(circle).distanceTo(new Vector3(3, 2, -1))).toBeLessThan(1e-8)
  expect(circle.w).toBe(4)
  expect(new Vector3(0, 1, 0).applyQuaternion(orient(circle)).x).toBeCloseTo(1)
  expect(face).toMatchObject({ kind: 'path', w: 2, d: 3, x: 1, y: 4, z: -1.5 })
  expect(worldGeometry(face).getAttribute('position').getY(0)).toBe(4)
})
test('line preserves 3D endpoints and projects can reopen', () => {
  const doc = empty()
  const [s] = dxfParts({ items: [['Model', true, [1, 2, 3, -5, 2, 4]]], profiles: [], skipped: 0 })
  const part = addPart(doc, s)
  const a = worldGeometry(part).getAttribute('position')
  expect(new Vector3().fromBufferAttribute(a, 1).distanceTo(new Vector3(-5, 2, 4))).toBeLessThan(
    1e-5,
  )
  expect(parseProject(JSON.stringify(doc)).parts[0].kind).toBe('line')
})
