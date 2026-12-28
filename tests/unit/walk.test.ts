import { it, expect } from 'vitest'
import { BoxGeometry, Mesh, Vector3, PlaneGeometry } from 'three'
import { WalkSpace } from '../../src/walk'
import { addPart, empty } from '../../src/model'
import { worldGeometry } from '../../src/geometry'
import { autoFace } from '../../src/topology'

function block(x: number, y: number, z: number, w: number, h: number, d: number) {
  const obj = new Mesh(new BoxGeometry(w, h, d))
  obj.position.set(x, y, z)
  return obj
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
it('slides along a paper-thin wall without tunneling or hitting hidden parts', () => {
  const wall = new Mesh(new PlaneGeometry(10, 3))
  wall.position.set(0, 1.5, -2)
  const hidden = block(0, 1, -1, 8, 2, 0.1)
  hidden.visible = false
  const move = new WalkSpace([wall, hidden]).move(v(0, 1.65, 0), v(1, 0, -5), 1.65)
  expect(move.x).toBeCloseTo(1)
  expect(move.z).toBeLessThan(-1.78)
  expect(move.z).toBeGreaterThan(-1.86)
})
it('steps up and down a staircase at eye height and rejects a high obstacle', () => {
  const stairs = [0, 1, 2, 3, 4].map((i) => block(i * 0.4, -0.25 + i * 0.2, 0, 0.4, 0.5, 3))
  stairs.push(block(2, 1, 0, 0.4, 2, 3))
  const space = new WalkSpace(stairs)
  const eye = v(0, 1.65, 0)
  const step = space.move(eye, v(1.6, 0, 0), 1.65)
  expect(step.y).toBeCloseTo(0.8)
  const top = eye.clone().add(step)
  expect(space.move(top, v(0.8, 0, 0), 1.65).x).toBeLessThan(0.12)
  expect(space.move(top, v(-1.6, 0, 0), 1.65).y).toBeCloseTo(-0.8)
})
it('follows an incline then stops under a low ceiling', () => {
  const ramp = new Mesh(new PlaneGeometry(5, 8))
  ramp.rotation.x = -Math.PI / 2 + Math.atan(0.2)
  const space = new WalkSpace([ramp, block(0, 2.18, -2.5, 5, 0.1, 1)])
  const step = space.move(v(0, 1.65, 0), v(0, 0, -3), 1.65)
  expect(step.y).toBeCloseTo(-step.z * 0.2)
  expect(step.z).toBeGreaterThan(-2)
  expect(step.z).toBeLessThan(-1.7)
})
it('allows passage through the actual doorway of an extruded profile', () => {
  const doc = empty()
  addPart(doc, { w: 6, d: 3 })
  autoFace(doc, addPart(doc, { w: 1, d: 2.3, z: 0.3 }), '#ffffff')
  const wall = doc.parts.find((p) => p.holes)!
  wall.h = 0.2
  const obj = new Mesh(worldGeometry(wall))
  obj.rotation.x = Math.PI / 2
  obj.position.set(0, 1.5, -2)
  const space = new WalkSpace([obj])
  expect(space.move(v(0, 1.65, 0), v(0, 0, -4), 1.65).z).toBeCloseTo(-4)
  expect(space.move(v(2, 1.65, 0), v(0, 0, -4), 1.65).z).toBeGreaterThan(-2)
})
