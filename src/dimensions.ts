import { Vector2, Vector3, type Camera } from 'three'
import { orient, position } from './geometry'
import { type Part, type Anchor, type Dimension, type DimensionUnit, round } from './model'

export function anchor(point: Vector3, p?: Part): Anchor {
  if (!p) return { xyz: point.toArray() }
  const v = point.clone().sub(position(p)).applyQuaternion(orient(p).invert())
  const xyz: [number, number, number] = [
    p.w ? v.x / p.w : 0,
    p.h ? v.y / p.h : 0,
    p.d ? v.z / p.d : 0,
  ]
  return xyz.every((n) => Math.abs(n) <= 2) ? { part: p.id, xyz } : { xyz: point.toArray() }
}
export function resolveAnchor(a: Anchor, parts: Map<number, Part>) {
  const v = new Vector3(...a.xyz)
  if (a.part === undefined) return v
  const p = parts.get(a.part)
  if (p)
    return v
      .multiply(new Vector3(p.w, p.h, p.d))
      .applyQuaternion(orient(p))
      .add(position(p))
}
export function formatDistance(m: number, unit: DimensionUnit) {
  if (unit === 'ft-in') {
    const ticks = Math.round((m * 16) / 0.0254)
    let n = ticks % 16,
      d = 16
    while (n && n % 2 === 0) {
      n /= 2
      d /= 2
    }
    return `${Math.floor(ticks / 192)}′ ${Math.floor(ticks / 16) % 12}${n ? ' ' + n + '/' + d : ''}″`
  }
  const k = { m: 1, cm: 100, mm: 1000, in: 1 / 0.0254 }[unit]
  return round(m * k) + ' ' + unit
}
export function perpendicular(a: Vector2, b: Vector2) {
  return new Vector2(a.y - b.y, b.x - a.x).normalize()
}
// Keep leaders and text at a readable size in both camera projections.
export function dimensionSvg(
  mark: Dimension,
  i: number,
  parts: Map<number, Part>,
  camera: Camera,
  screen: (v: Vector3) => Vector2,
) {
  const start = resolveAnchor(mark.start, parts),
    end = resolveAnchor(mark.end, parts)
  if (!start || !end || [start, end].some((p) => Math.abs(p.clone().project(camera).z) > 1))
    return ''
  const a = screen(start),
    b = screen(end)
  if (mark.caption) {
    const label = mark.caption
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
    const dx = mark.dx!,
      dy = mark.offset,
      w = mark.caption.length * 7.8 + 20,
      left = dx < 0 ? dx - w : dx
    return `<g transform="translate(${a.x} ${a.y})"><path stroke="#483727" stroke-width="1.4" fill="none" d="M0 0L${dx} ${dy}"/><circle r="3" fill="#483727"/><g data-action="dimension:${i}" role="button" aria-label="Edit label"><rect x="${left}" y="${dy - 13}" width="${w}" height="26" rx="5" fill="#363631"/><text fill="white" x="${left + 10}" y="${dy + 4}" font-size="13" font-family="Arial,sans-serif">${label}</text></g></g>`
  }
  if (a.distanceTo(b) < 2) return ''
  const n = perpendicular(a, b),
    t = b.clone().sub(a).normalize()
  const x = a.clone().addScaledVector(n, mark.offset),
    y = b.clone().addScaledVector(n, mark.offset)
  const mid = x.clone().lerp(y, 0.5)
  const text = formatDistance(start.distanceTo(end), mark.unit)
  const width = text.length * 7.6 + 16
  const point = (p: Vector2) => p.x + ' ' + p.y
  const tick = t.add(n).setLength(5)
  const ends = [x, y]
    .map((p) => 'M' + point(p.clone().sub(tick)) + 'l' + point(tick.clone().multiplyScalar(2)))
    .join('')
  const stroke = i < 0 ? '#ba5e0e' : '#433c30'
  return `<path stroke="#fffdf6" stroke-width="3" fill="none" d="M${point(a)}L${point(x)}L${point(y)}L${point(b)}${ends}"/><path stroke="${stroke}" stroke-width="1.2" fill="none" d="M${point(a)}L${point(x)}L${point(y)}L${point(b)}${ends}"/>
    <g ${i < 0 ? '' : `data-action="dimension:${i}" role="button" aria-label="Edit dimension ${text}"`} transform="translate(${point(mid)})"><rect x="${-width / 2}" y="-11" width="${width}" height="22" fill="${stroke}" rx="4"/><text fill="#fffdf6" font-family="Arial,sans-serif" font-size="12" text-anchor="middle" y="4">${text}</text></g>`
}
