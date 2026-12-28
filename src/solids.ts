import init, { type Manifold } from 'manifold-3d'
import wasm from 'manifold-3d/manifold.wasm?url'
import { fromTriangles, worldGeometry } from './geometry'
import type { Part } from './model'

let kernel: ReturnType<typeof init> | undefined
export async function combine(parts: Part[], op: 'add' | 'subtract' | 'intersect' | 'shell') {
  if (parts.length < 2 || parts.some((p) => p.h === 0 || p.kind === 'line'))
    throw Error('Select two or more closed solids. Select the target first.')
  kernel ??= init({ locateFile: () => wasm }).then((m) => {
    m.setup()
    return m
  })
  const m = await kernel
  const owned: Manifold[] = []
  try {
    const solids = parts.map((p) => {
      const g = worldGeometry(p)
      const positions = g.getAttribute('position')
      const mesh = new m.Mesh({
        numProp: 3,
        vertProperties: new Float32Array(positions.array),
        triVerts: g.index
          ? new Uint32Array(g.index.array)
          : Uint32Array.from({ length: positions.count }, (_, i) => i),
      })
      g.dispose()
      const solid = new m.Manifold(mesh.merge())
      owned.push(solid)
      if (solid.status() !== 'NoError') throw Error('The input must be a closed solid without gaps')
      return solid
    })
    let result = solids.reduce((a, b) => {
      const next = a[op === 'shell' ? 'add' : op](b)
      owned.push(next)
      return next
    })
    if (op === 'shell') {
      const pieces = result.decompose()
      owned.push(...pieces)
      const outside = pieces.filter((piece) => piece.volume() > 0)
      if (!outside.length) throw Error('No closed exterior found')
      result = outside.reduce((a, b) => {
        const merged = a.add(b)
        owned.push(merged)
        return merged
      })
    }
    if (result.isEmpty()) throw Error('This operation leaves no volume')
    const mesh = result.getMesh()
    const data = new Float32Array(mesh.triVerts.length * 3)
    mesh.triVerts.forEach((index, i) => {
      for (let j = 0; j < 3; j++) data[i * 3 + j] = mesh.vertProperties[index * mesh.numProp + j]
    })
    return fromTriangles(data)
  } finally {
    owned.reverse().forEach((obj) => obj.delete())
  }
}

import { type Point } from './model'
import { orient, position } from './geometry'
import { Vector3 } from 'three'
export type ProfileOp = 'walls' | 'loft' | 'revolve'

function outline(p: Part): Point[] {
  if (p.kind === 'box')
    return [
      [-p.w / 2, -p.d / 2],
      [p.w / 2, -p.d / 2],
      [p.w / 2, p.d / 2],
      [-p.w / 2, p.d / 2],
    ]
  if (p.kind === 'circle')
    return Array.from({ length: 64 }, (_, i) => [
      (p.w / 2) * Math.cos((i * Math.PI) / 32),
      (p.d / 2) * Math.sin((i * Math.PI) / 32),
    ])
  if (p.kind === 'path') return p.points!.map(([x, z]) => [x * p.w, -z * p.d])
  throw Error('Start with a rectangle, circle or closed polygon')
}
export function contours(p: Part) {
  const loops = [
    outline(p),
    ...(p.holes ?? []).map((loop) => loop.map(([x, z]): Point => [x * p.w, -z * p.d])),
  ]
  loops.forEach((ring, i) => {
    if (signedArea(ring) < 0 === (i === 0)) ring.reverse()
  })
  return loops
}
// Map kernel Z-up coordinates into the profile's own drawing plane.
export async function sweep(p: Part, op: ProfileOp, a: number, b: number, c: number) {
  const points = contours(p)
  if (op === 'revolve')
    points.flat().forEach((pt) => {
      pt[0] += p.w / 2 + a
      pt[1] += p.d / 2
    })

  kernel ??= init({ locateFile: () => wasm }).then((m) => {
    m.setup()
    return m
  })
  const m = await kernel
  const profile = new m.CrossSection(points)
  const owned: { delete(): void }[] = [profile]
  try {
    let solid: Manifold
    if (op === 'walls') {
      const inset = profile.offset(-a, 'Miter', 5)
      owned.push(inset)
      if (inset.isEmpty()) throw Error('Reduce the wall thickness to leave an interior')
      const ring = profile.subtract(inset)
      owned.push(ring)
      solid = ring.extrude(b)
    } else if (op === 'loft') {
      solid = profile.extrude(a, Math.ceil(Math.abs(c) / 5), c, b)
    } else solid = profile.revolve(96, b)
    owned.push(solid)
    if (solid.isEmpty() || solid.status() !== 'NoError')
      throw Error('These settings do not produce a solid')
    const mesh = solid.getMesh()
    const data = new Float32Array(mesh.triVerts.length * 3)
    const q = orient(p),
      base = position(p),
      v = new Vector3()
    mesh.triVerts.forEach((index, i) => {
      const j = index * mesh.numProp
      const xyz = mesh.vertProperties
      v.set(xyz[j], xyz[j + 2], -xyz[j + 1])
        .applyQuaternion(q)
        .add(base)
        .toArray(data, i * 3)
    })
    return fromTriangles(data)
  } finally {
    owned.reverse().forEach((o) => o.delete())
  }
}

import { profileSpec, signedArea } from './topology'
export async function offsetProfile(p: Part, distance: number) {
  const points = contours(p)
  if (!distance) throw Error('Use a nonzero offset')

  kernel ??= init({ locateFile: () => wasm }).then((m) => {
    m.setup()
    return m
  })
  const m = await kernel
  const input = new m.CrossSection(points)
  try {
    const result = input.offset(distance, 'Miter', 5)
    try {
      const pieces = result.decompose()
      try {
        if (!pieces.length) throw Error('The offset erased the entire profile')
        return pieces.map((piece) => {
          const [outer, ...holes] = piece
            .toPolygons()
            .sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)))
            .map((ring) => ring.map(([x, z]): Point => [x, -z]))
          const profile = profileSpec({ outer, holes })
          const q = orient(p)
          const origin = new Vector3(profile.x, p.h, profile.z).applyQuaternion(q).add(position(p))
          return {
            ...profile,
            name: 'Offset',
            q: q.toArray(),
            x: origin.x,
            y: origin.y,
            z: origin.z,
          }
        })
      } finally {
        pieces.forEach((piece) => piece.delete())
      }
    } finally {
      result.delete()
    }
  } finally {
    input.delete()
  }
}
