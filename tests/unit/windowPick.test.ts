import { it, expect } from 'vitest'
import {
  Box2,
  Mesh,
  PlaneGeometry,
  PerspectiveCamera,
  BufferGeometry,
  Line,
  Vector3,
  Vector2,
} from 'three'
import { windowPick } from '../../src/windowPick'
const camera = new PerspectiveCamera(90, 1, 0.01, 100)
camera.position.z = 5
camera.updateMatrixWorld()
const square = new Mesh(new PlaneGeometry(4, 4))
const bounds = (a: number, b: number) => new Box2(new Vector2(a, a), new Vector2(b, b))
it('distinguishes a crossing box within a face from a window around its center', () => {
  expect(windowPick(square, camera, 100, 100, bounds(45, 55), false)).toBe(false)
  expect(windowPick(square, camera, 100, 100, bounds(45, 55), true)).toBe(true)
  expect(windowPick(square, camera, 100, 100, bounds(28, 72), false)).toBe(true)
  expect(windowPick(square, camera, 100, 100, bounds(71, 99), true)).toBe(false)
})
it('includes long crossing lines but ignores geometry behind the camera', () => {
  const line = new Line(
    new BufferGeometry().setFromPoints([new Vector3(-5, 0, 0), new Vector3(5, 0, 0)]),
  )
  expect(windowPick(line, camera, 100, 100, bounds(44, 56), true)).toBe(true)
  line.position.z = 6
  line.updateMatrixWorld()
  expect(windowPick(line, camera, 100, 100, bounds(44, 56), true)).toBe(false)
})
