import { membership, commonScope } from './groups'
import * as T from 'three'
import { orient, position, place } from './geometry'
import { addPart, footprint, type Project, type Point, type Part } from './model'

// Split intersections before walking directed edges. A directed edge has one
// successor, namely the first clockwise turn from its reverse at the far end.
const eps = 1e-6
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1]
const pointKey = (p: Point) => p.map((x) => Math.round(x / eps)).join(',')
export function signedArea(loop: Point[]) {
  return loop.reduce((sum, p, i) => sum + cross(p, loop[(i + 1) % loop.length]), 0) / 2
}
type Edge = { a: Point; b: Point }
export function regions(segments: Edge[]) {
  if (segments.length > 2500) throw Error('Select a smaller set of edges for face creation')
  const lines = segments
    .filter(({ a, b }) => pointKey(a) !== pointKey(b))
    .map(({ a, b }) => ({ a, b, r: sub(b, a), cuts: [0, 1] }))
  function mark(line: (typeof lines)[number], t: number) {
    if (t > 0 && t < 1) line.cuts.push(t)
  }
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    for (let j = i + 1; j < lines.length; j++) {
      const m = lines[j]
      const d = sub(m.a, l.a),
        denom = cross(l.r, m.r)
      if (Math.abs(denom) < 1e-12) {
        if (Math.abs(cross(d, l.r)) > eps * Math.hypot(...l.r)) continue
        for (const endpoint of [m.a, m.b]) mark(l, dot(sub(endpoint, l.a), l.r) / dot(l.r, l.r))
        for (const endpoint of [l.a, l.b]) mark(m, dot(sub(endpoint, m.a), m.r) / dot(m.r, m.r))
      } else {
        const t = cross(d, m.r) / denom,
          u = cross(d, l.r) / denom
        if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) {
          mark(l, t)
          mark(m, u)
        }
      }
    }
  }
  const points: Point[] = [],
    ids = new Map<string, number>(),
    adj: Set<number>[] = []
  function vertex(p: Point) {
    const key = pointKey(p)
    if (!ids.has(key)) {
      if (points.length >= 16000) throw Error('Too many intersections in sketch')
      ids.set(key, points.length)
      points.push(p)
      adj.push(new Set())
    }
    return ids.get(key)!
  }
  for (const { a, r, cuts } of lines) {
    let start = vertex(a)
    for (const t of cuts.sort((a, b) => a - b)) {
      const end = vertex([a[0] + t * r[0], a[1] + t * r[1]])
      if (end !== start) {
        adj[start].add(end)
        adj[end].add(start)
      }
      start = end
    }
  }
  const ordered = adj.map((neighbors, i) => {
    const angle = (j: number) =>
      Math.atan2(points[j][1] - points[i][1], points[j][0] - points[i][0])
    return [...neighbors].sort((a, b) => angle(a) - angle(b))
  })
  const visited = new Set<string>(),
    interior = new Set<string>(),
    faces: Point[][] = []
  for (let i = 0; i < ordered.length; i++)
    for (const j of ordered[i]) {
      if (visited.has(i + ':' + j)) continue
      let u = i,
        v = j
      const path: number[] = []
      do {
        visited.add(u + ':' + v)
        // Remove spikes left when the traversal returns along a dangling edge.
        if (path.length >= 2 && path.at(-2) === u) path.pop()
        else path.push(u)
        const row = ordered[v]
        const next = row[(row.indexOf(u) + row.length - 1) % row.length]
        u = v
        v = next
      } while (u !== i || v !== j)
      while (path.length >= 3 && path[1] === path.at(-1)) {
        path.shift()
        path.pop()
      }
      if (path.length < 3 || new Set(path).size !== path.length) continue
      const poly = path.map((k) => points[k])
      if (signedArea(poly) <= eps * eps) continue
      faces.push(poly)
      for (let k = 0; k < path.length; k++) {
        const a = path[k],
          b = path[(k + 1) % path.length]
        interior.add(a + ':' + b)
        interior.add(b + ':' + a)
      }
    }
  const loose: Edge[] = []
  for (let i = 0; i < ordered.length; i++)
    for (const j of ordered[i]) {
      if (i < j && !interior.has(i + ':' + j)) loose.push({ a: points[i], b: points[j] })
    }
  return { faces, loose }
}
function outline(p: Part): Point[] {
  if (p.kind === 'box')
    return [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ]
  if (p.kind === 'circle')
    return Array.from({ length: 64 }, (_, i) => [
      0.5 * Math.cos((i * Math.PI) / 32),
      0.5 * Math.sin((i * Math.PI) / 32),
    ])
  return p.points!
}
function edges(points: Point[], closed: boolean) {
  return points
    .slice(closed ? 0 : 1)
    .map((_, i) => ({ a: points[i], b: points[(i + 1) % points.length] }))
}
export function stitch(doc: Project, parts: Part[], finish: string, explicit = false) {
  if (
    !parts.length ||
    parts.some((p) => p.h || !['line', 'path', 'box', 'circle'].includes(p.kind))
  )
    throw Error('Select flat faces and open lines in a common plane')
  const base = parts[0],
    q = orient(base),
    inv = q.clone().invert(),
    origin = position(base)
  const project = (p: Part) => {
    const rot = orient(p)
    return outline(p).map(([x, z]): Point => {
      const v = new T.Vector3(x * p.w, 0, z * p.d)
        .applyQuaternion(rot)
        .add(position(p))
        .sub(origin)
        .applyQuaternion(inv)
      if (Math.abs(v.y) > 0.00002) throw Error('The selected parts are on different planes')
      return [Math.round(v.x / eps) * eps, Math.round(v.z / eps) * eps]
    })
  }
  const contours = parts.map(project)
  const segments = parts.flatMap((p, i) => edges(contours[i], p.kind !== 'line'))
  const { faces, loose } = regions(segments)
  const flat = parts.filter((p) => p.kind !== 'line')
  if (faces.length <= flat.length) {
    if (explicit) throw Error('Connect the ends or draw across a face to form a new region')
    return []
  }
  const groups = membership(commonScope(parts))
  const ids = new Set(parts.map((p) => p.id))
  doc.parts = doc.parts.filter((p) => !ids.has(p.id))
  function make(points: Point[], closed: boolean) {
    const p = addPart(doc, {
      ...footprint(points, closed),
      ...groups,
      layer: base.layer,
      q: q.toArray(),
      finish: closed ? (flat[0]?.finish ?? finish) : base.finish,
    })
    place(p, position(p).applyQuaternion(q).add(origin))
    return p.id
  }
  const newIds = faces.map((f) => make(f, true))
  loose.forEach(({ a, b }) => make([a, b], false))
  return newIds
}

// Only automatically join touching geometry on the same layer. Skip other groups
// and linked geometry so a new line cannot silently change other instances.
export function autoFace(doc: Project, line: Part, finish: string) {
  if (line.kind !== 'line') return []
  const inverse = orient(line).invert(),
    origin = position(line)
  const candidates = doc.parts.filter(
    (p) =>
      p !== line &&
      p.layer === line.layer &&
      p.group === line.group &&
      !p.component &&
      !p.h &&
      ['box', 'circle', 'line', 'path'].includes(p.kind),
  )
  const bounds = (p: Part) => {
    const rot = orient(p),
      box = new T.Box2()
    for (const [x, z] of outline(p)) {
      const v = new T.Vector3(x * p.w, 0, z * p.d)
        .applyQuaternion(rot)
        .add(position(p))
        .sub(origin)
        .applyQuaternion(inverse)
      if (Math.abs(v.y) > 0.00002) return null
      box.expandByPoint(new T.Vector2(v.x, v.z))
    }
    return box.expandByScalar(eps)
  }
  const included = [line],
    boxes = [bounds(line)!]
  const pending = candidates.map((p) => ({ p, box: bounds(p) })).filter((item) => item.box)
  for (let i = 0; i < boxes.length && boxes.length < 128; i++) {
    for (let j = pending.length - 1; j >= 0; j--) {
      const { p, box } = pending[j]
      if (box?.intersectsBox(boxes[i]) && (p.kind === 'line' || i === 0)) {
        included.push(p)
        boxes.push(box)
        pending.splice(j, 1)
      }
    }
  }
  if (included.length > 128) return []
  if (included.filter((p) => p.kind !== 'line').length > 1) return []
  return stitch(doc, included, finish)
}

// Define a circular arc by the chord from the origin to (x,z) and the
// signed perpendicular distance of its midpoint from that chord.
export function arcPoints([x, z]: Point, bulge: number): Point[] {
  const chord = Math.hypot(x, z)
  if (chord < eps) throw Error('Pick two distinct endpoints')
  if (Math.abs(bulge) < eps)
    return [
      [0, 0],
      [x, z],
    ]
  const offset = bulge / 2 - chord ** 2 / (8 * bulge)
  const rx = -chord / 2,
    rz = -offset
  const sweep = -4 * Math.atan2(2 * bulge, chord)
  const count = Math.max(8, Math.ceil((64 * Math.abs(sweep)) / Math.PI / 4) * 2)
  return Array.from({ length: count + 1 }, (_, i) => {
    const angle = (sweep * i) / count
    const u = chord / 2 + rx * Math.cos(angle) - rz * Math.sin(angle)
    const v = offset + rx * Math.sin(angle) + rz * Math.cos(angle)
    return [(x * u - z * v) / chord, (z * u + x * v) / chord]
  })
}
export function polygonPoints(radius: number, angle: number, sides: number): Point[] {
  if (!Number.isInteger(sides) || sides < 3 || sides > 256) throw Error('Enter 3 to 256 sides')
  return Array.from({ length: sides }, (_, i) => {
    const t = angle + (i * 2 * Math.PI) / sides
    return [radius * Math.cos(t), radius * Math.sin(t)]
  })
}
