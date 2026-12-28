import { Vector3, MathUtils } from 'three'
export type Projection = 'Parallel' | 'Perspective' | 'TwoPoint'
export type CameraState = {
  eye: number[]
  target: number[]
  perspective: boolean
  twoPoint?: boolean
  shift?: number
  zoom: number
  fov?: number
}
export const directions: Record<string, number[]> = {
  Home: [0.66, 0.43, 1],
  Front: [0, 0, 1],
  Right: [1, 0, 0],
  Back: [0, 0, -1],
  Left: [-1, 0, 0],
  Top: [0, 1, 0.000001],
  Bottom: [0, -1, 0.000001],
  Iso: [1, 1, 1],
  'Low perspective': [0.66, 0.14, 1],
  'Rear right': [1, 1, -1],
  'Rear left': [-1, 1, -1],
  'Front left': [-1, 1, 1],
}
export const views = Object.keys(directions)
export const tangent = (degrees: number) => Math.tan(MathUtils.degToRad(degrees / 2))

// In camera space a point (x,z) fits if |x-center| <= slope*(distance-z).
// Keep the two limiting planes per axis. Intersecting them gives a tight
// lower bound on distance, even when the nearest corner is far off-center.
export class FrustumFit {
  private xMax = -Infinity
  private xMin = Infinity
  private yMax = -Infinity
  private yMin = Infinity
  private nearest = -Infinity
  private sx: number
  private sy: number
  constructor(width: number, height: number, fov: number) {
    this.sx = ((tangent(fov) * width) / height) * 0.83
    this.sy = tangent(fov) * Math.max(0.25, (height - 65) / height) * 0.8
  }
  include({ x, y, z }: Vector3) {
    this.xMax = Math.max(this.xMax, x + z * this.sx)
    this.xMin = Math.min(this.xMin, x - z * this.sx)
    this.yMax = Math.max(this.yMax, y + z * this.sy)
    this.yMin = Math.min(this.yMin, y - z * this.sy)
    this.nearest = Math.max(this.nearest, z)
  }
  solve() {
    const distance = Math.max(
      (this.xMax - this.xMin) / (2 * this.sx),
      (this.yMax - this.yMin) / (2 * this.sy),
      this.nearest + 0.02,
    )
    return { x: (this.xMax + this.xMin) / 2, y: (this.yMax + this.yMin) / 2, distance }
  }
}
export class ViewHistory {
  private past: CameraState[] = []
  private future: CameraState[] = []
  clear() {
    this.past = []
    this.future = []
  }
  push(state: CameraState) {
    if (JSON.stringify(this.past.at(-1)) === JSON.stringify(state)) return
    this.past.push(state)
    if (this.past.length > 64) this.past.shift()
    this.future = []
  }
  step(current: CameraState, next = false) {
    const from = next ? this.future : this.past,
      to = next ? this.past : this.future
    while (from.length) {
      const dest = from.pop()!
      if (JSON.stringify(current) === JSON.stringify(dest)) continue
      to.push(current)
      return dest
    }
  }
}

export function solvePhoto(points: [number, number][], width: number, height: number) {
  if (points.length !== 8) throw Error('Mark two pairs of parallel edges')
  function intersection(i: number) {
    const [[x, y], [u, v], [a, b], [c, d]] = points.slice(i, i + 4)
    const det = (u - x) * (d - b) - (v - y) * (c - a)
    if (Math.abs(det) < 0.0001) throw Error('The projected lines must converge')
    const t = ((a - x) * (d - b) - (b - y) * (c - a)) / det
    return [x + t * (u - x) - width / 2, y + t * (v - y) - height / 2]
  }
  // Calibrate a centered lens from vanishing points for perpendicular
  // directions. Account for the letterboxed image in viewport pixels.
  const [x, y] = intersection(0),
    [u, v] = intersection(4)
  const focal = Math.sqrt(-(x * u + y * v))
  if (Math.abs(y - v) > height * 0.04)
    throw Error('The horizons differ. Level the image or adjust the lines.')
  const fov = MathUtils.radToDeg(2 * Math.atan(height / (2 * focal)))
  if (!(fov >= 5 && fov <= 120))
    throw Error('Use perpendicular walls with distinct vanishing points')
  const pitch = Math.atan2(-(y + v) / 2, focal)
  const yaw = Math.atan2(focal, -x * Math.cos(pitch))
  return {
    fov,
    direction: new Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    ),
  }
}
