import {
  Vector2,
  Vector3,
  EdgesGeometry,
  Matrix4,
  Plane,
  Ray,
  type Camera,
  type BufferGeometry,
} from 'three'
import { orient, position, up } from './geometry'
import type { Part, Point, Guide } from './model'
const V = Vector3
export type Segment = { a: Vector3; b: Vector3; part?: Part; guide?: number; round?: boolean }
export type Snap = { point: Vector3; kind: string; edge?: Segment; part?: Part; guide?: number }
type Features = { edges: Segment[]; centers: Vector3[] }
const cache = new WeakMap<BufferGeometry, Features>()

// Build the actual contour and cap boundaries, not the triangle diagonals.
// Work in model coordinates so float32 rendering doesn't change a snap.
export function features(part: Part, geometry: BufferGeometry): Features {
  const saved = cache.get(geometry)
  if (saved) return saved
  const edges: Segment[] = [],
    centers: Vector3[] = []
  const q = orient(part),
    origin = position(part)
  const world = (v: Vector3) => v.applyQuaternion(q).add(origin)
  const edge = (a: Vector3, b: Vector3, round = false) => {
    if (a.distanceToSquared(b) > 1e-16) edges.push({ a, b, part, round })
  }
  if (part.kind === 'mesh') {
    const g = new EdgesGeometry(geometry, 1)
    const attr = g.getAttribute('position')
    for (let i = 0; i < attr.count; i += 2)
      edge(
        world(new V().fromBufferAttribute(attr, i)),
        world(new V().fromBufferAttribute(attr, i + 1)),
      )
    g.dispose()
  } else if (part.kind !== 'bush') {
    const circle = part.kind === 'circle'
    const ring: Point[] =
      part.kind === 'box'
        ? [
            [-0.5, -0.5],
            [0.5, -0.5],
            [0.5, 0.5],
            [-0.5, 0.5],
          ]
        : circle
          ? Array.from({ length: 64 }, (_, i) => [
              0.5 * Math.cos((i * Math.PI) / 32),
              0.5 * Math.sin((i * Math.PI) / 32),
            ])
          : part.points!
    for (const loop of [ring, ...(part.holes ?? [])]) {
      const base = loop.map(([x, z]) => world(new V(x * part.w, 0, z * part.d)))
      const caps = [base]
      if (part.h) {
        const height = up.clone().applyQuaternion(q).multiplyScalar(part.h)
        const top = base.map((v) => v.clone().add(height))
        if (!circle) base.forEach((a, i) => edge(a, top[i]))
        caps.push(top)
      }
      for (const cap of caps) {
        if (circle || part.name === 'Regular polygon')
          centers.push(cap.reduce((sum, p) => sum.add(p), new V()).divideScalar(cap.length))
        cap.forEach((a, i) => {
          if (i + 1 < cap.length || part.kind !== 'line') edge(a, cap[(i + 1) % cap.length], circle)
        })
      }
    }
  }
  const result = { edges, centers }
  cache.set(geometry, result)
  return result
}
export function crossing(a: Segment, b: Segment) {
  const u = a.b.clone().sub(a.a),
    v = b.b.clone().sub(b.a)
  const normal = new V().crossVectors(u, v),
    denom = normal.lengthSq()
  if (denom < 1e-16 * u.lengthSq() * v.lengthSq() || !denom) return
  const offset = b.a.clone().sub(a.a)
  if (Math.abs(offset.dot(normal)) > 1e-6 * Math.sqrt(denom)) return
  const t = offset.clone().cross(v).dot(normal) / denom
  const s = offset.cross(u).dot(normal) / denom
  if (t < 0 || t > 1 || s < 0 || s > 1) return
  return a.a.clone().addScaledVector(u, t)
}
export function tangencies(center: Vector3, radius: number, normal: Vector3, start: Vector3) {
  const d = start.clone().sub(center)
  const length = d.lengthSq()
  if (length <= radius * radius || Math.abs(d.dot(normal)) > 1e-5) return []
  const foot = center.clone().addScaledVector(d, (radius * radius) / length)
  const offset = new V()
    .crossVectors(normal, d)
    .multiplyScalar((radius * Math.sqrt(length - radius * radius)) / length)
  return [foot.clone().add(offset), foot.sub(offset)]
}
export function guideEdge(
  guide: Guide,
  index: number,
  eye: Vector3,
  range: number,
): Segment | undefined {
  if (!guide.direction) return
  const origin = new V(...guide.point),
    dir = new V(...guide.direction)
  const reach = range + origin.distanceTo(eye)
  return {
    a: origin.clone().addScaledVector(dir, -reach),
    b: origin.addScaledVector(dir, reach),
    guide: index,
  }
}
type Query = {
  camera: Camera
  ray: Ray
  width: number
  height: number
  plane?: Plane
  clip?: Plane
  hit?: Vector3
  start?: Vector3
  origin?: Vector3
  guides?: Guide[]
  guidesOnly?: boolean
}
// Use a screen-space aperture independent of the camera scale. Reject distant
// parts before allocating any feature data for their geometry.
export function pickFeature(
  query: Query,
  objects: Iterable<[Part, BufferGeometry]>,
): Snap | undefined {
  const { camera, ray, width, height, plane, clip, start, hit } = query
  const perspective = camera.projectionMatrix.elements[15] === 0
  const matrix = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const pixel = ray.at(1, new V()).applyMatrix4(matrix)
  const cursor = new Vector2((pixel.x * width) / 2, (pixel.y * height) / 2)
  const depthVector = new V(),
    temp = new V(),
    proj = new V(),
    foot = new V()
  const tolerance = 20 / (height * camera.projectionMatrix.elements[5])
  const candidates: { edge: Segment; distance: number }[] = []
  let score = Infinity,
    best: Snap | undefined
  function offer(
    p: Vector3,
    kind: string,
    priority: number,
    edge?: Segment,
    part = edge?.part,
    guide = edge?.guide,
  ) {
    if (plane && Math.abs(plane.distanceToPoint(p)) > 0.00002) return
    if (clip && clip.distanceToPoint(p) < -1e-6) return
    proj.copy(p).applyMatrix4(matrix)
    if (proj.z > 1 || proj.z < -1) return
    const dist = Math.hypot((proj.x * width) / 2 - cursor.x, (proj.y * height) / 2 - cursor.y)
    if (dist > (priority >= 3 ? 6 : 9)) return
    const depth = depthVector.copy(p).sub(ray.origin).dot(ray.direction)
    if (
      guide === undefined &&
      hit &&
      depth >
        depthVector.copy(hit).sub(ray.origin).dot(ray.direction) +
          tolerance * (perspective ? depth : 1) * 2
    )
      return
    const weight = priority * 10 + dist
    if (weight >= score) return
    score = weight
    best = { point: p.clone(), kind, edge, part, guide }
  }
  function consider(edge: Segment, aperture: number) {
    const { a, b, guide } = edge
    const distance = ray.distanceSqToSegment(a, b, undefined, foot)
    if (distance > aperture ** 2) return
    if (
      guide !== undefined &&
      distance > (tolerance * (perspective ? foot.distanceTo(camera.position) : 1)) ** 2
    )
      return
    if (guide === undefined) {
      if (!edge.round) {
        offer(a, 'Endpoint', 0, edge)
        offer(b, 'Endpoint', 0, edge)
        offer(temp.copy(a).lerp(b, 0.5), 'Midpoint', 1, edge)
      }
      offer(foot, 'On edge', 3, edge)
    } else offer(foot, 'On guide', 3, edge)
    if (plane) {
      const da = plane.distanceToPoint(a),
        db = plane.distanceToPoint(b)
      if (da * db < 0 && Math.abs(da - db) > 0.00002)
        offer(temp.copy(a).lerp(b, da / (da - db)), 'Intersection', 1, edge)
    }
    if (!edge.round) candidates.push({ edge, distance })
  }
  if (!query.guidesOnly) {
    for (const [p, g] of objects) {
      if (p.kind === 'bush') continue
      const center = position(p),
        radius = Math.hypot(p.w / 2, p.h, p.d / 2)
      const aperture = tolerance * (perspective ? center.distanceTo(camera.position) + radius : 1)
      if (ray.distanceSqToPoint(center) > (radius + aperture) ** 2) continue
      const f = features(p, g)
      for (const center of f.centers) {
        offer(center, 'Center', 0, undefined, p)
        if (start && p.kind === 'circle' && Math.abs(p.w - p.d) < 1e-6) {
          for (const tangent of tangencies(
            center,
            p.w / 2,
            up.clone().applyQuaternion(orient(p)),
            start,
          ))
            offer(tangent, 'Tangent', 0, undefined, p)
        }
      }
      for (const edge of f.edges) consider(edge, aperture)
    }
    if (query.origin && !hit) offer(query.origin, 'Origin', 1)
  }
  for (const [index, guide] of (query.guides ?? []).entries()) {
    const edge = guideEdge(guide, index, camera.position, 1000000)
    if (edge) consider(edge, Infinity)
    else offer(new V(...guide.point), 'Guide point', 0, undefined, undefined, index)
  }
  // Limit pair testing in dense views. Screen-space coincidences between
  // skew lines must never masquerade as a three-dimensional intersection.
  const nearby = candidates.sort((a, b) => a.distance - b.distance).slice(0, 24)
  for (let i = 0; i < nearby.length; i++)
    for (let j = 0; j < i; j++) {
      const { edge } = nearby[i]
      const p = crossing(edge, nearby[j].edge)
      if (p) offer(p, 'Intersection', 0, edge)
    }
  return best
}

export type Alignment = { kind: string; direction: Vector3; reference?: Segment }
export function inferDirection(
  start: Vector3,
  raw: Vector3,
  normal: Vector3,
  axes: Vector3[],
  refs: Segment[],
  screen: (v: Vector3) => Vector2,
) {
  const delta = raw.clone().sub(start)
  const pointer = screen(raw)
  if (screen(start).distanceTo(pointer) < 14) return
  let best: Alignment | undefined,
    score = 6
  function test(direction: Vector3, kind: string, reference?: Segment) {
    if (direction.lengthSq() < 1e-16) return
    direction.normalize()
    if (Math.abs(normal.dot(direction)) > 0.00001) return
    const along = delta.dot(direction)
    const point = start.clone().addScaledVector(direction, along)
    if (point.distanceToSquared(raw) > delta.lengthSq() * 0.014) return
    const gap = screen(point).distanceTo(pointer)
    if (gap >= score - 0.0001) return
    score = gap
    best = { direction: direction.multiplyScalar(Math.sign(along)), kind, reference }
  }
  for (const ref of refs) {
    const dir = ref.b.clone().sub(ref.a).normalize()
    if (Math.abs(dir.dot(normal)) > 1e-5) continue
    test(dir.clone(), 'Parallel', ref)
    test(dir.cross(normal), 'Perpendicular', ref)
  }
  axes.forEach((a, i) => test(a.clone(), ['X axis', 'Y axis', 'Z axis'][i]))
  return best
}

// Closest approach of the camera ray to the locked line. A projected
// metre changes size with depth, so screen vectors alone distort long moves.
export function axisDistance(ray: Ray, start: Vector3, axis: Vector3) {
  const cos = axis.dot(ray.direction),
    den = 1 - cos * cos
  if (den < 1e-5) return
  const delta = ray.origin.clone().sub(start)
  const t = (axis.dot(delta) - cos * ray.direction.dot(delta)) / den
  if (cos * t - ray.direction.dot(delta) < 0) return
  return t
}
