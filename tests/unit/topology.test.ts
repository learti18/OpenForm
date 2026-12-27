import { it, expect } from 'vitest'
import { empty, addPart, footprint, type Point } from '../../src/model'
import { arcPoints, polygonPoints, regions, signedArea, stitch, autoFace } from '../../src/topology'
import { Quaternion, Vector3 } from 'three'
import { worldGeometry, metrics } from '../../src/geometry'
const edge = (a: Point, b: Point) => ({ a, b })
const boundary = (points: Point[]) => points.map((a, i) => edge(a, points[(i + 1) % points.length]))
const square = boundary([
  [0, 0],
  [4, 0],
  [4, 4],
  [0, 4],
])
it('splits intersecting lines and preserves dangling extensions', () => {
  const r = regions([...square, edge([-1, 2], [5, 2]), edge([2, 0], [2, 4])])
  expect(r.faces.map(signedArea)).toEqual([4, 4, 4, 4])
  expect(r.loose).toHaveLength(2)
})
it('coalesces collinear duplicates and excludes a hanging interior segment', () => {
  const r = regions([...square, edge([2, 0], [4, 0]), edge([1, 0], [1, 2])])
  expect(r.faces.map(signedArea)).toEqual([16])
  expect(r.loose).toHaveLength(1)
})
it('keeps concave regions after a chord', () => {
  const r = regions([
    ...boundary([
      [0, 0],
      [5, 0],
      [5, 2],
      [2, 2],
      [2, 5],
      [0, 5],
    ]),
    edge([0, 1], [5, 1]),
  ])
  expect(r.faces.map(signedArea).sort((a, b) => a - b)).toEqual([5, 11])
})
it('joins independent line entities into a push-pull profile', () => {
  const doc = empty()
  for (const { a, b } of square) autoFace(doc, addPart(doc, footprint([a, b], false)), '#aaaaaa')
  expect(doc.parts).toHaveLength(1)
  const face = doc.parts[0]
  face.h = 1.5
  expect(metrics(worldGeometry(face)).volume).toBeCloseTo(24)
})
it('splits a vertical face without changing its world plane', () => {
  const doc = empty()
  const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2).toArray()
  addPart(doc, { w: 4, d: 4, q, z: 2 })
  const line = addPart(doc, {
    ...footprint(
      [
        [-2, 0],
        [2, 0],
      ],
      false,
    ),
    q,
    z: 2,
  })
  expect(autoFace(doc, line, '#aaaaaa')).toHaveLength(2)
  for (const p of doc.parts) {
    expect(p.z).toBe(2)
    expect(metrics(worldGeometry(p)).area).toBeCloseTo(8)
  }
})
it('rejects stitches across different planes', () => {
  const doc = empty()
  addPart(doc)
  addPart(doc, { y: 1 })
  expect(() => stitch(doc, doc.parts, '#eeeeee', true)).toThrow('different planes')
})
it('constructs a semicircle, an arc with negative bulge and a regular polygon', () => {
  for (const h of [-2, 2]) {
    const arc = arcPoints([4, 0], h)
    expect(arc[arc.length >> 1][1]).toBeCloseTo(h, 6)
    expect(arc.at(-1)![0]).toBeCloseTo(4)
    expect(signedArea([...arc])).toBeCloseTo(-h * Math.PI, 1)
  }
  expect(signedArea(polygonPoints(2, 0, 4))).toBeCloseTo(8)
})
