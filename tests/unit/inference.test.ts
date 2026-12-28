import { it, expect } from 'vitest'
import {
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Vector3,
  Vector2,
  Quaternion,
  type Camera,
} from 'three'
import { addPart, empty, footprint, parseProject, type Part } from '../../src/model'
import { geometry, up } from '../../src/geometry'
import {
  axisDistance,
  crossing,
  features,
  inferDirection,
  pickFeature,
  tangencies,
} from '../../src/inference'
import { guideAt, guideSvg, offsetDirection } from '../../src/guides'

const v = (x: number, z: number, y = 0) => new Vector3(x, y, z)
const ortho = new OrthographicCamera(-5, 5, 5, -5, 0.01, 200)
const lens = new PerspectiveCamera(35, 1, 0.01, 200)
for (const camera of [ortho, lens]) {
  camera.position.set(0, 10, camera === ortho ? 0 : 6)
  camera.up.set(0, 0, -1)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
}
const plane = new Plane(up, 0)
function pick(p: Part, point: Vector3, camera: Camera = ortho, dx = 0, dy = 0, start?: Vector3) {
  const pixel = point.clone().project(camera)
  const caster = new Raycaster()
  caster.setFromCamera(new Vector2(pixel.x + dx / 500, pixel.y - dy / 500), camera)
  return pickFeature({ camera, width: 1000, height: 1000, ray: caster.ray, plane, start }, [
    [p, geometry(p)],
  ])
}
it('snaps just beyond a boundary in screen pixels and ignores hidden triangulation diagonals', () => {
  const p = addPart(empty(), { w: 4, d: 4 })
  for (const camera of [ortho, lens]) {
    expect(pick(p, v(2, 2), camera, 5, 3)?.kind).toBe('Endpoint')
    expect(pick(p, v(0, 2), camera, 0, 5)?.kind).toBe('Midpoint')
    expect(pick(p, v(1, 2), camera, 0, 4)?.kind).toBe('On edge')
    expect(pick(p, v(1, 2), camera, 0, 12)).toBeUndefined()
    expect(pick(p, v(0, 0), camera)).toBeUndefined()
  }
})
it('recognizes the longest edge of a triangular face and a through hole in an extrusion', () => {
  const p = addPart(
    empty(),
    footprint(
      [
        [0, 0],
        [4, 0],
        [0, 3],
      ],
      true,
    ),
  )
  expect(pick(p, v(2, 1.5))?.point.toArray()).toEqual([2, 0, 1.5])
  const ring = addPart(empty(), {
    ...footprint(
      [
        [-3, -3],
        [3, -3],
        [3, 3],
        [-3, 3],
      ],
      true,
    ),
    h: 1,
    holes: [
      [
        [-0.25, -0.25],
        [0.25, -0.25],
        [0.25, 0.25],
        [-0.25, 0.25],
      ],
    ],
  })
  expect(features(ring, geometry(ring)).edges).toHaveLength(24)
  expect(pick(ring, v(1.5, 0))?.kind).toBe('Midpoint')
})
it('distinguishes skew segments from real intersections and respects the working plane', () => {
  const a = { a: v(-4, 0), b: v(4, 0) },
    b = { a: v(1, -1), b: v(1, 1) }
  expect(crossing(a, b)?.toArray()).toEqual([1, 0, 0])
  expect(crossing(a, { a: v(1, -1, 1), b: v(1, 1, 1) })).toBeUndefined()
  const elevated = addPart(empty(), { y: 1, w: 4, d: 4 })
  expect(pick(elevated, v(2, 2))).toBeUndefined()
})
it('infers parallel and perpendicular to a sloped line in a tilted sketch', () => {
  const q = new Quaternion().setFromAxisAngle(v(1, 0), 0.83)
  const tilt = (x: number, z: number) => v(x, z).applyQuaternion(q)
  const normal = up.clone().applyQuaternion(q)
  const screen = (p: Vector3) => new Vector2(p.x * 100, p.z * 100)
  const edge = { a: tilt(1, 1), b: tilt(4, 3) }
  for (const [x, z, kind] of [
    [3, 2, 'Parallel'],
    [-2, 3, 'Perpendicular'],
  ] as const) {
    const r = inferDirection(v(0, 0), tilt(x + 0.02, z), normal, [], [edge], screen)
    expect(r?.kind).toBe(kind)
    expect(r?.direction.dot(tilt(x, z).normalize())).toBeCloseTo(1, 9)
  }
  expect(inferDirection(v(0, 0), tilt(2, 2), normal, [], [edge], screen)).toBeUndefined()
  expect(offsetDirection(edge, normal)?.dot(edge.b.clone().sub(edge.a))).toBeCloseTo(0)
})
it('recognizes centers and analytically solves both external tangent contacts', () => {
  const p = addPart(empty(), { w: 4, d: 4, kind: 'circle' })
  const start = v(4, 0)
  expect(pick(p, v(0, 0))?.kind).toBe('Center')
  for (const t of tangencies(v(0, 0), 2, up, start)) {
    expect(t.length()).toBeCloseTo(2, 9)
    expect(t.dot(start.clone().sub(t))).toBeCloseTo(0, 9)
    expect(pick(p, t, lens, 0, 0, start)?.kind).toBe('Tangent')
  }
  expect(tangencies(v(0, 0), 2, up, v(1, 1))).toEqual([])
})
it('clips guide lines at the viewport, infers their intersection and validates saved directions', () => {
  const guides = [guideAt(v(1, 0), v(0, 1)), guideAt(v(0, 2), v(1, 0)), guideAt(v(-2, -2))]
  for (const camera of [ortho, lens]) {
    const svg = guideSvg(guides, undefined, camera, 1000, 1000)
    expect(svg.match(/<line /g)).toHaveLength(2)
    expect(svg).not.toMatch(/NaN|Infinity/)
    const target = v(1, 2).project(camera),
      caster = new Raycaster()
    caster.setFromCamera(new Vector2(target.x + 0.004, target.y - 0.002), camera)
    const snap = pickFeature(
      { camera, ray: caster.ray, width: 1000, height: 1000, guides, plane },
      [],
    )
    expect(snap?.kind).toBe('Intersection')
    expect(snap!.point.distanceTo(v(1, 2))).toBeLessThan(1e-7)
  }
  const doc = { ...empty(), guides }
  expect(parseProject(JSON.stringify(doc))).toEqual(doc)
  guides[0].direction = [0, 0, 0]
  expect(() => parseProject(JSON.stringify(doc))).toThrow()
})

it('recovers true distances along a receding locked axis under perspective', () => {
  const caster = new Raycaster()
  const start = v(-2, 2),
    axis = v(1, -2).normalize()
  for (const t of [-1, 0, 0.25, 8, 18]) {
    const target = start.clone().addScaledVector(axis, t).project(lens)
    caster.setFromCamera(new Vector2(target.x, target.y), lens)
    expect(axisDistance(caster.ray, start, axis)).toBeCloseTo(t, 7)
  }
  expect(axisDistance(caster.ray, start, caster.ray.direction)).toBeUndefined()
})
