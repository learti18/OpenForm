import { checkGroups } from './groups'
export type Point = [number, number]
export type Part = {
  id: number
  name: string
  layer: string
  kind: 'box' | 'circle' | 'path' | 'line' | 'bush' | 'mesh'
  q?: [number, number, number, number]
  triangles?: number[]
  group?: number
  parents?: number[]
  component?: number
  terrain?: boolean
  travel?: [number, number, number]
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  angle: number
  finish: string
  faceFinishes?: Record<number, string>
  points?: Point[]
  holes?: Point[][]
}
type SavedView = {
  name: string
  eye: number[]
  target: number[]
  zoom: number
  perspective: boolean
  fov?: number
  twoPoint?: boolean
  shift?: number
  hidden: string[]
}
export type Anchor = { part?: number; xyz: [number, number, number] }
export const dimensionUnits = ['m', 'cm', 'mm', 'in', 'ft-in'] as const
export type DimensionUnit = (typeof dimensionUnits)[number]
export type Dimension = {
  caption?: string
  dx?: number
  start: Anchor
  end: Anchor
  offset: number
  unit: DimensionUnit
}
export type Guide = { point: [number, number, number]; direction?: [number, number, number] }
export type Project = {
  guides?: Guide[]
  dimensions?: Dimension[]
  version: 1
  axes?: { origin: [number, number, number]; angle: number }
  views?: SavedView[]
  title: string
  layers: { name: string; hidden: boolean }[]
  parts: Part[]
}
export const palette = [
  ['Chalk white', '#f8f7f2'],
  ['Concrete', '#c7c6c0'],
  ['Graphite', '#404349'],
  ['Oak', '#cb955f'],
  ['Walnut', '#925538'],
  ['Glass', '#a3c6d6'],
  ['Terracotta', '#c97853'],
  ['Sage', '#94a681'],
  ['Lawn', '#849a56'],
  ['Slate', '#758798'],
  ['Sandstone', '#dfd2b8'],
  ['Charcoal', '#232a30'],
  ['Water', '#65baca'],
  ['Foliage', '#526f37'],
  ['Bronze', '#966e46'],
] as const
export const [
  white,
  concrete,
  graphite,
  oak,
  walnut,
  glass,
  clay,
  sage,
  lawn,
  slate,
  sand,
  black,
  water,
  leaf,
  bronze,
] = palette.map((m) => m[1] as string)
export const empty = (): Project => ({
  version: 1,
  title: 'Untitled',
  layers: [{ name: 'Model', hidden: false }],
  parts: [],
})
export const round = (x: number) => Math.round(x * 100000) / 100000
export const snap = (x: number, step: number) =>
  step ? round(Math.round(x / step) * step) : round(x)
export function lengthInMeters(raw: string) {
  const input = raw.trim().toLowerCase().replace(/[′’]/g, "'").replace(/[″”]/g, '"')
  // Feet with a second inch field, or fractional inches with their own unit.
  const compound = input.match(
    /^([+-]?)(?:(\d+)\s*(?:'|ft)\s*-?\s*)?(?:(\d+)(?:\s+|-))?(\d+\/\d+|\d+(?:\.\d+)?)\s*(?:"|in)?$/,
  )
  if (compound && (compound[2] || (input.includes('/') && /(?:"|in)$/.test(input)))) {
    const [, sign, feet, whole, inches] = compound
    if (whole && !inches.includes('/')) throw Error('Use a fraction after whole inches')
    const [n, d = 1] = inches.split('/').map(Number)
    if (!d || !Number.isFinite(d)) throw Error('Use a positive fraction denominator')
    const total = (Number(feet || 0) * 12 + Number(whole || 0) + n / d) * 0.0254
    if (!Number.isFinite(total) || total > 10000) throw Error('Length must be within 10,000 m')
    return round(sign === '-' ? -total : total)
  }
  const match = input.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*(mm|cm|m|ft|in|'|")?$/)
  if (!match) throw Error('Use a length like 2.5 m, 8 ft or 30 cm')
  const factors: Record<string, number> = {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    ft: 0.3048,
    "'": 0.3048,
    in: 0.0254,
    '"': 0.0254,
  }
  const value = Number(match[1]) * factors[match[2] || 'm']
  if (!Number.isFinite(value) || Math.abs(value) > 10000)
    throw Error('Length must be within 10,000 m')
  return round(value)
}
export function addPart(doc: Project, params: Partial<Part> = {}) {
  const part: Part = {
    id: 1 + Math.max(0, ...doc.parts.map((p) => p.id)),
    kind: 'box',
    name: 'Rectangle',
    layer: doc.layers[0].name,
    x: 0,
    y: 0,
    z: 0,
    w: 1,
    h: 0,
    d: 1,
    angle: 0,
    finish: white,
    ...params,
  }
  doc.parts.push(part)
  return part
}
// Local coordinates are normalized so the inspector can resize a footprint.
export function footprint(points: Point[], closed: boolean): Partial<Part> {
  const xs = points.map((p) => p[0]),
    zs = points.map((p) => p[1])
  const w = Math.max(...xs) - Math.min(...xs),
    d = Math.max(...zs) - Math.min(...zs)
  const x = Math.min(...xs) + w / 2,
    z = Math.min(...zs) + d / 2
  return {
    kind: closed ? 'path' : 'line',
    name: closed ? 'Polygon' : 'Line',
    w: round(w),
    d: round(d),
    x,
    z,
    points: points.map(([a, b]) => [(a - x) / (w || 1), (b - z) / (d || 1)]),
  }
}
export function parseProject(raw: string): Project {
  const doc = JSON.parse(raw)
  const label = (s: unknown) => typeof s === 'string' && s.trim() && s.length <= 100
  const num = (n: number) => Number.isFinite(n) && Math.abs(n) <= 100000
  const fail = () => {
    throw Error('Invalid or unsupported OpenForm document')
  }
  if (
    doc?.version !== 1 ||
    !label(doc.title) ||
    !Array.isArray(doc.layers) ||
    !doc.layers.length ||
    doc.layers.length > 500 ||
    !Array.isArray(doc.parts) ||
    doc.parts.length > 10000
  )
    fail()
  if (
    doc.axes !== undefined &&
    (!Array.isArray(doc.axes?.origin) ||
      doc.axes.origin.length !== 3 ||
      !doc.axes.origin.every(num) ||
      !num(doc.axes.angle))
  )
    fail()
  if (doc.guides !== undefined) {
    if (!Array.isArray(doc.guides) || doc.guides.length > 1000) fail()
    for (const g of doc.guides) {
      if (!Array.isArray(g?.point) || g.point.length !== 3 || !g.point.every(num)) fail()
      if (
        g.direction !== undefined &&
        (!Array.isArray(g.direction) ||
          g.direction.length !== 3 ||
          !g.direction.every(num) ||
          Math.abs(Math.hypot(...g.direction) - 1) > 1e-6)
      )
        fail()
    }
  }
  if (doc.views !== undefined) {
    if (!Array.isArray(doc.views) || doc.views.length > 100) fail()
    for (const v of doc.views) {
      if (
        !label(v?.name) ||
        ![v.eye, v.target].every((a) => Array.isArray(a) && a.length === 3 && a.every(num)) ||
        !num(v.zoom) ||
        v.zoom <= 0 ||
        typeof v.perspective !== 'boolean' ||
        (v.fov !== undefined && (!num(v.fov) || v.fov < 5 || v.fov > 120)) ||
        (v.twoPoint !== undefined && typeof v.twoPoint !== 'boolean') ||
        (v.shift !== undefined && (!num(v.shift) || Math.abs(v.shift) > 1 || !v.twoPoint)) ||
        !Array.isArray(v.hidden) ||
        !v.hidden.every(label)
      )
        fail()
    }
  }
  const layers = new Set(),
    ids = new Set()
  for (const l of doc.layers) {
    if (!label(l?.name) || layers.has(l.name) || typeof l.hidden !== 'boolean') fail()
    layers.add(l.name)
  }
  let vertices = 0
  for (const p of doc.parts) {
    if (
      !label(p?.name) ||
      !layers.has(p.layer) ||
      !Number.isSafeInteger(p.id) ||
      p.id <= 0 ||
      p.id > 1e9 ||
      ids.has(p.id) ||
      !['box', 'circle', 'path', 'line', 'bush', 'mesh'].includes(p.kind) ||
      typeof p.finish !== 'string' ||
      !/^#[a-f0-9]{6}$/i.test(p.finish) ||
      ![p.x, p.y, p.z, p.w, p.d, p.h, p.angle].every(num) ||
      Math.min(p.w, p.h, p.d) < 0
    )
      fail()
    if (
      p.q !== undefined &&
      (!Array.isArray(p.q) ||
        p.q.length !== 4 ||
        !p.q.every(num) ||
        Math.abs(Math.hypot(...p.q) - 1) > 0.00001)
    )
      fail()
    if (p.faceFinishes !== undefined) {
      const m = p.faceFinishes
      if (
        !m ||
        typeof m !== 'object' ||
        Array.isArray(m) ||
        new Set(Object.values(m)).size > 256 ||
        !Object.entries(m).every(
          ([k, v]) =>
            /^(0|[1-9][0-9]{0,5})$/.test(k) &&
            Number(k) < 300000 &&
            typeof v === 'string' &&
            /^#[a-f0-9]{6}$/i.test(v),
        )
      )
        fail()
    }
    if (p.terrain !== undefined && (p.kind !== 'mesh' || typeof p.terrain !== 'boolean')) fail()
    if (
      p.travel !== undefined &&
      (!Array.isArray(p.travel) || p.travel.length !== 3 || !p.travel.every(num))
    )
      fail()
    if (p.component !== undefined && (!Number.isSafeInteger(p.component) || p.component < 1)) fail()
    if (p.group !== undefined && (!Number.isSafeInteger(p.group) || p.group < 1)) fail()
    if (
      p.kind === 'mesh' &&
      (!Array.isArray(p.triangles) ||
        !p.triangles.length ||
        p.triangles.length % 9 ||
        p.triangles.length > 2700000 ||
        !p.triangles.every((n: number) => num(n) && Math.abs(n) <= 1.001))
    )
      fail()
    if (p.holes !== undefined) {
      if (p.kind !== 'path' || !Array.isArray(p.holes) || p.holes.length > 256) fail()
      for (const loop of p.holes) {
        if (
          !Array.isArray(loop) ||
          loop.length < 3 ||
          loop.length > 1000 ||
          !loop.every(
            (a: number[]) =>
              Array.isArray(a) && a.length === 2 && a.every((n) => num(n) && Math.abs(n) <= 1),
          )
        )
          fail()
        vertices += loop.length
      }
    }
    if (p.kind === 'line' || p.kind === 'path') {
      if (
        !Array.isArray(p.points) ||
        p.points.length < (p.kind === 'line' ? 2 : 3) ||
        p.points.length > 1000 ||
        !p.points.every(
          (a: number[]) =>
            Array.isArray(a) && a.length === 2 && a.every((n) => num(n) && Math.abs(n) <= 1),
        )
      )
        fail()
      vertices += p.points.length
    }
    ids.add(p.id)
  }
  if (vertices > 50000 || !checkGroups(doc.parts)) fail()
  if (doc.dimensions !== undefined) {
    if (!Array.isArray(doc.dimensions) || doc.dimensions.length > 2000) fail()
    for (const mark of doc.dimensions) {
      if (!dimensionUnits.includes(mark?.unit) || !num(mark.offset) || Math.abs(mark.offset) > 4096)
        fail()
      if (
        mark.caption !== undefined &&
        (!label(mark.caption) || !num(mark.dx) || Math.abs(mark.dx) > 4096)
      )
        fail()
      for (const anchor of [mark.start, mark.end]) {
        if (!Array.isArray(anchor?.xyz) || anchor.xyz.length !== 3 || !anchor.xyz.every(num)) fail()
        if (
          anchor.part !== undefined &&
          (!ids.has(anchor.part) || anchor.xyz.some((n: number) => Math.abs(n) > 2))
        )
          fail()
      }
    }
  }
  return doc
}
export class History {
  private back: string[] = []
  private ahead: string[] = []
  constructor(public doc: Project) {}
  get canUndo() {
    return !!this.back.length
  }
  get canRedo() {
    return !!this.ahead.length
  }
  record(before: string) {
    if (before === JSON.stringify(this.doc)) return
    this.back.push(before)
    let bytes = this.back.reduce((total, s) => total + 2 * s.length, 0)
    while (this.back.length > 1 && (this.back.length > 60 || bytes > 64000000))
      bytes -= this.back.shift()!.length * 2
    this.ahead = []
  }
  step(redo = false) {
    const [from, to] = redo ? [this.ahead, this.back] : [this.back, this.ahead]
    const next = from.pop()
    if (next) {
      to.push(JSON.stringify(this.doc))
      this.doc = JSON.parse(next)
    }
  }
}
