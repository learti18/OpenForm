import { test, expect } from 'vitest'
import { Vector3 } from 'three'
import { anchor, resolveAnchor, formatDistance } from '../../src/dimensions'
import { addPart, empty, lengthInMeters, parseProject } from '../../src/model'

test('architectural input, sign, feet carry and a fractional label round trip', () => {
  expect(lengthInMeters('6\' 2 1/2"')).toBe(1.8923)
  expect(lengthInMeters('-5ft 3/4in')).toBe(-1.54305)
  expect(lengthInMeters('1-1/2in')).toBe(0.0381)
  expect(formatDistance(0.304799, 'ft-in')).toBe('1′ 0″')
  expect(lengthInMeters(formatDistance(1.8923, 'ft-in'))).toBe(1.8923)
  for (const invalid of ['1/0in', '3/4', '-7 8in', '3ft -2/0', '1e9'])
    expect(() => lengthInMeters(invalid)).toThrow()
})
test('local anchor moves, scales and rotates with the host', () => {
  const project = empty()
  const p = addPart(project, { w: 4, d: 3, h: 2, x: 1 })
  const a = anchor(new Vector3(3, 2, 1.5), p)
  Object.assign(p, { w: 8, x: -2, angle: 90, h: 3 })
  const pt = resolveAnchor(a, new Map([[p.id, p]]))!
  expect(pt.distanceTo(new Vector3(-0.5, 3, -4))).toBeLessThan(1e-8)
  expect(resolveAnchor(a, new Map())).toBeUndefined()
})
test('rejects missing hosts, unsafe dimension styles and unbounded offsets', () => {
  const doc = empty()
  const start = anchor(new Vector3()),
    end = anchor(new Vector3(4, 0, 0))
  const mark = { start, end, offset: 24, unit: 'm' as const }
  doc.dimensions = [mark]
  expect(parseProject(JSON.stringify(doc))).toEqual(doc)
  for (const bad of [
    { offset: 1e7 },
    { unit: '<script>' },
    { start: { part: 7, xyz: [0, 0, 0] } },
    { end: { xyz: [null, 0, 0] } },
  ]) {
    expect(() =>
      parseProject(JSON.stringify({ ...doc, dimensions: [{ ...mark, ...bad }] })),
    ).toThrow()
  }
})
