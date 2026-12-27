import * as T from 'three'
import { type Part, type Point } from './model'
import { up, orient, position, fromTriangles } from './geometry'
import { signedArea, polygonPoints } from './topology'

function section(p: Part): Point[] {
  if (p.kind === 'circle') return polygonPoints(0.5, 0, 64).map(([x, y]) => [x * p.w, y * p.d])
  if (p.kind === 'box')
    return [
      [-p.w / 2, -p.d / 2],
      [p.w / 2, -p.d / 2],
      [p.w / 2, p.d / 2],
      [-p.w / 2, p.d / 2],
    ]
  if (p.kind === 'path') return p.points!.map(([x, y]) => [x * p.w, y * p.d])
  throw Error('Choose a rectangular, round or polygonal section')
}

// The path's plane normal anchors the up direction. Bisect adjacent segment
// tangents so both incident prisms use the same miter at each corner.
export function alongPath(profile: Part, path: Part): Partial<Part> {
  if (path.kind !== 'line' || !path.points || path.points.length < 2)
    throw Error('Select a profile and an open path')
  const points = section(profile)
  if (signedArea(points) < 0) points.reverse()
  if (points.length * path.points.length > 145000)
    throw Error('Use a shorter path or a simpler section')
  const q = orient(path),
    origin = position(path),
    axis = up.clone().applyQuaternion(q)
  const stations = path.points.map(([x, z]) =>
    new T.Vector3(x * path.w, 0, z * path.d).applyQuaternion(q).add(origin),
  )
  const directions = stations.slice(1).map((s, i) => {
    const dir = s.clone().sub(stations[i])
    if (dir.length() < 1e-6) throw Error('Remove zero-length path segments')
    return dir.normalize()
  })
  const crossSections = stations.map((s, i) => {
    const incoming = directions[i - 1] ?? directions[0]
    const outgoing = directions[i] ?? directions.at(-1)!
    const tangent = incoming.clone().add(outgoing).normalize()
    const factor = tangent.dot(incoming)
    if (factor < 0.05) throw Error('Soften the sharp turn or split the path')
    const side = axis.clone().cross(tangent).divideScalar(factor)
    const angle = (profile.angle * Math.PI) / 180
    return points.map(([x, y]) =>
      s
        .clone()
        .addScaledVector(side, x * Math.cos(angle) - y * Math.sin(angle))
        .addScaledVector(axis, x * Math.sin(angle) + y * Math.cos(angle)),
    )
  })
  const triangles: number[] = []
  const tri = (a: T.Vector3, b: T.Vector3, c: T.Vector3) =>
    triangles.push(...a.toArray(), ...b.toArray(), ...c.toArray())
  for (let k = 1; k < crossSections.length; k++) {
    const a = crossSections[k - 1],
      b = crossSections[k]
    for (let i = 0; i < points.length; i++) {
      if (
        b[i]
          .clone()
          .sub(a[i])
          .dot(directions[k - 1]) <= 0
      )
        throw Error('Profile is too wide for the path bend')
      const j = (i + 1) % points.length
      tri(a[i], a[j], b[j])
      tri(a[i], b[j], b[i])
    }
  }
  const first = crossSections[0],
    last = crossSections.at(-1)!
  const caps = T.ShapeUtils.triangulateShape(
    points.map(([x, y]) => new T.Vector2(x, y)),
    [],
  )
  if (caps.length !== points.length - 2) throw Error('The section must be a simple closed polygon')
  for (const [i, j, k] of caps) {
    tri(first[k], first[j], first[i])
    tri(last[i], last[j], last[k])
  }
  return {
    ...fromTriangles(triangles),
    name: 'Path sweep',
    finish: profile.finish,
    layer: path.layer,
  }
}
