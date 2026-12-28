import { test, expect } from 'vitest'
import { addPart, empty, parseProject } from '../../src/model'
import { pathOf, regroup, commonScope, copyMembership, inside } from '../../src/groups'

test('regrouping preserves nested membership across hidden layers', () => {
  const doc = empty()
  doc.layers.push({ name: 'Hidden', hidden: true })
  const a = addPart(doc, { group: 1 }),
    b = addPart(doc, { group: 1, layer: 'Hidden' }),
    c = addPart(doc)
  regroup(doc, [a, c], [], false)
  expect(pathOf(b)).toEqual([2, 1])
  expect(commonScope([a, b, c])).toEqual([2])
  expect(inside(b, [2, 1])).toBe(true)
  regroup(doc, [c], [], true)
  expect(doc.parts.map(pathOf)).toEqual([[1], [1], []])
  expect(parseProject(JSON.stringify(doc)).parts).toHaveLength(3)
})
test('copy a subassembly with new descendants and an unchanged parent', () => {
  const doc = empty(),
    part = addPart(doc, { parents: [6, 4], group: 2 })
  const sibling = addPart(doc, { parents: [6, 4], group: 3 })
  const map = new Map<number, number>()
  let id = 6
  const copy = doc.parts.map((p) => copyMembership(p, 1, map, () => ++id))
  expect(copy).toEqual([
    { parents: [6, 7], group: 8 },
    { parents: [6, 7], group: 9 },
  ])
  expect(commonScope([part, sibling])).toEqual([6, 4])
})
test('validate paths and prevent cycles and multiple parents', () => {
  const doc = empty()
  addPart(doc, { group: 2, parents: [1] })
  for (const parents of [[1, 2], [5], [0], [-1], Array(32).fill(1)]) {
    const bad = structuredClone(doc)
    addPart(bad, { group: 2, parents })
    expect(() => parseProject(JSON.stringify(bad))).toThrow()
  }
})
