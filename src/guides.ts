import { Matrix4, Vector3, Vector4, type Camera } from 'three'
import type { Guide } from './model'
import type { Segment } from './inference'

export function offsetDirection(edge: Segment, normal: Vector3) {
  const dir = edge.b.clone().sub(edge.a).normalize()
  if (Math.abs(dir.dot(normal)) > 1e-5) return
  return dir.cross(normal).normalize()
}
export function guideAt(point: Vector3, direction?: Vector3): Guide {
  return { point: point.toArray(), direction: direction?.clone().normalize().toArray() }
}
// Clip the unbounded construction line in homogeneous coordinates. Projecting
// very large finite endpoints can reverse a ray behind a perspective camera.
export function guideSvg(
  guides: Guide[],
  pending: Guide | undefined,
  camera: Camera,
  w: number,
  h: number,
) {
  if (!guides.length && !pending) return ''
  const matrix = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const xy = (p: Vector4) => [(w / 2) * (1 + p.x / p.w), (h / 2) * (1 - p.y / p.w)]
  function render(g: Guide) {
    const p = new Vector4(...g.point, 1).applyMatrix4(matrix)
    if (!g.direction) {
      if (p.w <= 0 || Math.abs(p.z) > p.w) return ''
      const [x, y] = xy(p)
      return `<path d="M${x - 5} ${y - 5}l10 10m-10 0l10 -10"/>`
    }
    const d = new Vector4(...g.direction, 0).applyMatrix4(matrix)
    let lo = -Infinity,
      hi = Infinity
    for (const k of ['x', 'y', 'z'] as const)
      for (const sign of [-1, 1]) {
        const a = p.w + sign * p[k],
          b = d.w + sign * d[k]
        if (Math.abs(b) < 1e-13) {
          if (a < 0) return ''
          continue
        }
        if (b > 0) lo = Math.max(lo, -a / b)
        else hi = Math.min(hi, -a / b)
      }
    if (hi <= lo || !Number.isFinite(hi - lo)) return ''
    const [x, y] = xy(p.clone().addScaledVector(d, lo))
    const [u, v] = xy(p.clone().addScaledVector(d, hi))
    return `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}"/>`
  }
  return guides.map(render).join('') + (pending ? `<g stroke="#d66809">${render(pending)}</g>` : '')
}
