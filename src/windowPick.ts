import { Box2, Box3, Camera, Line, Matrix4, Mesh, Triangle, Vector3, Vector4 } from 'three'

// Dragging to the right encloses objects. Dragging to the left also
// includes faces and segments that cross the rectangle between vertices.
export function windowPick(
  o: Mesh | Line,
  camera: Camera,
  width: number,
  height: number,
  window: Box2,
  crossing: boolean,
) {
  const { min, max } = window
  const box = new Box3(
    new Vector3((2 * min.x) / width - 1, 1 - (2 * max.y) / height, -1),
    new Vector3((2 * max.x) / width - 1, 1 - (2 * min.y) / height, 1),
  )
  const transform = new Matrix4()
    .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    .multiply(o.matrixWorld)
  const pos = o.geometry.getAttribute('position'),
    idx = o.geometry.index
  const count = idx?.count ?? pos.count
  const read = (i: number, v: Vector4) => {
    const j = idx ? idx.getX(i) : i
    return v.set(pos.getX(j), pos.getY(j), pos.getZ(j), 1).applyMatrix4(transform)
  }
  const project = (p: Vector4, v: Vector3) => v.set(p.x, p.y, p.z).divideScalar(p.w)
  const a = new Vector4(),
    b = new Vector4(),
    c = new Vector4(),
    tri = new Triangle()
  if (!crossing) {
    for (let i = 0; i < count; i++) {
      read(i, a)
      if (a.w <= 0 || !box.containsPoint(project(a, tri.a))) return false
    }
    return !!count
  }
  const line = o instanceof Line
  for (let i = 0; i + (line ? 1 : 2) < count; i += line ? 1 : 3) {
    read(i, a)
    read(i + 1, b)
    if (line) c.copy(b)
    else read(i + 2, c)
    if (a.w + a.z < 0 || b.w + b.z < 0 || c.w + c.z < 0) {
      // Clip at the near plane before perspective division.
      const points: Vector4[] = []
      for (const [p, q] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        const d = p.z + p.w,
          e = q.z + q.w
        if (d >= 0) points.push(p)
        if (d >= 0 !== e >= 0) points.push(p.clone().lerp(q, d / (d - e)))
      }
      for (let k = 2; k < points.length; k++) {
        project(points[0], tri.a)
        project(points[k - 1], tri.b)
        project(points[k], tri.c)
        if (box.intersectsTriangle(tri)) return true
      }
    } else {
      project(a, tri.a)
      project(b, tri.b)
      project(c, tri.c)
      if (box.intersectsTriangle(tri)) return true
    }
  }
  return false
}
