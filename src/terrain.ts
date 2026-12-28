import { Vector3 } from 'three'
import { fromTriangles, worldGeometry } from './geometry'
import type { Part } from './model'

export function terrain(width: number, depth: number, step: number) {
  if (!(width > 0 && depth > 0 && step > 0)) throw Error('Use positive width, depth and spacing')
  const nx = Math.ceil(width / step),
    nz = Math.ceil(depth / step)
  if (nx * nz > 40000) throw Error('Increase spacing to stay within 40,000 terrain cells')
  const data: number[] = []
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x0 = (i * width) / nx - width / 2,
        x1 = ((i + 1) * width) / nx - width / 2
      const z0 = (j * depth) / nz - depth / 2,
        z1 = ((j + 1) * depth) / nz - depth / 2
      data.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0)
    }
  return { ...fromTriangles(data), name: 'Terrain', terrain: true }
}

export function sculpt(p: Part, center: Vector3, radius: number, rise: number, stamp = false) {
  if (!p.terrain) throw Error('Click a terrain mesh')
  if (radius <= 0) throw Error('Enter a positive radius')
  const geometry = worldGeometry(p)
  const coords = geometry.getAttribute('position').array.slice()
  geometry.dispose()
  let count = 0
  for (let i = 0; i < coords.length; i += 3) {
    const d = Math.hypot(coords[i] - center.x, coords[i + 2] - center.z) / radius
    if (d >= 1) continue
    const t = stamp ? Math.max(0, (d - 0.75) * 4) : d
    const falloff = (1 - t) * (1 - t) * (1 + 2 * t)
    coords[i + 1] += falloff * (stamp ? rise - coords[i + 1] : rise)
    count++
  }
  if (!count) throw Error('Increase the radius to reach a terrain vertex')
  Object.assign(p, fromTriangles(coords), {
    name: p.name,
    q: undefined,
    angle: 0,
    component: undefined,
  })
}
