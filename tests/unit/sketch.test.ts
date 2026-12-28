import { expect, test } from 'vitest'
import { angleBetween, throughThree, contains, rotatedCorners } from '../../src/sketch'
test('three points select the major or minor arc', () => {
  const a = throughThree([2, 0], [1, 1])
  expect(a[0][0]).toBeCloseTo(0)
  expect(a.at(-1)![0]).toBeCloseTo(1)
  expect(a.at(-1)![1]).toBeCloseTo(1)
  expect(a.length).toBe(49)
})
test('a rotated rectangle has orthogonal sides and contains the center', () => {
  const pts = rotatedCorners([3, 4], 2)
  expect(angleBetween(pts[1], pts[3])).toBeCloseTo(Math.PI / 2)
  expect(contains(pts, 0.7, 2.6)).toBe(true)
  expect(contains(pts, 10, 10)).toBe(false)
})
