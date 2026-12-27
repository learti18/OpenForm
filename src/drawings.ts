import * as T from 'three'
import { round, palette, type Part } from './model'
import { worldGeometry } from './geometry'

function csv(value: string | number) {
  const raw = String(value)
  // Spreadsheet programs may interpret even quoted labels as formulas.
  const safe = typeof value === 'string' && /^[\s]*[+=@-]/.test(raw) ? "'" + raw : raw
  return '"' + safe.replaceAll('"', '""') + '"'
}
export function partsList(parts: Part[]) {
  const rows = new Map<string, number>()
  for (const part of parts) {
    const finish = palette.find((m) => m[1] === part.finish)?.[0] ?? part.finish
    const row = [
      part.layer,
      part.name,
      part.kind,
      finish,
      ...[part.w, part.d, part.h].map((n) => round(n * 1000)),
    ]
      .map(csv)
      .join(',')
    rows.set(row, (rows.get(row) ?? 0) + 1)
  }
  return [
    'Layer,Part,Type,Material,Width (mm),Depth (mm),Height (mm),Quantity',
    ...Array.from(rows, ([row, n]) => row + ',' + n),
  ].join('\r\n')
}

type Segment = [number, number, number, number]
export function sectionLines(parts: Part[], plane: T.Plane) {
  const lines: Segment[] = []
  const cut = new T.Vector3(),
    edge = new T.Line3()
  const project = (v: T.Vector3) => [
    round(plane.normal.x ? v.z : v.x),
    round(plane.normal.y ? v.z : -v.y),
  ]
  for (const part of parts) {
    if (part.kind === 'line') continue
    const geometry = worldGeometry(part)
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    const pos = g.getAttribute('position')
    const v = (i: number) => new T.Vector3().fromBufferAttribute(pos, i)
    for (let i = 0; i < pos.count; i += 3) {
      const tri = [v(i), v(i + 1), v(i + 2)]
      const points = new Map<string, number[]>()
      tri.forEach((a, j) => {
        const b = tri[(j + 1) % 3]
        if (plane.distanceToPoint(a) === 0 && plane.distanceToPoint(b) === 0) return
        if (plane.intersectLine(edge.set(a, b), cut)) {
          const p = project(cut)
          points.set(p.join(','), p)
        }
      })
      if (points.size === 2) lines.push([...points.values()].flat() as Segment)
    }
    g.dispose()
    if (geometry !== g) geometry.dispose()
  }
  return lines
}
export function sectionSvg(lines: Segment[], title: string) {
  if (!lines.length) throw Error('No geometry crosses the plane. Change the cut height.')
  const bounds = new T.Box2()
  for (const [x, y, a, b] of lines) {
    bounds.expandByPoint(new T.Vector2(x, y))
    bounds.expandByPoint(new T.Vector2(a, b))
  }
  const { x: w, y: h } = bounds.getSize(new T.Vector2())
  const { x, y } = bounds.min
  const k = Math.max(w, h) / 1000
  const path = lines.map(([ax, ay, bx, by]) => `M${ax} ${ay}L${bx} ${by}`).join('')
  const label = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  // Physical dimensions in millimeters at 1:100. The viewBox is in meters.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${(w + 180 * k) * 10}mm" height="${(h + 180 * k) * 10}mm" viewBox="${x - 90 * k} ${y - 90 * k} ${w + 180 * k} ${h + 180 * k}">
 <title>${label}</title>
 <path d="${path}" stroke="#152334" stroke-width="${2 * k}" fill="none" stroke-linecap="round"/>
 <g transform="translate(${x},${y}) scale(${k})" font-family="sans-serif" font-size="16" fill="#193652">
 <text y="-48">${label} · 1:100</text>
 <path fill="none" stroke="#67809a" d="M0 ${h / k + 15}v28 m0 -12h${w / k}m0 -16v28 M-15 0h-28m12 0v${h / k}m16 0h-28"/>
 <text text-anchor="middle" x="${w / k / 2}" y="${h / k + 58}">${round(w)} m</text>
 <text text-anchor="middle" transform="translate(-47 ${h / k / 2}) rotate(-90)">${round(h)} m</text>
 </g></svg>`
}
