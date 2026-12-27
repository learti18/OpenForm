import { describe, it, expect } from 'vitest'
import { Vector3, Quaternion } from 'three'
import {
  empty,
  footprint,
  addPart,
  parseProject,
  History,
  lengthInMeters,
  snap,
} from '../../src/model'
import { geometry, metrics, resizeFace, fromTriangles, worldGeometry } from '../../src/geometry'
import { villa } from '../../src/example'
describe('modeling units', () => {
  it.each([
    ['2.54cm', 0.0254],
    ['1 in', 0.0254],
    ["-2'", -0.6096],
    ['1mm', 0.001],
    ['.05', 0.05],
  ] as const)('parses %s', (value, result) => expect(lengthInMeters(value)).toBe(result))
  it.each(['12abc', 'NaN', 'in', '1e22', ''])('rejects %s', (s) =>
    expect(() => lengthInMeters(s)).toThrow(),
  )
  it('keeps snapping stable across the origin', () => expect(snap(-0.30000001, 0.1)).toBe(-0.3))
})
describe('profile geometry', () => {
  it('extrudes a concave L and retains its volume after a world-space conversion', () => {
    const p = addPart(empty(), {
      ...footprint(
        [
          [0, 0],
          [4, 0],
          [4, 1],
          [1, 1],
          [1, 4],
          [0, 4],
        ],
        true,
      ),
      h: 3,
      angle: 30,
    })
    const g = worldGeometry(p)
    expect(metrics(g).volume).toBeCloseTo(21, 4)
    const converted = addPart(empty(), fromTriangles(g.getAttribute('position').array))
    expect(metrics(geometry(converted)).volume).toBeCloseTo(21, 4)
  })
  it('holds the opposite face fixed for a negative normal', () => {
    const p = addPart(empty(), { w: 4, d: 3, h: 2 })
    resizeFace(p, new Vector3(-1, 0, 0), 1.5)
    expect(p.w).toBe(5.5)
    expect(p.x + p.w / 2).toBe(2)
    resizeFace(p, new Vector3(0, -1, 0), -1)
    expect(p.y + p.h).toBe(2)
  })
  it('supports a local plane attached to a vertical surface', () => {
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(1, 0, 0))
    const p = addPart(empty(), { q: q.toArray(), w: 2, d: 3 })
    resizeFace(p, new Vector3(1, 0, 0), 0.5)
    expect(metrics(worldGeometry(p)).volume).toBeCloseTo(3)
  })
})
describe('persistence', () => {
  it('round-trips every example part', () => {
    const doc = villa()
    expect(parseProject(JSON.stringify(doc))).toEqual(doc)
  })
  it('rejects invalid layer references, malformed meshes and duplicate ids', () => {
    const doc = empty(),
      p = addPart(doc)
    for (const bad of [
      { layer: 'missing' },
      { kind: 'mesh', triangles: [1, 2] },
      { q: [2, 0, 0, 1] },
      { w: -1 },
      { finish: 'red' },
    ])
      expect(() => parseProject(JSON.stringify({ ...doc, parts: [{ ...p, ...bad }] }))).toThrow()
    doc.parts.push(p)
    expect(() => parseProject(JSON.stringify(doc))).toThrow()
  })
  it('truncates redo on a new edit', () => {
    const h = new History(empty()),
      original = JSON.stringify(h.doc)
    addPart(h.doc)
    h.record(original)
    h.step()
    expect(h.canRedo).toBe(true)
    h.doc.title = 'New branch'
    h.record(original)
    expect(h.canRedo).toBe(false)
  })
})

import { partsList, sectionLines, sectionSvg } from '../../src/drawings'
import { Plane } from 'three'
describe('shop documents', () => {
  it('generates scaled section lines and safely escapes titles', () => {
    const doc = empty()
    addPart(doc, { w: 3, d: 2, h: 1 })
    const lines = sectionLines(doc.parts, new Plane(new Vector3(0, 1, 0), -0.4))
    expect(lines).toHaveLength(8)
    const svg = sectionSvg(lines, '<Title>')
    expect(svg).toContain('&lt;Title&gt;')
    expect(svg).toContain('3 m</text>')
    expect(svg).toContain('2 m</text>')
    expect(sectionLines(doc.parts, new Plane(new Vector3(0, 1, 0), -3))).toHaveLength(0)
  })
  it('counts identical pieces and escapes spreadsheet formulas', () => {
    const doc = empty()
    addPart(doc, { name: '=test', h: 0.5 })
    addPart(doc, { name: '=test', h: 0.5, x: 5 })
    const list = partsList(doc.parts)
    expect(list).toContain("'=test")
    expect(list).toContain('"500",2')
  })
})
