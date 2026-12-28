import { expect, test } from 'vitest'
import { Vector3 } from 'three'
import { FrustumFit, tangent, ViewHistory, directions } from '../../src/camera'
test('fit all perspective points, including deep near corners at different aspect ratios', () => {
  const points = [
    new Vector3(-8, 7, 20),
    new Vector3(11, -12, -3),
    new Vector3(-14, 1, -6),
    new Vector3(4, 9, 15),
  ]
  for (const [w, h] of [
    [1440, 800],
    [500, 900],
    [1200, 300],
  ]) {
    for (const fov of [5, 35, 80, 120]) {
      const fit = new FrustumFit(w, h, fov)
      points.forEach((p) => fit.include(p))
      const { x, y, distance } = fit.solve()
      for (const p of points) {
        const halfHeight = (distance - p.z) * tangent(fov)
        expect(halfHeight).toBeGreaterThan(0)
        expect(((Math.abs(p.x - x) / halfHeight) * h) / w).toBeLessThanOrEqual(0.830001)
        expect(Math.abs(p.y - y) / halfHeight).toBeLessThan(0.8)
      }
    }
  }
})
test('camera history is separate from model history and drops the next branch', () => {
  const h = new ViewHistory()
  const state = (eye: number[]) => ({ eye, target: [0, 0, 0], perspective: true, zoom: 1, fov: 35 })
  const home = state(directions.Home),
    front = state(directions.Front)
  h.push(home)
  expect(h.step(front)).toEqual(home)
  expect(h.step(home, true)).toEqual(front)
  h.step(front)
  h.push(home)
  expect(h.step(state(directions.Iso), true)).toBeUndefined()
})

import { solvePhoto } from '../../src/camera'
test('photo calibration reconstructs a tilted 35 degree centered lens and 30 degree yaw', () => {
  const focal = 400 / tangent(35),
    pitch = Math.PI / 18,
    yaw = Math.PI / 6
  const horizon = 400 - focal * Math.tan(pitch)
  const points: [number, number][] = []
  for (const x of [
    500 - focal / (Math.tan(yaw) * Math.cos(pitch)),
    500 + (focal * Math.tan(yaw)) / Math.cos(pitch),
  ]) {
    for (const slope of [-0.065, 0.065])
      for (const u of [300, 600]) points.push([u, horizon + slope * (u - x)])
  }
  const p = solvePhoto(points, 1000, 800)
  expect(p.fov).toBeCloseTo(35, 7)
  expect(p.direction.y).toBeCloseTo(Math.sin(pitch), 7)
  expect(p.direction.x / p.direction.z).toBeCloseTo(Math.tan(yaw), 7)
  expect(() => solvePhoto(Array(8).fill([1, 1]), 1000, 800)).toThrow()
})
