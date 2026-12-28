import { Matrix4, Quaternion, Vector3 } from 'three'
import { fromTriangles } from './geometry'
import { footprint, graphite, type Point, type Part } from './model'
type Profile = {
  layer: string
  normal: [number, number, number]
  elevation: number
  points: Point[]
  closed: boolean
  radius: number | null
}
export type DxfDrawing = {
  items: [string, boolean, number[]][]
  profiles: Profile[]
  skipped: number
}

function lineSpec(vertices: number[]): Partial<Part> {
  const a = new Vector3().fromArray(vertices),
    b = new Vector3().fromArray(vertices, 3)
  const center = a.clone().lerp(b, 0.5)
  const q = new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), b.clone().sub(a).normalize())
  return {
    kind: 'line',
    q: q.toArray(),
    w: a.distanceTo(b),
    d: 0,
    h: 0,
    x: center.x,
    y: center.y,
    z: center.z,
    points: [
      [-0.5, 0],
      [0.5, 0],
    ],
    finish: graphite,
  }
}

// DXF arbitrary axis algorithm in Z-up space. Convert the basis to
// OpenForm's Y-up coordinates before assembling a right-handed rotation.
function profileSpec(p: Profile): Partial<Part> {
  const normal = new Vector3(...p.normal).normalize()
  const polar = Math.abs(normal.x) < 1 / 64 && Math.abs(normal.y) < 1 / 64
  const x = (polar ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1)).cross(normal).normalize()
  const world = ({ x, y, z }: Vector3) => new Vector3(x, z, -y)
  const u = world(x),
    up = world(normal),
    v = u.clone().cross(up)
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(u, up, v)).normalize()
  const result: Partial<Part> = p.radius
    ? { kind: 'circle', w: p.radius * 2, d: p.radius * 2, x: p.points[0][0], z: -p.points[0][1] }
    : footprint(
        p.points.map(([x, y]) => [x, -y]),
        p.closed,
      )
  const origin = new Vector3(result.x, p.elevation, result.z).applyQuaternion(q)
  return {
    ...result,
    ...(p.closed ? {} : { finish: graphite }),
    q: q.toArray(),
    x: origin.x,
    y: origin.y,
    z: origin.z,
  }
}
export function dxfParts(drawing: DxfDrawing) {
  const make = (layer: string, spec: Partial<Part>) => {
    const name = (layer.trim() || 'Imported').slice(0, 100)
    return { ...spec, layer: name, name }
  }
  return [
    ...drawing.items.map(([layer, line, data]) =>
      make(layer, line ? lineSpec(data) : fromTriangles(data)),
    ),
    ...drawing.profiles.map((p) => make(p.layer, profileSpec(p))),
  ]
}
