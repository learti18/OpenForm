import * as T from 'three'
import { round, type Part } from './model'
export const up = new T.Vector3(0, 1, 0)
export const position = (p: Part) => new T.Vector3(p.x, p.y, p.z)
export function orient(p: Part) {
  const q = new T.Quaternion().fromArray(p.q ?? [0, 0, 0, 1])
  return q.multiply(new T.Quaternion().setFromAxisAngle(up, (p.angle * Math.PI) / 180))
}
export function place(p: Part, v: T.Vector3) {
  p.x = round(v.x)
  p.y = round(v.y)
  p.z = round(v.z)
}
export function geometry(p: Part): T.BufferGeometry {
  const { w, h, d } = p
  if (p.kind === 'mesh') {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p.triangles!, 3))
    g.scale(w, h, d)
    g.computeVertexNormals()
    return g
  }
  if (p.kind === 'line')
    return new T.BufferGeometry().setFromPoints(
      p.points!.map(([x, z]) => new T.Vector3(x * w, 0, z * d)),
    )
  if (p.kind === 'path') {
    const shape = new T.Shape(p.points!.map(([x, z]) => new T.Vector2(x * w, -z * d)))
    for (const ring of p.holes ?? [])
      shape.holes.push(new T.Path(ring.map(([x, z]) => new T.Vector2(x * w, -z * d))))
    const g = h
      ? new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false })
      : new T.ShapeGeometry(shape)
    return g.rotateX(-Math.PI / 2)
  }
  if (p.kind === 'bush')
    return new T.IcosahedronGeometry(0.5, 1).scale(w, h, d).translate(0, h / 2, 0)
  if (p.kind === 'circle')
    return h
      ? new T.CylinderGeometry(0.5, 0.5, h, 64).scale(w, 1, d).translate(0, h / 2, 0)
      : new T.CircleGeometry(0.5, 64).rotateX(-Math.PI / 2).scale(w, 1, d)
  return h
    ? new T.BoxGeometry(w, h, d).translate(0, h / 2, 0)
    : new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2)
}
export function worldGeometry(p: Part) {
  return geometry(p).applyQuaternion(orient(p)).translate(p.x, p.y, p.z)
}
export function fromTriangles(coords: ArrayLike<number>): Partial<Part> {
  if (!coords.length || coords.length % 9 || coords.length > 2700000)
    throw Error('Expected 1–300,000 triangles')
  const bounds = new T.Box3().setFromArray(Array.from(coords)),
    center = bounds.getCenter(new T.Vector3()),
    size = bounds.getSize(new T.Vector3())
  center.y = bounds.min.y
  if (![...size, ...center].every((n) => Number.isFinite(n) && Math.abs(n) < 100000))
    throw Error('Check model size and units')
  const triangles = Array.from(
    coords,
    (n, i) => (n - center.getComponent(i % 3)) / (size.getComponent(i % 3) || 1),
  )
  return {
    kind: 'mesh',
    name: 'Solid',
    triangles,
    w: size.x,
    h: size.y,
    d: size.z,
    x: center.x,
    y: center.y,
    z: center.z,
  }
}
export function metrics(g: T.BufferGeometry) {
  const pos = g.getAttribute('position'),
    idx = g.index
  const v = (i: number) => new T.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i)
  let volume = 0,
    area = 0
  for (let i = 0; i < (idx?.count ?? pos.count); i += 3) {
    const a = v(i),
      b = v(i + 1),
      c = v(i + 2)
    area += new T.Triangle(a, b, c).getArea()
    volume += a.dot(b.cross(c)) / 6
  }
  return { area, volume: Math.abs(volume) }
}
// Stretch the picked end and leave its opposite face fixed.
export function resizeFace(p: Part, normal: T.Vector3, distance: number) {
  const n = normal.clone().applyQuaternion(orient(p).invert())
  const axis = Math.abs(n.x) > 0.999 ? 'x' : Math.abs(n.z) > 0.999 ? 'z' : 'y'
  const key = axis === 'x' ? 'w' : axis === 'z' ? 'd' : 'h'
  if (
    p.kind === 'line' ||
    (p.kind !== 'box' && Math.abs(n.y) < 0.999) ||
    p.kind === 'bush' ||
    p.kind === 'mesh'
  )
    throw Error('Choose a box face or a flat profile cap')
  const change = Math.max(key === 'h' ? -p.h : 0.00001 - p[key], distance)
  const delta = key !== 'h' ? change / 2 : n.y < 0 ? change : 0
  place(p, position(p).addScaledVector(normal, delta))
  p[key] = round(p[key] + change)
}

// A boolean result is triangle soup. Recover the contiguous planar patch under
// the cursor, then stretch the adjacent faces by moving shared vertices too.
function planarPatch(g: T.BufferGeometry, part: Part, face: number) {
  const a = g.getAttribute('position')
  const read = (i: number) => new T.Vector3().fromBufferAttribute(a, i)
  const triangle = (i: number) => new T.Triangle(read(i), read(i + 1), read(i + 2))
  const start = face * 3
  const cap = triangle(start)
  const normal = cap.getNormal(new T.Vector3())
  const epsilon = Math.max(part.w, part.d, part.h) * 1e-6
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(normal, cap.a)
  const key = (i: number) => read(i).toArray().join(',')
  const neighbors = new Map<string, number[]>()
  const edges = (i: number) => {
    const corners = [key(i), key(i + 1), key(i + 2)]
    return corners.map((x, j) => [x, corners[(j + 1) % 3]].sort().join('|'))
  }
  for (let i = 0; i < a.count; i += 3) {
    const tri = triangle(i)
    if (
      tri.getNormal(new T.Vector3()).dot(normal) < 0.999999 ||
      Math.abs(plane.distanceToPoint(tri.a)) > epsilon
    )
      continue
    for (const edge of edges(i)) {
      if (!neighbors.has(edge)) neighbors.set(edge, [])
      neighbors.get(edge)!.push(i)
    }
  }
  const todo = [start],
    seen = new Set<number>(),
    vertices = new Set<string>()
  while (todo.length) {
    const i = todo.pop()!
    if (seen.has(i)) continue
    seen.add(i)
    for (let j = i; j < i + 3; j++) vertices.add(key(j))
    for (const edge of edges(i)) todo.push(...(neighbors.get(edge) ?? []))
  }
  return { a, vertices, key, read, normal, epsilon, plane, seen }
}
export function paintFace(part: Part, face: number, color: string) {
  if (!part.h || part.kind === 'line') {
    part.finish = color
    delete part.faceFinishes
    return
  }
  const source = geometry(part)
  const g = source.index ? source.toNonIndexed() : source
  const painted = { ...part.faceFinishes }
  try {
    const side = source.groups[0]
    const indices =
      part.kind === 'circle' && side && face * 3 < side.count
        ? Array.from({ length: side.count / 3 }, (_, i) => i)
        : Array.from(planarPatch(g, part, face).seen, (i) => i / 3)
    for (const i of indices) {
      if (color === part.finish) delete painted[i]
      else painted[i] = color
    }
    part.faceFinishes = Object.keys(painted).length ? painted : undefined
  } finally {
    g.dispose()
    if (g !== source) source.dispose()
  }
}
export function stretchPatch(part: Part, face: number, amount: number) {
  if (!amount) return
  const g = geometry(part)
  const { a, vertices, key, read, normal, epsilon, plane } = planarPatch(g, part, face)
  for (let i = 0; i < a.count; i++) {
    const v = read(i)
    if (vertices.has(key(i))) v.addScaledVector(normal, amount)
    else {
      const depth = plane.distanceToPoint(v)
      if (amount < 0 && depth < -epsilon && depth >= amount - epsilon)
        throw Error('Move stopped before crossing another face')
    }
    a.setXYZ(i, v.x, v.y, v.z)
  }
  const spec = fromTriangles(a.array)
  const offset = new T.Vector3(spec.x, spec.y, spec.z).applyQuaternion(orient(part))
  const anchor = position(part).add(offset)
  Object.assign(part, spec, { name: part.name })
  place(part, anchor)
  g.dispose()
}
