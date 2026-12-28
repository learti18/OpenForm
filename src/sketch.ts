import { Vector3, Matrix4, Quaternion } from 'three'
import { type Part, type Point, type Project } from './model'
import { position, place, orient } from './geometry'

export function contains(points: Point[], x: number, y: number) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i],
      [bx, by] = points[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}
export function angleBetween([ax, az]: Point, [bx, bz]: Point) {
  return Math.atan2(ax * bz - az * bx, ax * bx + az * bz)
}
export function circularPoints(start: Point, sweep: number, pie: boolean): Point[] {
  const [x, z] = start
  const n = Math.max(3, Math.ceil((Math.abs(sweep) * 32) / Math.PI))
  const points: Point[] = pie ? [[0, 0]] : []
  for (let i = 0; i <= n; i++) {
    const a = (sweep * i) / n
    points.push([x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)])
  }
  return points
}
export function rotatedCorners([x, z]: Point, width: number): Point[] {
  const length = Math.hypot(x, z)
  if (!length) throw Error('Choose the first side')
  const dx = (-z * width) / length,
    dz = (x * width) / length
  return [
    [0, 0],
    [x, z],
    [x + dx, z + dz],
    [dx, dz],
  ]
}
// A world reflection is orientation reversing. Pair it with a reflection of
// the local X coordinate so the part frame remains a proper rotation.
export function flip(doc: Project, parts: Part[], center: Vector3, axis: number) {
  const scale = new Vector3(1, 1, 1).setComponent(axis, -1)
  const mirror = new Matrix4().makeScale(scale.x, scale.y, scale.z)
  const local = new Matrix4().makeScale(-1, 1, 1)
  const ids = new Set(parts.map((p) => p.id))
  for (const p of parts) {
    const basis = new Matrix4().makeRotationFromQuaternion(orient(p))
    p.q = new Quaternion()
      .setFromRotationMatrix(basis.premultiply(mirror).multiply(local))
      .normalize()
      .toArray()
    p.angle = 0
    place(p, position(p).sub(center).multiply(scale).add(center))
    if (p.holes) p.holes = p.holes.map((loop) => loop.map(([x, z]) => [-x, z]))
    if (p.points) p.points = p.points.map(([x, z]) => [-x, z])
    if (p.triangles) {
      const a = p.triangles.slice()
      for (let i = 0; i < a.length; i += 9) {
        for (const k of [0, 3, 6]) a[i + k] *= -1
        for (let j = i + 3; j < i + 6; j++) [a[j], a[j + 3]] = [a[j + 3], a[j]]
      }
      p.triangles = a
    }
    delete p.component
    if (p.kind !== 'mesh') delete p.faceFinishes
  }
  for (const m of doc.dimensions ?? [])
    for (const a of [m.start, m.end]) if (a.part && ids.has(a.part)) a.xyz[0] *= -1
}

export function throughThree([x, y]: Point, [u, v]: Point): Point[] {
  const det = 2 * (x * v - y * u)
  if (Math.abs(det) < 1e-9)
    return [
      [0, 0],
      [x, y],
      [u, v],
    ]
  const r = x * x + y * y,
    s = u * u + v * v
  const cx = (r * v - s * y) / det,
    cy = (s * x - r * u) / det
  const start: Point = [-cx, -cy]
  let a = angleBetween(start, [u - cx, v - cy])
  if (a * det < 0) a += Math.sign(det) * Math.PI * 2
  return circularPoints(start, a, false).map(([p, q]) => [p + cx, q + cy])
}
