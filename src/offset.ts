import { Plane, Vector3 } from 'three'
import { type Editor, notice } from './editor'
import { position, orient, up } from './geometry'
import { membership, pathOf } from './groups'
import { addPart, type Part } from './model'
import { contours, offsetProfile } from './solids'
import { autoFace } from './topology'

// The kernel uses positive winding for shells and negative for holes. Its
// right-hand normal always points toward empty space, even on an inner edge.
export function offsetHandle(p: Part, hit: Vector3) {
  const q = orient(p)
  const center = position(p).addScaledVector(up.clone().applyQuaternion(q), p.h)
  const local = hit.clone().sub(center).applyQuaternion(q.clone().invert())
  const direction = new Vector3(),
    base = new Vector3()
  let nearest = Infinity
  for (const loop of contours(p))
    loop.forEach(([x, z], i) => {
      const [u, v] = loop[(i + 1) % loop.length]
      const dx = u - x,
        dz = z - v,
        len = Math.hypot(dx, dz)
      if (!len) return
      const f = Math.min(1, Math.max(0, ((local.x - x) * dx + (local.z + z) * dz) / (len * len)))
      const point = new Vector3(x + dx * f, 0, -z + dz * f)
      const distance = point.distanceToSquared(local)
      if (distance >= nearest) return
      nearest = distance
      base.copy(point).applyQuaternion(q).add(center)
      direction.set(-dz / len, 0, dx / len).applyQuaternion(q)
    })
  if (!Number.isFinite(nearest)) throw Error('Choose an edge of a closed profile')
  return {
    plane: new Plane().setFromNormalAndCoplanarPoint(up.clone().applyQuaternion(q), center),
    direction,
    base,
  }
}
export async function applyOffset(ed: Editor, base: Part, value: number) {
  const snap = ed.snapshot()
  try {
    const specs = await offsetProfile(base, value)
    if (ed.snapshot() !== snap || !ed.doc.parts.includes(base))
      throw Error('Model changed during offset')
    ed.edit(() => {
      ed.ids = specs.flatMap((s) => {
        const created = addPart(ed.doc, {
          ...s,
          ...membership(pathOf(base)),
          layer: base.layer,
          finish: ed.finish,
        })
        const ids = base.h || specs.length !== 1 ? [] : autoFace(ed.doc, created, ed.finish)
        return ids.length ? ids : [created.id]
      })
    })
  } catch (error) {
    notice(error)
  }
}
