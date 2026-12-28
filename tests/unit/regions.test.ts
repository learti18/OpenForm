import { it, expect } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import {
  addPart,
  empty,
  footprint,
  parseProject,
  clay,
  oak,
  type Part,
  type Point,
  type Project,
} from '../../src/model'
import { anchor, resolveAnchor } from '../../src/dimensions'
import { autoFace, dissolve, sharedEdges } from '../../src/topology'
import { worldGeometry, metrics } from '../../src/geometry'
import { alongPath } from '../../src/sweep'

const area = (p: Part) => metrics(worldGeometry(p)).area
const total = (d: Project) => d.parts.reduce((s, p) => s + area(p), 0)
function draw(d: Project, s: Partial<Part>) {
  const ids = autoFace(d, addPart(d, s), oak)
  return d.parts.filter((p) => ids.includes(p.id))
}
const cut = (d: Project, points: Point[]) => draw(d, footprint(points, false))

it('keeps the annulus separate from its inset through save, extrusion and merging', () => {
  const d = empty()
  addPart(d, { w: 6, d: 4, finish: clay })
  const [middle] = draw(d, { w: 2, d: 2, finish: oak })
  expect(area(middle)).toBeCloseTo(4)
  const frame = d.parts.find((p) => p.holes)!
  expect(frame.finish).toBe(clay)
  expect(area(frame)).toBeCloseTo(20)
  const saved = parseProject(JSON.stringify(d))
  const p = saved.parts.find((p) => p.holes)!
  p.h = 3
  expect(metrics(worldGeometry(p)).volume).toBeCloseTo(60)
  expect(sharedEdges(d.parts, frame)).toHaveLength(4)
  dissolve(d, [frame, middle])
  expect(d.parts).toHaveLength(1)
  expect(d.parts[0].holes).toBeUndefined()
  expect(total(d)).toBeCloseTo(24)
})
it('retains open voids while adding a second hole or an island within an opening', () => {
  const d = empty()
  addPart(d, { w: 8, d: 5 })
  const [left] = draw(d, { w: 2, d: 2, x: -2 })
  d.parts = d.parts.filter((p) => p !== left)
  const [right] = draw(d, { w: 2, d: 2, x: 2 })
  expect(total(d)).toBeCloseTo(36)
  expect(d.parts.find((p) => p.holes)?.holes).toHaveLength(2)
  d.parts = d.parts.filter((p) => p !== right)
  draw(d, { w: 1, d: 1, x: 2 })
  expect(total(d)).toBeCloseTo(33)
  cut(d, [
    [-4, 0],
    [4, 0],
  ])
  expect(total(d)).toBeCloseTo(33)
})
it('supports three nested contours on a tilted work plane', () => {
  const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.876).toArray()
  const d = empty()
  addPart(d, { w: 7, d: 5, q })
  draw(d, { kind: 'circle', w: 4, d: 4, q })
  draw(d, { w: 2, d: 2, q })
  expect(d.parts.map((p) => p.holes?.length ?? 0).sort()).toEqual([0, 1, 1])
  expect(total(d)).toBeCloseTo(35)
  dissolve(d, d.parts)
  expect(total(d)).toBeCloseTo(35)
})
it('partitions multiple faces, reattaches dimensions, merges a partial edge and preserves finishes', () => {
  const d = empty()
  const p = addPart(d, { w: 4, d: 4, finish: oak })
  const end = new Vector3(2, 0, 2)
  d.dimensions = [
    { start: anchor(new Vector3(-2, 0, -2), p), end: anchor(end, p), unit: 'm', offset: 24 },
  ]
  const [left] = cut(d, [
    [0, -2],
    [0, 2],
  ])
  left.finish = clay
  cut(d, [
    [-2, 0],
    [2, 0],
  ])
  expect(d.parts.map(area)).toEqual([4, 4, 4, 4])
  const halves = d.parts.filter((p) => p.finish === clay)
  expect(halves).toHaveLength(2)
  dissolve(d, halves)
  const half = d.parts.find((p) => p.finish === clay)!
  expect(sharedEdges(d.parts, half)).toHaveLength(2)
  dissolve(d, [half, d.parts.find((p) => p.finish === oak)!])
  expect(total(d)).toBeCloseTo(16)
  const saved = parseProject(JSON.stringify(d))
  const ref = saved.dimensions![0].end
  expect(ref.part).toBeDefined()
  expect(
    resolveAnchor(ref, new Map(saved.parts.map((p) => [p.id, p])))!.distanceTo(end),
  ).toBeLessThan(1e-6)
})
it('does not double-count overlapping profiles', () => {
  const d = empty()
  addPart(d, { w: 4, d: 2 })
  expect(draw(d, { w: 4, d: 2, x: 2 })).toHaveLength(2)
  expect(d.parts).toHaveLength(3)
  expect(total(d)).toBeCloseTo(12)
})
it('rejects disconnected, overlapping, linked, nonplanar or grouped merges', () => {
  for (const options of [
    { x: 2, z: 2 },
    { x: 1 },
    { x: 2, group: 2 },
    { x: 2, component: 3 },
    { x: 2, y: 0.04 },
  ]) {
    const d = empty()
    addPart(d, { w: 2, d: 2 })
    addPart(d, { w: 2, d: 2, ...options })
    expect(() => dissolve(d, d.parts)).toThrow()
    expect(d.parts).toHaveLength(2)
  }
})
it('sweeps a hollow profile through a miter without closing its bore', () => {
  const d = empty()
  addPart(d, { w: 2, d: 2 })
  draw(d, { w: 1, d: 1 })
  const profile = d.parts.find((p) => p.holes)!
  const path = addPart(
    d,
    footprint(
      [
        [0, 0],
        [5, 0],
        [5, 5],
      ],
      false,
    ),
  )
  const tube = addPart(d, alongPath(profile, path))
  expect(metrics(worldGeometry(tube)).volume).toBeCloseTo(30)
})
it('rejects invalid or excessive hole data', () => {
  const d = empty()
  const p = addPart(d, { w: 4, d: 4, holes: [] })
  expect(() => parseProject(JSON.stringify(d))).toThrow()
  Object.assign(
    p,
    footprint(
      [
        [0, 0],
        [2, 0],
        [2, 2],
      ],
      true,
    ),
  )
  for (const holes of [
    [[[0, 0]]],
    [
      [
        [0, 0],
        [0, 2],
        [1, 0],
      ],
    ],
    Array(257).fill(p.points),
  ]) {
    p.holes = holes
    expect(() => parseProject(JSON.stringify(d))).toThrow()
  }
})
