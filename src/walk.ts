import { Box3, Mesh, Ray, Triangle, Vector3, type Object3D } from 'three'

// In metres. The clearance under the torso lets a stair nosing approach
// the body before the eye crosses the riser and settles on the next tread.
const halfWidth = 0.14,
  step = 0.24,
  headroom = 0.09
type Chunk = { box: Box3; data: Float64Array }
const batchSize = 96

/** World-space triangles from visible model meshes only. Cache groups of
 * consecutive triangles so nearby queries skip remote parts and terrain. */
export class WalkSpace {
  private chunks: Chunk[] = []
  constructor(objects: Iterable<Object3D>) {
    const vertex = new Vector3()
    for (const obj of objects) {
      if (!(obj instanceof Mesh) || !obj.visible) continue
      obj.updateWorldMatrix(true, false)
      const g = obj.geometry,
        attr = g.getAttribute('position'),
        index = g.index
      const count = index?.count ?? attr.count
      for (let start = 0; start < count; start += 3 * batchSize) {
        const n = Math.min(3 * batchSize, count - start)
        const data = new Float64Array(3 * n),
          box = new Box3()
        for (let j = 0; j < n; j++) {
          const k = start + j
          vertex.fromBufferAttribute(attr, index ? index.getX(k) : k).applyMatrix4(obj.matrixWorld)
          vertex.toArray(data, 3 * j)
          box.expandByPoint(vertex)
        }
        this.chunks.push({ box, data })
      }
    }
  }
  private tri = new Triangle()
  private near(box: Box3, visit: (t: Triangle) => boolean) {
    const t = this.tri
    for (const chunk of this.chunks) {
      if (!chunk.box.intersectsBox(box)) continue
      const data = chunk.data
      for (let i = 0; i < data.length; i += 9) {
        t.a.fromArray(data, i)
        t.b.fromArray(data, i + 3)
        t.c.fromArray(data, i + 6)
        if (visit(t)) return true
      }
    }
    return false
  }
  private floor(eye: Vector3, height: number) {
    const feet = eye.y - height
    const ray = new Ray(new Vector3(eye.x, feet + step + 1e-6, eye.z), new Vector3(0, -1, 0))
    const box = new Box3(new Vector3(eye.x, feet - step, eye.z), ray.origin)
    let level = -Infinity
    const hit = new Vector3(),
      normal = new Vector3()
    this.near(box, (t) => {
      if (
        Math.abs(t.getNormal(normal).y) >= 0.65 &&
        ray.intersectTriangle(t.a, t.b, t.c, false, hit)
      )
        level = Math.max(level, hit.y)
      return false
    })
    return level >= feet - step - 1e-6 ? level : undefined
  }
  private allowed(p: Vector3, height: number) {
    const box = new Box3(
      new Vector3(p.x - halfWidth, p.y - Math.max(0, height - step - 0.001), p.z - halfWidth),
      new Vector3(p.x + halfWidth, p.y + headroom, p.z + halfWidth),
    )
    return !this.near(box, (t) => box.intersectsTriangle(t))
  }
  move(eye: Vector3, delta: Vector3, height: number) {
    const p = eye.clone()
    // Bound each motion to less than the body radius to catch even a single
    // zero-thickness face. On an oblique hit try sliding along each axis.
    const n = Math.max(1, Math.ceil(delta.length() / 0.065))
    const { x, y, z } = delta.clone().divideScalar(n)
    const candidate = new Vector3()
    const attempt = (dx: number, dz: number) => {
      candidate.copy(p)
      candidate.x += dx
      candidate.z += dz
      const floor = this.floor(candidate, height)
      if (floor !== undefined) candidate.y = floor + height
      if (!this.allowed(candidate, height)) return false
      p.copy(candidate)
      return true
    }
    for (let i = 0; i < n; i++) {
      if ((x || z) && !attempt(x, z) && x && z) {
        attempt(x, 0)
        attempt(0, z)
      }
      if (y) {
        candidate.copy(p).y += y
        if (this.allowed(candidate, height)) p.copy(candidate)
      }
    }
    return p.sub(eye)
  }
}
