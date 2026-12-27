import { it, expect } from 'vitest'
import { addPart, empty, footprint } from '../../src/model'
import { alongPath } from '../../src/sweep'
import { geometry, metrics, paintFace } from '../../src/geometry'

it('sweeps a closed rectangular profile around a right angle without cracks', () => {
  const doc = empty()
  const spec = alongPath(
    addPart(doc, { w: 0.4, d: 0.5 }),
    addPart(
      doc,
      footprint(
        [
          [0, 0],
          [5, 0],
          [5, 2],
        ],
        false,
      ),
    ),
  )
  const result = addPart(doc, spec)
  expect(metrics(geometry(result)).volume).toBeCloseTo(0.4 * 0.5 * 7, 5)
  const coords = spec.triangles!
  const edges = new Map<string, number>()
  for (let i = 0; i < coords.length; i += 9) {
    const vertices = [0, 3, 6].map((offset) => coords.slice(i + offset, i + offset + 3).join(','))
    for (let j = 0; j < 3; j++) {
      const key = [vertices[j], vertices[(j + 1) % 3]].sort().join('|')
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
  }
  expect([...edges.values()].every((n) => n === 2)).toBe(true)
})
it('refuses overlapping miters', () => {
  const doc = empty()
  expect(() =>
    alongPath(
      addPart(doc, { w: 2, d: 0.5 }),
      addPart(
        doc,
        footprint(
          [
            [0, 0],
            [0.1, 0],
            [0.1, 1],
          ],
          false,
        ),
      ),
    ),
  ).toThrow('too wide')
})
it('applies face finishes only to connected coplanar triangles', () => {
  const box = addPart(empty(), { h: 1 })
  paintFace(box, 0, '#cc7722')
  expect(Object.keys(box.faceFinishes!)).toEqual(['0', '1'])
  paintFace(box, 2, '#ffffff')
  expect(Object.keys(box.faceFinishes!)).toHaveLength(4)
  paintFace(box, 1, box.finish)
  expect(Object.keys(box.faceFinishes!)).toEqual(['2', '3'])
})
