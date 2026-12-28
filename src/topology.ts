import { membership, commonScope } from './groups'
import * as T from 'three'
import { contains } from './sketch'
import { anchor, resolveAnchor } from './dimensions'
import { orient, position } from './geometry'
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
function subdivide(segments: Edge[]) {
  const spans = new Map<string, { a: Point; b: Point; count: number }>()
  if (segments.length > 2500) throw Error('Select a smaller set of edges for face creation')
  const lines = segments
    .filter(({ a, b }) => pointKey(a) !== pointKey(b))
    .map(({ a, b }) => ({ a, b, r: sub(b, a), cuts: [0, 1] }))
  let cuts = 0
  function mark(line: (typeof lines)[number], t: number) {
    if (t > 0 && t < 1) {
      if (++cuts > 100000) throw Error('Too many intersections in sketch')
      line.cuts.push(t)
    }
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
        const key = start < end ? start + ':' + end : end + ':' + start
        const prev = spans.get(key)
        if (prev) prev.count++
        else spans.set(key, { a: points[start], b: points[end], count: 1 })
        adj[start].add(end)
        adj[end].add(start)
      }
      start = end
    }
  }
  return { spans, points, adj }
}
export function regions(segments: Edge[]) {
  const { points, adj } = subdivide(segments)
  const exteriors: Point[][] = []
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
      // Each walk may revisit a vertex via a bridge, e.g. from an outer
      // perimeter into a nested loop. Emit its simple cycles separately.
      const path = [i],
        index = new Map([[i, 0]])
      do {
        visited.add(u + ':' + v)
        const at = index.get(v)
        if (at !== undefined) {
          const cycle = path.slice(at)
          while (path.length > at + 1) index.delete(path.pop()!)
          if (cycle.length >= 3) {
            const poly = cycle.map((k) => points[k])
            const area = signedArea(poly)
            if (area < -eps * eps) exteriors.push(poly)
            if (area > eps * eps) {
              faces.push(poly)
              for (let k = 0; k < cycle.length; k++) {
                const a = cycle[k],
                  b = cycle[(k + 1) % cycle.length]
                interior.add(a + ':' + b)
                interior.add(b + ':' + a)
              }
            }
          }
        } else {
          index.set(v, path.length)
          path.push(v)
        }
        const row = ordered[v]
        const next = row[(row.indexOf(u) + row.length - 1) % row.length]
        u = v
        v = next
      } while (u !== i || v !== j)
    }
  const loose: Edge[] = []
  for (let i = 0; i < ordered.length; i++)
    for (const j of ordered[i]) {
      if (i < j && !interior.has(i + ':' + j)) loose.push({ a: points[i], b: points[j] })
    }
  // Negative boundary walks describe the outside of a connected island.
  // Only the smallest enclosing positive region should see it as a void.
  const holes: Point[][][] = faces.map(() => [])
  const areas = faces.map(signedArea)
  for (const loop of exteriors) {
    const area = -signedArea(loop)
    let parent = -1
    for (let i = 0; i < faces.length; i++) {
      if (areas[i] <= area + eps * eps || (parent !== -1 && areas[i] >= areas[parent])) continue
      if (faces[i].includes(loop[0]) || !contains(faces[i], ...loop[0])) continue
      parent = i
    }
    if (parent !== -1) holes[parent].push(loop)
  }
  return { faces, holes, loose }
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
type Boundary = { outer: Point[]; holes: Point[][] }
function rings(b: Boundary) {
  return [b.outer, ...b.holes]
}
function covers(b: Boundary, p: Point) {
  return contains(b.outer, ...p) && !b.holes.some((h) => contains(h, ...p))
}
function area(b: Boundary) {
  return Math.abs(signedArea(b.outer)) - b.holes.reduce((n, h) => n + Math.abs(signedArea(h)), 0)
}
// A centroid can fall in the void of an annulus or outside an L-shaped face.
// Use an interior triangle, far enough from a boundary to classify finishes.
function sample(b: Boundary): Point {
  const loop = (ring: Point[]) => ring.map(([x, y]) => new T.Vector2(x, y))
  const t = T.ShapeUtils.triangulateShape(loop(b.outer), b.holes.map(loop))
  const pts = rings(b).flat()
  let largest = 0,
    p: Point | undefined
  for (const [i, j, k] of t) {
    const a = pts[i],
      u = pts[j],
      v = pts[k]
    const size = Math.abs(cross(sub(u, a), sub(v, a)))
    if (size <= largest) continue
    largest = size
    p = [(a[0] + u[0] + v[0]) / 3, (a[1] + u[1] + v[1]) / 3]
  }
  if (!p) throw Error('Cannot triangulate the sketch. Check the boundary.')
  return p
}
function planeFor(base: Part) {
  const q = orient(base),
    inv = q.clone().invert(),
    origin = position(base)
  function project(p: Part): Boundary {
    const rot = orient(p)
    const loop = (ring: Point[]) =>
      ring.map(([x, z]): Point => {
        const v = new T.Vector3(x * p.w, 0, z * p.d)
          .applyQuaternion(rot)
          .add(position(p))
          .sub(origin)
          .applyQuaternion(inv)
        if (Math.abs(v.y) > 0.00002) throw Error('The selected parts are on different planes')
        return [Math.round(v.x / eps) * eps, Math.round(v.z / eps) * eps]
      })
    return { outer: loop(outline(p)), holes: (p.holes ?? []).map(loop) }
  }
  function world([x, z]: Point) {
    return new T.Vector3(x, 0, z).applyQuaternion(q).add(origin)
  }
  function local(v: T.Vector3): Point {
    const p = v.clone().sub(origin).applyQuaternion(inv)
    return [p.x, p.z]
  }
  return { project, world, local, q }
}
export function profileSpec(b: Boundary): Partial<Part> {
  const spec = footprint(b.outer, true)
  // Normalized points and their extent must use the same precision across edits.
  const xs = b.outer.map((p) => p[0]),
    zs = b.outer.map((p) => p[1])
  spec.w = Math.max(...xs) - Math.min(...xs)
  spec.d = Math.max(...zs) - Math.min(...zs)
  if (!spec.w || !spec.d) throw Error('Sketch boundary is too small')
  if (b.holes.length)
    spec.holes = b.holes.map((loop) =>
      loop.map(([x, z]) => [(x - spec.x!) / spec.w!, (z - spec.z!) / spec.d!]),
    )
  return spec
}
function onBoundary(b: Boundary, p: Point) {
  return rings(b).some((loop) =>
    edges(loop, true).some(({ a, b }) => {
      const r = sub(b, a),
        d = sub(p, a)
      return Math.abs(cross(r, d)) <= eps * Math.hypot(...r) && dot(d, sub(p, b)) <= eps * eps
    }),
  )
}
function rebuild(
  doc: Project,
  parts: Part[],
  plane: ReturnType<typeof planeFor>,
  cells: { boundary: Boundary; finish: string; selected: boolean }[],
  loose: Edge[],
) {
  const originals = new Map(parts.map((p) => [p.id, p]))
  const groups = membership(commonScope(parts))
  const base = parts[0]
  // Allocate while the previous IDs are still present. History and annotation
  // references must never mistake a replacement region for an unrelated part.
  function make(spec: Partial<Part>, finish: string) {
    const pos = plane.world([spec.x!, spec.z!])
    // Quaternion rotations can introduce tiny shifts along a locked axis.
    for (const axis of ['x', 'y', 'z'] as const)
      if (Math.abs(pos[axis] - base[axis]) < 1e-12) pos[axis] = base[axis]
    return addPart(doc, {
      ...spec,
      ...groups,
      layer: base.layer,
      q: plane.q.toArray(),
      x: pos.x,
      y: pos.y,
      z: pos.z,
      finish,
    })
  }
  const created = cells.map((c) => make(profileSpec(c.boundary), c.finish))
  for (const { a, b } of loose) make(footprint([a, b], false), base.finish)
  for (const mark of doc.dimensions ?? [])
    for (const ref of [mark.start, mark.end]) {
      if (!ref.part || !originals.has(ref.part)) continue
      const v = resolveAnchor(ref, originals)!
      const local = plane.local(v)
      const i = cells.findIndex((c) => covers(c.boundary, local) || onBoundary(c.boundary, local))
      delete ref.part
      Object.assign(ref, anchor(v, created[i]))
    }
  doc.parts = doc.parts.filter((p) => !originals.has(p.id))
  return created.filter((_, i) => cells[i].selected).map((p) => p.id)
}
export function stitch(
  doc: Project,
  parts: Part[],
  finish: string,
  explicit = false,
  drawn?: Part,
) {
  if (
    !parts.length ||
    parts.some((p) => p.h || !['line', 'path', 'box', 'circle'].includes(p.kind))
  )
    throw Error('Select flat faces and open lines in a common plane')
  if (parts.some((p) => p.group !== parts[0].group || p.component || p.layer !== parts[0].layer))
    throw Error('Use unlinked geometry on one layer in the same group')
  const plane = planeFor(parts[0])
  const contours = parts.map(plane.project)
  const segments = parts.flatMap((p, i) =>
    rings(contours[i]).flatMap((r) => edges(r, p.kind !== 'line')),
  )
  const { faces, holes, loose } = regions(segments)
  const flat = parts.map((p, i) => ({ p, shape: contours[i] })).filter(({ p }) => p.kind !== 'line')
  if (faces.length > 10000) throw Error('Too many faces in sketch')
  let overlap = false
  const cells = faces.flatMap((outer, i) => {
    const boundary = { outer, holes: holes[i] }
    const pt = sample(boundary)
    const owners = flat.filter((f) => covers(f.shape, pt))
    if (owners.length > 1) overlap = true
    if (!owners.length && flat.some((f) => f.shape.holes.some((h) => contains(h, ...pt)))) return []
    const selected = !drawn || drawn.kind === 'line' || owners.some((f) => f.p === drawn)
    if (drawn && drawn.kind !== 'line' && !owners.length) return []
    return [
      {
        boundary,
        selected,
        finish: owners.find((f) => f.p === drawn)?.p.finish ?? owners[0]?.p.finish ?? finish,
      },
    ]
  })
  if (
    !cells.length ||
    (!overlap && cells.length <= flat.length) ||
    (drawn && drawn.kind !== 'line' && !overlap)
  ) {
    if (explicit) throw Error('Connect the ends or draw across a face to form a new region')
    return []
  }
  return rebuild(doc, parts, plane, cells, loose)
}
export type Seam = { a: T.Vector3; b: T.Vector3; first: Part; second: Part }
function candidates(parts: Part[], first: Part) {
  return parts.filter(
    (p) =>
      p !== first &&
      !p.h &&
      !p.component &&
      p.layer === first.layer &&
      p.group === first.group &&
      ['path', 'box', 'circle'].includes(p.kind),
  )
}
export function sharedEdges(parts: Part[], first: Part): Seam[] {
  if (first.h || first.component || !['box', 'path', 'circle'].includes(first.kind)) return []
  const plane = planeFor(first)
  const own = rings(plane.project(first)).flatMap((r) => edges(r, true))
  const seams: Seam[] = []
  for (const second of candidates(parts, first)) {
    const radius = (Math.hypot(first.w, first.d) + Math.hypot(second.w, second.d)) / 2
    if (position(first).distanceTo(position(second)) > radius + eps) continue
    let other: Boundary
    try {
      other = plane.project(second)
    } catch {
      continue
    }
    for (const loop of rings(other))
      for (const { a: c, b: d } of edges(loop, true)) {
        for (const { a, b } of own) {
          const dir = sub(b, a),
            len = Math.hypot(...dir)
          if (
            len < eps ||
            Math.abs(cross(dir, sub(c, a))) > eps * len ||
            Math.abs(cross(dir, sub(d, a))) > eps * len
          )
            continue
          const t = dot(sub(c, a), dir) / (len * len),
            u = dot(sub(d, a), dir) / (len * len)
          const lo = Math.max(0, Math.min(t, u)),
            hi = Math.min(1, Math.max(t, u))
          if ((hi - lo) * len <= eps) continue
          const at = (k: number) => plane.world([a[0] + k * dir[0], a[1] + k * dir[1]])
          seams.push({ a: at(lo), b: at(hi), first, second })
        }
      }
  }
  return seams
}
// Split T-junctions before cancelling shared boundary spans. This also
// handles the full perimeter shared by a ring and its inset.
export function dissolve(doc: Project, parts: Part[]) {
  const base = parts[0]
  if (
    parts.length < 2 ||
    parts.some(
      (p) =>
        p.h ||
        p.component ||
        p.group !== base.group ||
        p.layer !== base.layer ||
        !['box', 'path', 'circle'].includes(p.kind),
    )
  )
    throw Error('Choose adjacent unlinked flat faces in the same group and layer')
  const plane = planeFor(base)
  const inputs = parts.map(plane.project)
  const segments = inputs.flatMap((b) => rings(b).flatMap((r) => edges(r, true)))
  const { spans } = subdivide(segments)
  const perimeter = Array.from(spans.values()).filter((e) => e.count === 1)
  if (spans.size === perimeter.length) throw Error('Select faces that share an edge')
  const { faces, holes } = regions(perimeter)
  const cells = faces.flatMap((outer, i) => {
    const boundary = { outer, holes: holes[i] }
    const pt = sample(boundary)
    return inputs.some((input) => covers(input, pt))
      ? [{ boundary, finish: base.finish, selected: true }]
      : []
  })
  const total = inputs.reduce((sum, b) => sum + area(b), 0)
  if (
    cells.length !== 1 ||
    Math.abs(area(cells[0].boundary) - total) > Math.max(1e-9, total * 1e-6)
  )
    throw Error('The selection must form one continuous face without overlaps')
  return rebuild(doc, parts, plane, cells, [])
}
// Only automatically join touching geometry on the same layer. Skip other groups
// and linked geometry so a new line cannot silently change other instances.
export function autoFace(doc: Project, line: Part, finish: string) {
  if (line.h || line.component || !['box', 'path', 'circle', 'line'].includes(line.kind)) return []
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
  if (
    included.length === 1 ||
    (line.kind !== 'line' && included.every((p) => p === line || p.kind === 'line'))
  )
    return []
  if (line.kind !== 'line') included.reverse()
  return stitch(doc, included, finish, false, line)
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
