import { guideAt, offsetDirection } from './guides'
import {
  axisDistance,
  inferDirection,
  pickFeature,
  type Segment,
  type Snap,
  type Alignment,
} from './inference'
import { offsetHandle, applyOffset } from './offset'
import { offsetProfile } from './solids'
import { windowPick } from './windowPick'
import { sculpt } from './terrain'
import { contains, rotatedCorners, angleBetween, circularPoints, throughThree } from './sketch'
import { pathOf } from './groups'
import { anchor, perpendicular, formatDistance } from './dimensions'
import type { Anchor } from './model'
import * as T from 'three'
import { type Editor, measure, notice, $, transform } from './editor'
import { lengthInMeters, footprint, round, type Part, type Point, graphite } from './model'
import { paintFace, place, position, resizeFace, up, orient, stretchPatch } from './geometry'
import { makeObject, release } from './view'
import { sharedEdges, dissolve, type Seam, autoFace, polygonPoints, arcPoints } from './topology'
const V = T.Vector3
type Hit = T.Intersection | undefined
function normalOf(hit: Hit) {
  if (!hit?.face) return up.clone()
  return hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
}
export function gestures(ed: Editor) {
  const v = ed.view,
    c = v.canvas,
    tag = $('pointerLabel'),
    marquee = $('marquee')
  type Draft = {
    base: T.Vector3
    normal: T.Vector3
    q: T.Quaternion
    plane: T.Plane
    points: Point[]
    markStart?: Anchor
    markEnd?: T.Vector3
    chord?: Point
    sides?: number
    tapeEdge?: Segment
    offset?: number
    centered?: boolean
    startNormal?: T.Vector3
    direction?: T.Vector3
    support?: number
    face?: number
    before: string
    original: Part[]
    px: number
    py: number
  }
  const lasso = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  lasso.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  v.host.append(lasso)
  let stroke: Point[] = []
  let lastPull = 0
  let previousStart: PointerEvent | undefined
  let lastCopy: { before: string; ids: number[]; delta: T.Vector3; revision: number } | undefined
  let copying = false,
    offsetToken = 0

  let snap: Snap | undefined, reference: Segment | undefined, fromPoint: T.Vector3 | undefined
  let inferenceMode = 0,
    held: Alignment | undefined,
    current: Alignment | undefined
  const tracking = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  tracking.id = 'tracking'
  v.host.append(tracking)
  const localAxes = () =>
    [new V(1, 0, 0), new V(0, 0, 1), up.clone()].map((a) => a.applyQuaternion(v.axes.quaternion))
  function segmentStart(d: Draft, index = d.points.length - 1) {
    const [x, z] = d.points[index]
    return new V(x, 0, z).applyQuaternion(d.q).add(d.base)
  }
  function trace(a: T.Vector3, b: T.Vector3, dashed = false, color = '#ad3286') {
    const from = v.screen(a),
      to = v.screen(b)
    return `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${color}" stroke-dasharray="${dashed ? '5 4' : 'none'}"/>`
  }
  function* objects(): Generator<[Part, T.BufferGeometry]> {
    const excluded = ed.tool === 'Move' && draft ? new Set(ed.ids) : undefined
    for (const part of ed.doc.parts) {
      if (excluded?.has(part.id)) continue
      const obj = v.objects.get(part.id)
      if (obj) yield [part, obj.geometry]
    }
  }
  function feature(hit: Hit, plane?: T.Plane, guidesOnly = false) {
    if (ed.tool === 'Move' && draft && ed.ids.includes(hit?.object.userData.id)) hit = undefined
    const start = draft && ed.tool === 'Line' ? segmentStart(draft) : undefined
    const surface =
      !plane && hit?.face
        ? new T.Plane().setFromNormalAndCoplanarPoint(normalOf(hit), hit.point)
        : undefined
    return pickFeature(
      {
        camera: v.camera,
        ray: v.ray.ray,
        width: v.width,
        height: v.height,
        plane: plane ?? surface,
        clip: v.section,
        hit: hit?.point,
        start,
        origin: v.axes.position,
        guides: v.showGuides ? ed.doc.guides : undefined,
        guidesOnly,
      },
      objects(),
    )
  }
  function align(d: Draft, end: T.Vector3, e: PointerEvent) {
    const start = segmentStart(d)
    const raw = v.ray.ray.intersectPlane(d.plane, new V()) ?? end.clone()
    const refs: Segment[] = []
    if (reference) refs.push(reference)
    if (d.points.length > 1) refs.push({ a: segmentStart(d, d.points.length - 2), b: start })
    const axes = localAxes()
    const enabled = ed.snapping && inferenceMode !== 1
    const inferred =
      enabled && !snap
        ? inferDirection(start, raw, d.normal, inferenceMode === 0 ? axes : [], refs, (p) =>
            v.screen(p),
          )
        : undefined
    if (!e.shiftKey && held?.kind === 'Through point') held = undefined
    const constraint = held ?? inferred
    current = constraint
    if (constraint) {
      const { direction, kind, reference: ref } = constraint
      const amount = (snap?.point ?? raw).clone().sub(start).dot(direction)
      end.copy(start).addScaledVector(direction, snap ? amount : ed.grid(amount))
      const color =
        kind === 'X axis'
          ? '#ca492a'
          : kind === 'Y axis'
            ? '#13804d'
            : kind === 'Z axis'
              ? '#ad7313'
              : '#b1378b'
      tracking.innerHTML = (ref ? trace(ref.a, ref.b, true) : '') + trace(start, end, false, color)
      indicate(end, kind)
    } else if (
      enabled &&
      !snap &&
      inferenceMode === 0 &&
      fromPoint &&
      Math.abs(d.plane.distanceToPoint(fromPoint)) < 1e-5
    ) {
      const extension = inferDirection(fromPoint, raw, d.normal, axes, [], (p) => v.screen(p))
      if (extension) {
        const axis = extension.direction
        end.copy(fromPoint).addScaledVector(axis, ed.grid(raw.clone().sub(fromPoint).dot(axis)))
        tracking.innerHTML = trace(fromPoint, end, true)
        indicate(end, 'From point')
      }
    }
  }

  let centered = false
  let lock: T.Vector3 | undefined
  const axisName = (axis: T.Vector3) =>
    Math.abs(axis.clone().applyQuaternion(v.axes.quaternion.clone().invert()).x) > 0.99
      ? 'X'
      : axis.y
        ? 'Z'
        : 'Y'
  const indicator = document.createElement('div')
  indicator.id = 'constraint'
  v.host.append(indicator)
  function updateConstraint() {
    const plane = ed.tool !== 'Move' && ed.tool !== 'Line'
    indicator.textContent = [
      centered ? 'From center' : '',
      copying ? 'Copy' : '',
      held
        ? 'Locked'
        : inferenceMode === 1
          ? 'Linear inference off'
          : inferenceMode === 2
            ? 'Parallel / perpendicular only'
            : '',
      lock ? axisName(lock) + (plane ? ' normal' : ' axis') : '',
    ]
      .filter(Boolean)
      .join(' · ')
  }
  function constrain(d: Draft, axis: T.Vector3 | undefined) {
    if (!d.startNormal) return
    const prev = d.normal.clone()
    const normal = d.startNormal.clone()
    if (axis) {
      if (ed.tool === 'Line') {
        if (d.points.length > 1 && Math.abs(axis.dot(prev)) > 0.0001) {
          const first = d.points[1]
          const tangent = new V(first[0], 0, first[1]).applyQuaternion(d.q).normalize()
          if (d.points.length > 2 || Math.abs(tangent.dot(axis)) > 0.999) return false
          normal.crossVectors(tangent, axis).normalize()
        } else if (d.points.length > 1) normal.copy(prev)
        else if (Math.abs(axis.dot(normal)) > 0.0001) normal.set(0, 0, 1)
      } else normal.copy(axis)
    } else if (ed.tool === 'Line' && d.points.length > 1) normal.copy(prev)
    if (d.points.length === 1 || ed.tool === 'Line') {
      const q = new T.Quaternion().setFromUnitVectors(up, normal)
      if (normal.y > 0.99999) q.multiply(v.axes.quaternion)
      d.points = d.points.map(([x, z]) => {
        const p = new V(x, 0, z).applyQuaternion(d.q).applyQuaternion(q.clone().invert())
        return [p.x, p.z]
      })
      d.normal = normal
      d.q = q
      d.plane.setFromNormalAndCoplanarPoint(normal, d.base)
    }
    return true
  }
  let draft: Draft | undefined, down: PointerEvent | undefined
  let preview: T.Object3D | undefined, last: ((raw: string) => void) | undefined
  function clear() {
    offsetToken++
    tracking.replaceChildren()
    v.pendingGuide = undefined
    v.pending = undefined
    marker.hidden = true
    if (preview) release(preview)
    preview = undefined
    tag.textContent = ''
    marquee.style.display = 'none'
    lasso.replaceChildren()
    stroke = []
    v.render()
  }
  function reset() {
    clear()
    held = current = undefined
    reference = snap = fromPoint = undefined
    inferenceMode = 0
    updateConstraint()
    draft = undefined
    down = undefined
  }
  ed.cancel = () => {
    if (ed.tool !== 'Offset' && draft?.original.length) {
      ed.selected.forEach((p, i) => Object.assign(p, draft!.original[i]))
      v.sync(ed.doc, ed.ids)
    }
    reset()
    copying = false
    lastCopy = undefined
    centered = false
    lock = undefined
    updateConstraint()
    last = undefined
    measure.value = ''
  }
  const marker = document.createElement('div')
  marker.id = 'inference'
  marker.hidden = true
  v.host.append(marker)
  function indicate(p: T.Vector3, kind: string) {
    const xy = v.screen(p)
    marker.hidden = false
    marker.dataset.kind = kind
    marker.style.left = xy.x + 'px'
    marker.style.top = xy.y + 'px'
  }
  c.addEventListener('pointerleave', () => {
    marker.hidden = true
    tracking.replaceChildren()
  })
  function workNormal(hit: Hit) {
    if (hit?.face) return normalOf(hit)
    if (snap?.part && drawing()) {
      const axis = up.clone().applyQuaternion(orient(snap.part))
      if (Math.abs(axis.dot(v.ray.ray.direction)) > 1e-5) return axis
    }
    const dir = v.camera.getWorldDirection(new V())
    if (Math.abs(dir.y) > 0.0001) return up.clone()
    return Math.abs(dir.x) > Math.abs(dir.z)
      ? new V(-Math.sign(dir.x), 0, 0)
      : new V(0, 0, -Math.sign(dir.z))
  }
  const drawing = () =>
    [
      'Rectangle',
      'Line',
      'Circle',
      'Measure',
      'Dimension',
      'Arc',
      'Polygon',
      'Freehand',
      'Rotated Rectangle',
      'Protractor',
      'Center Arc',
      'Pie',
      '3-Point Arc',
    ].includes(ed.tool)
  function point(hit: Hit, plane?: T.Plane) {
    snap = undefined
    tracking.replaceChildren()
    marker.hidden = true
    const p = plane
      ? v.ray.ray.intersectPlane(plane, new V())
      : (hit?.point.clone() ??
        v.ray.ray.intersectPlane(
          new T.Plane().setFromNormalAndCoplanarPoint(workNormal(hit), v.axes.position),
          new V(),
        ))
    if (
      p &&
      plane &&
      draft &&
      ed.tool === 'Line' &&
      draft.points.length >= 3 &&
      v.screen(draft.base).distanceTo(v.screen(p)) < 9
    ) {
      indicate(draft.base, 'Close')
      return draft.base
    }
    if (ed.snapping && (drawing() || ed.tool === 'Move') && ed.tool !== 'Freehand') {
      snap = feature(hit, plane)
      if (snap) {
        if (snap.edge && !snap.edge.round) reference = snap.edge
        if (['Endpoint', 'Midpoint', 'Center', 'Guide point', 'Intersection'].includes(snap.kind))
          fromPoint = snap.point
        indicate(snap.point, snap.kind)
        return snap.point.clone()
      }
    }
    if (!p) return
    const local = p.clone().sub(v.axes.position).applyQuaternion(v.axes.quaternion.clone().invert())
    const snapped = new V(ed.grid(local.x), ed.grid(local.y), ed.grid(local.z))
      .applyQuaternion(v.axes.quaternion)
      .add(v.axes.position)
    if (plane) plane.projectPoint(snapped, snapped)
    else if (hit)
      new T.Plane().setFromNormalAndCoplanarPoint(normalOf(hit), p).projectPoint(snapped, snapped)
    if (drawing()) indicate(snapped, hit ? 'Face' : 'Grid')
    return snapped
  }
  function show(p: Part) {
    if (preview) release(preview)
    const obj = makeObject(p)
    const mat = obj.material as T.MeshStandardMaterial
    mat.transparent = true
    mat.opacity = 0.55
    mat.depthTest = false
    mat.color.set(0xde720b)
    if (obj instanceof T.Mesh)
      obj.add(
        new T.LineSegments(
          new T.EdgesGeometry(obj.geometry),
          new T.LineBasicMaterial({ color: 0xde720b, depthTest: false }),
        ),
      )
    obj.renderOrder = 10
    obj.castShadow = false
    preview = obj
    v.guides.add(obj)
    v.render()
  }
  function shape(d: Draft, x: number, z: number, finishLine = false) {
    const r = Math.hypot(x, z)
    const points = [...d.points, [x, z] as Point]
    const close = ed.tool === 'Line' && d.points.length >= 3 && r * v.scale < 9 && !finishLine
    const spec: Partial<Part> =
      ed.tool === 'Polygon'
        ? {
            ...footprint(polygonPoints(r, Math.atan2(z, x), d.sides ?? 6), true),
            name: 'Regular polygon',
          }
        : ed.tool === 'Arc' && d.chord
          ? { ...footprint(arcPoints(d.chord, x), false), name: 'Arc' }
          : ed.tool === 'Rectangle'
            ? {
                kind: 'box',
                name: 'Rectangle',
                x: d.centered ? 0 : x / 2,
                z: d.centered ? 0 : z / 2,
                w: Math.abs(x) * (d.centered ? 2 : 1),
                d: Math.abs(z) * (d.centered ? 2 : 1),
              }
            : ed.tool === 'Circle'
              ? { kind: 'circle', name: 'Circle', w: round(2 * r), d: round(2 * r) }
              : footprint(close || finishLine ? d.points : points, close)
    const p: Part = {
      id: 0,
      name: 'Profile',
      layer: ed.layer,
      kind: 'box',
      angle: 0,
      x: 0,
      y: 0,
      z: 0,
      w: 1,
      d: 1,
      h: 0,
      finish: spec.kind === 'line' ? graphite : ed.finish,
      q: d.q.toArray(),
      ...spec,
    }
    place(p, position(p).applyQuaternion(d.q).add(d.base))
    return p
  }
  function create(p: Part, redrawFrom?: string) {
    if (p.kind !== 'line' && (!p.d || !p.w)) throw Error('Choose two different corners')
    const { id, ...spec } = p
    reset()
    ed.edit(() => {
      // Redraw from the original sketch so resizing an inset also updates its parent.
      if (redrawFrom) ed.history.doc = JSON.parse(redrawFrom)

      const created = ed.add(spec)
      const faces = autoFace(ed.doc, created, ed.finish)
      ed.ids = faces.length ? faces : [created.id]
    })
  }
  function sketchPart(d: Draft, points: Point[], closed: boolean) {
    const p = shape(d, 1, 1)
    Object.assign(p, footprint(points, closed), {
      finish: closed ? ed.finish : graphite,
      name: ed.tool,
    })
    place(p, position(p).applyQuaternion(d.q).add(d.base))
    return p
  }
  const threeClicks = () =>
    ['Rotated Rectangle', 'Protractor', 'Center Arc', 'Pie', '3-Point Arc'].includes(ed.tool)
  function finishSketch(d: Draft, point: Point, commit: boolean, exact?: number) {
    if (!d.chord) {
      const len = Math.hypot(...point)
      if (len < 1e-6) return
      measure.value = round(len) + ' m'
      show(sketchPart(d, [[0, 0], point], false))
      if (commit) d.chord = point
      return
    }
    const first = d.chord
    const angle = exact === undefined ? angleBetween(first, point) : (exact * Math.PI) / 180
    const degrees = round((angle * 180) / Math.PI)
    measure.value = degrees + '°'
    if (ed.tool === 'Protractor') {
      show(sketchPart(d, [first, [0, 0], point], false))
      if (commit) {
        reset()
        notice('Angle  ' + Math.abs(degrees) + '°')
      }
      return
    }
    let path: Point[]
    const closed = ed.tool === 'Rotated Rectangle' || ed.tool === 'Pie'
    if (ed.tool === 'Rotated Rectangle') {
      const width =
        exact ?? ed.grid((first[0] * point[1] - first[1] * point[0]) / Math.hypot(...first))
      measure.value = round(width) + ' m'
      if (!width) return
      path = rotatedCorners(first, width)
    } else if (ed.tool === '3-Point Arc') {
      path = throughThree(first, point)
      if (commit && path.length === 3) {
        notice('Choose three non-collinear points')
        return
      }
    } else {
      if (!angle || Math.abs(degrees) >= 360) return
      path = circularPoints(first, angle, closed)
    }
    const part = sketchPart(d, path, closed)
    if (commit) create(part)
    else show(part)
  }
  function measureTo(d: Draft, end: T.Vector3, commit: boolean, exact?: number) {
    const line = ed.tapeMode === 0 ? d.tapeEdge : undefined
    const normal = line && offsetDirection(line, d.normal)
    if (normal) {
      const offset = end.clone().sub(d.base).dot(normal)
      end = d.base.clone().addScaledVector(normal, offset)
    }
    const delta = end.clone().sub(d.base)
    if (delta.lengthSq() > 1e-12) d.direction = delta.normalize()
    if (exact !== undefined) {
      const direction = d.direction ?? normal
      if (!direction) throw Error('Move the pointer toward the guide before typing a distance')
      d.direction = direction.clone()
      end = d.base.clone().addScaledVector(direction, exact)
    }
    const length = d.base.distanceTo(end)
    measure.value = round(length) + ' m'
    const guide = guideAt(end, normal && line ? line.b.clone().sub(line.a) : undefined)
    if (preview) release(preview)
    preview = new T.Line(
      new T.BufferGeometry().setFromPoints([d.base, end]),
      new T.LineBasicMaterial({ color: 0xde720b, depthTest: false }),
    )
    v.guides.add(preview)
    v.pendingGuide = ed.tapeMode === 2 ? undefined : guide
    if (normal) indicate(end, 'Perpendicular')
    v.render()
    if (!commit || length < 1e-6) return
    reset()
    if (ed.tapeMode === 2) {
      notice('Distance  ' + measure.value)
      return
    }
    v.showGuides = true
    ed.edit(() => {
      ;(ed.doc.guides ??= []).push(guide)
    })
    const revision = ed.revision
    last = (raw) => {
      if (ed.revision !== revision || ed.tool !== 'Measure') return
      const target = d.base.clone().addScaledVector(d.direction!, lengthInMeters(raw))
      ed.edit(() => {
        guide.point = target.toArray()
      })
    }
  }
  function draw(d: Draft, end: T.Vector3, commit: boolean) {
    if (ed.tool === 'Measure') return measureTo(d, end, commit)
    const a = end.clone().sub(d.base).applyQuaternion(d.q.clone().invert())
    const x = round(a.x),
      z = round(a.z)
    if (threeClicks()) {
      finishSketch(d, [x, z], commit)
      return
    }
    if (ed.tool === 'Freehand') {
      const last = d.points.at(-1)!
      if (Math.hypot(x - last[0], z - last[1]) * v.scale > 3 && d.points.length < 1000)
        d.points.push([x, z])
      if (d.points.length < 2) {
        if (commit) reset()
        return
      }
      const closed = commit && d.points.length > 3 && Math.hypot(x, z) * v.scale < 12
      if (closed) d.points.pop()
      const part = sketchPart(d, d.points, closed)
      if (commit) create(part)
      else show(part)
      return
    }
    if (ed.tool === 'Arc') {
      if (!d.chord) {
        if (commit && Math.hypot(x, z) > 0) d.chord = [x, z]
        measure.value = round(Math.hypot(x, z)) + ' m'
        if (!d.chord) show(shape(d, x, z))
        return
      }
      const [cx, cz] = d.chord
      const bulge = ed.grid((cx * z - cz * x) / Math.hypot(cx, cz))
      const arc = shape(d, bulge, 0)
      measure.value = bulge + ' m'
      if (commit) create(arc)
      else show(arc)
      return
    }
    const p = shape(d, x, z)
    measure.value =
      ed.tool === 'Rectangle'
        ? round(p.w) + ', ' + round(p.d)
        : ed.tool === 'Polygon'
          ? round(Math.hypot(x, z)) + ' m, ' + (d.sides ?? 6)
          : ed.tool === 'Circle'
            ? round(p.w / 2) + ' m'
            : round(Math.hypot(x - d.points.at(-1)![0], z - d.points.at(-1)![1])) + ' m'
    if (!commit) {
      show(p)
      return
    }
    if (ed.tool === 'Line' && p.kind === 'line') {
      const prev = d.points.at(-1)!
      if (Math.hypot(x - prev[0], z - prev[1]) * v.scale < 3) {
        if (d.points.length > 1) create(shape(d, 0, 0, true))
        return
      }
      d.points.push([x, z])
      d.direction = undefined
      held = current = undefined
      reference = fromPoint = undefined
      updateConstraint()
      show(p)
      return
    }
    create(p)
  }
  function modify(d: Draft, amount: number, delta: T.Vector3, commit: boolean) {
    const targets = ed.selected
    targets.forEach((p, i) => Object.assign(p, d.original[i]))
    if (ed.tool === 'Push/Pull') {
      const p = targets[0]
      if (p.kind !== 'mesh' && d.original[0].h === 0 && amount < 0) {
        const support = ed.doc.parts.find((x) => x.id === d.support)
        p.h = -amount
        place(p, position(p).addScaledVector(d.normal, amount))
        if (support && commit) {
          const cutter = { ...p }
          Object.assign(p, d.original[0])
          reset()
          v.sync(ed.doc, ed.ids)
          void ed.cut(support, p, cutter)
          return
        }
        measure.value = (support ? 'Cut ' : '') + round(-amount) + ' m'
      } else {
        if (p.kind === 'mesh') stretchPatch(p, d.face!, amount)
        else resizeFace(p, d.normal, amount)
        measure.value = round(amount) + ' m'
      }
    } else {
      if (ed.tool === 'Scale' && amount <= 0) throw Error('Scale must be positive')
      transform(targets, ed.tool === 'Rotate' ? amount : 0, ed.tool === 'Scale' ? amount : 1, delta)
      measure.value =
        ed.tool === 'Move'
          ? [delta.x, delta.z, delta.y].map(round).join(', ')
          : round(amount) + (ed.tool === 'Rotate' ? '°' : '×')
    }
    if (commit) {
      if (ed.tool === 'Push/Pull' && amount) lastPull = amount
      let placed = false
      if (ed.tool === 'Move' && copying && targets[0].id === d.original[0].id) {
        targets.forEach((p, i) => Object.assign(p, d.original[i]))
        ed.duplicate(1, delta)
        placed = true
      }
      copying = false
      updateConstraint()
      reset()
      ed.commit(d.before)
      if (placed)
        lastCopy = {
          before: d.before,
          ids: d.original.map((p) => p.id),
          delta: delta.clone(),
          revision: ed.revision,
        }
    } else v.sync(ed.doc, ed.ids)
  }
  function exact(d: Draft, raw: string, replace = false) {
    if (ed.tool === 'Offset') {
      const p = ed.selected[0]
      if (!p) throw Error('Select a face to offset')
      let value = lengthInMeters(raw)
      if (d.offset !== undefined && d.offset < 0 && !/^[+\-]/.test(raw.trim()))
        value = -Math.abs(value)
      reset()
      void applyOffset(ed, p, value)
      return
    }
    if (ed.tool === 'Measure' && ed.tapeMode !== 2) {
      const end = d.direction ? d.base.clone().add(d.direction) : d.base
      measureTo(d, end, true, lengthInMeters(raw))
      return
    }
    if (ed.tool === 'Dimension' || ed.tool === 'Measure')
      throw Error('Pick the endpoints in the viewport')
    if (threeClicks()) {
      if (!d.chord || ed.tool === '3-Point Arc') {
        const [x, z] = raw.split(',').map(lengthInMeters)
        finishSketch(d, [x, z ?? 0], true)
      } else {
        const n =
          ed.tool === 'Rotated Rectangle' ? lengthInMeters(raw) : Number(raw.replace(/°$/, ''))
        if (!Number.isFinite(n)) throw Error('Enter an angle in degrees')
        finishSketch(d, [0, 0], true, n)
      }
      return
    }
    const values = raw.split(',').map(lengthInMeters)
    const [a, b, h] = values
    if (ed.tool === 'Arc') {
      if (!d.chord) {
        if (!a && !b) throw Error('Use a nonzero chord')
        d.chord = [a, b ?? 0]
        measure.value = ''
        notice('Set the arc bulge')
        return
      }
      create(shape(d, a, 0), replace ? d.before : undefined)
    } else if (ed.tool === 'Polygon') {
      d.sides = b ?? 6
      create(shape(d, a, 0), replace ? d.before : undefined)
    } else if (ed.tool === 'Rectangle' || ed.tool === 'Circle') {
      if (ed.tool === 'Rectangle' && b === undefined)
        throw Error('Enter width, depth. Example 4m, 2m')
      create(
        d.centered ? shape(d, a / 2, (b ?? 0) / 2) : shape(d, a, b ?? 0),
        replace ? d.before : undefined,
      )
    } else if (ed.tool === 'Line') {
      if (b === undefined) {
        const axis = lock ?? d.direction
        if (!axis) throw Error('Move the pointer along the line first, or use an arrow key')
        const [x, z] = d.points.at(-1)!
        draw(d, new V(x, 0, z).applyQuaternion(d.q).add(d.base).addScaledVector(axis, a), true)
      } else draw(d, new V(a, 0, b).applyQuaternion(d.q).add(d.base), true)
    } else if (ed.tool === 'Move')
      modify(
        d,
        0,
        (lock || d.direction) && b === undefined
          ? (lock ?? d.direction!).clone().multiplyScalar(a)
          : new V(a, h ?? 0, b ?? 0),
        true,
      )
    else if (d.original.length) modify(d, a, new V(), true)
  }
  ed.applyMeasurement = (raw) => {
    try {
      const repeat = raw.trim().match(/^([x*/])(\d+)$/i)
      if (ed.tool === 'Move' && lastCopy && repeat && lastCopy.revision === ed.revision) {
        const count = Number(repeat[2]),
          copy = lastCopy
        if (!count || count > 200) throw Error('Use a count between 1 and 200')
        const delta = copy.delta.clone()
        if (repeat[1] === '/') delta.divideScalar(count)
        ed.edit(() => {
          ed.history.doc = JSON.parse(copy.before)
          ed.ids = copy.ids
          ed.duplicate(count, delta)
        })
        lastCopy = { ...copy, revision: ed.revision }
        return
      }
      if (ed.nav === 'Look Around' || ed.nav === 'Walk') {
        const height = lengthInMeters(raw)
        if (height < 0) throw Error('Use a positive camera height')
        v.history.push(v.state())
        const delta = height - ed.eyeHeight
        v.camera.position.y += delta
        v.controls.target.y += delta
        ed.eyeHeight = height
        v.controls.update()
        v.render()
        measure.value = height + ' m'
      } else if (draft) exact(draft, raw)
      else if (ed.tool === 'Offset' && ed.selected.length === 1)
        void applyOffset(ed, ed.selected[0], lengthInMeters(raw))
      else if (last) last(raw)
      else if (ed.tool === 'Select' && ed.selected.length === 1) {
        const [w, d, h] = raw.split(',').map(lengthInMeters)
        ed.edit(() => {
          const p = ed.selected[0]
          if (d === undefined) p.h = w
          else {
            p.w = w
            p.d = d
            p.h = h ?? p.h
          }
        })
      } else notice('Start a tool or select a part before entering dimensions')
    } catch (error) {
      notice(error)
    }
  }
  let cachedPart: Part | undefined,
    cachedRevision = -1,
    cachedSeams: Seam[] = []
  function seamAt(e: PointerEvent, p?: Part) {
    if (!p || e.altKey) return
    if (cachedRevision !== ed.revision || cachedPart !== p) {
      cachedSeams = sharedEdges(ed.visible, p)
      cachedRevision = ed.revision
      cachedPart = p
    }
    const cursor = new T.Vector2(e.offsetX, e.offsetY)
    let best: Seam | undefined,
      distance = 8
    for (const seam of cachedSeams) {
      const a = v.screen(seam.a),
        delta = v.screen(seam.b).sub(a)
      const t = T.MathUtils.clamp(cursor.clone().sub(a).dot(delta) / (delta.lengthSq() || 1), 0, 1)
      const d = cursor.distanceTo(a.addScaledVector(delta, t))
      if (d < distance) {
        best = seam
        distance = d
      }
    }
    return best
  }
  function previewErase(e: PointerEvent) {
    const hit = v.pointer(e)
    const id = hit?.object.userData.id
    const guide = feature(hit, undefined, true)
    if (guide?.guide !== undefined && !e.altKey) {
      lasso.replaceChildren()
      indicate(guide.point, 'Erase guide')
      tag.textContent = ''
      return
    }
    marker.hidden = true
    const seam = seamAt(
      e,
      ed.doc.parts.find((p) => p.id === id),
    )
    if (!seam) {
      lasso.replaceChildren()
      tag.textContent = ''
      return
    }
    lasso.innerHTML = cachedSeams
      .filter((s) => s.second === seam.second)
      .map((s) => {
        const a = v.screen(s.a),
          b = v.screen(s.b)
        return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#df6b12" stroke-width="4" stroke-linecap="round"/>`
      })
      .join('')
    tag.textContent = 'Merge faces'
    tag.style.left = Math.min(e.offsetX + 16, v.width - 130) + 'px'
    tag.style.top = Math.max(5, e.offsetY - 32) + 'px'
  }
  c.addEventListener('pointerleave', () => {
    if (ed.tool === 'Eraser') clear()
  })
  function start(e: PointerEvent) {
    const hit = v.pointer(e),
      p = ed.doc.parts.find((p) => p.id === hit?.object.userData.id)
    if (ed.tool === 'Select') {
      if (e.ctrlKey || e.metaKey) {
        if (p && ed.ids.includes(p.id) === e.shiftKey) ed.select(p, true, e.altKey)
      } else ed.select(p, e.shiftKey, e.altKey)
      return
    }
    if (ed.tool === 'Text') {
      const a = point(hit)
      if (!a || !ed.caption) return
      const start = anchor(a, p)
      const xy = v.screen(a)
      v.showAnnotations = true
      ed.edit(() => {
        ;(ed.doc.dimensions ??= []).push({
          start,
          end: structuredClone(start),
          unit: 'm',
          caption: ed.caption,
          dx: xy.x > v.width * 0.6 ? -65 : 65,
          offset: xy.y < 100 ? 60 : -60,
        })
      })
      ed.setTool('Select')
      return
    }
    if (ed.tool === 'Eraser' && !e.altKey) {
      const index = feature(hit, undefined, true)?.guide
      if (index !== undefined) {
        ed.edit(() => ed.doc.guides?.splice(index, 1))
        return
      }
    }
    if (!drawing() && !p && !(ed.tool === 'Move' && ed.ids.length)) {
      notice('Click a visible object')
      return
    }
    if (ed.tool === 'Interact') {
      if (!p?.travel) {
        notice('Select this part and use Tools → Set travel first')
        return
      }
      ed.edit(() => {
        const delta = new V(...p.travel!)
        place(p, position(p).add(delta))
        p.travel = delta.negate().toArray()
      })
      return
    }
    if (ed.tool === 'Sculpt') {
      const { radius, rise, stamp } = ed.brush
      ed.edit(() => sculpt(p!, hit!.point, radius, e.shiftKey && !stamp ? -rise : rise, stamp))
      return
    }
    if (ed.tool === 'Tag') {
      ed.edit(() => {
        p!.layer = ed.layer
      })
      return
    }
    if (ed.tool === 'Eraser') {
      const seam = seamAt(e, p)
      if (seam) {
        ed.edit(() => {
          ed.ids = dissolve(ed.doc, [seam.first, seam.second])
        })
        return
      }
      ed.select(p, false, e.altKey)
      ed.edit(() => ed.remove())
      return
    }
    if (ed.tool === 'Paint') {
      if (e.altKey) {
        ed.finish = p!.faceFinishes?.[hit?.faceIndex ?? -1] ?? p!.finish
        ed.refresh()
        return
      }
      if (!e.shiftKey && hit?.faceIndex != null) {
        ed.edit(() => paintFace(p!, hit.faceIndex!, ed.finish))
      } else {
        if (!ed.ids.includes(p!.id)) ed.select(p)
        ed.edit(() =>
          ed.selected.forEach((part) => {
            part.finish = ed.finish
            delete part.faceFinishes
          }),
        )
      }
      return
    }
    if (ed.tool === 'Offset' && hit && p) {
      if (p.h && Math.abs(normalOf(hit).dot(up.clone().applyQuaternion(orient(p)))) < 0.999)
        throw Error('Pick the top of a profile')
      const handle = offsetHandle(p, hit.point)
      ed.select(p, false, true)
      draft = {
        ...handle,
        normal: handle.plane.normal,
        q: orient(p),
        points: [],
        px: e.offsetX,
        py: e.offsetY,
        before: ed.snapshot(),
        original: [],
      }
      return
    }
    const base = point(hit)
    if (!base) return
    const normal = workNormal(hit)
    if (ed.tool === 'Push/Pull' && normal.dot(v.ray.ray.direction) > 0) normal.negate()
    const q = new T.Quaternion().setFromUnitVectors(up, normal)
    if (normal.y > 0.99999) q.multiply(v.axes.quaternion)
    if (!drawing() && p) {
      if (ed.tool === 'Push/Pull') {
        if (!p.h && p.kind !== 'mesh') normal.copy(up).applyQuaternion(orient(p))
        if (p.kind !== 'mesh') resizeFace({ ...p }, normal, 0)
        ed.select(p, false, true)
      } else if (!ed.ids.includes(p.id) && !(ed.tool === 'Move' && ed.ids.length)) ed.select(p)
    }
    let support: number | undefined
    if (ed.tool === 'Push/Pull' && p && !p.h && hit) {
      const underneath = v.ray
        .intersectObjects(v.models.children, false)
        .find(
          (h) =>
            h.object !== hit.object &&
            !h.object.userData.flat &&
            h.face &&
            Math.abs(h.distance - hit.distance) < 0.00002 &&
            normalOf(h).dot(normal) > 0.999,
        )
      support = underneath?.object.userData.id
    }
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(drawing() ? normal : up, base)
    draft = {
      base,
      tapeEdge: ed.tool === 'Measure' ? snap?.edge : undefined,
      markStart: ed.tool === 'Dimension' ? anchor(base, snap?.part ?? p) : undefined,
      normal,
      plane,
      q,
      support,
      centered: ed.tool === 'Rectangle' && centered,
      startNormal: normal.clone(),
      face: hit?.faceIndex ?? undefined,
      px: e.offsetX,
      py: e.offsetY,
      points: [[0, 0]],
      before: ed.snapshot(),
      original: drawing() ? [] : ed.selected.map((p) => ({ ...p })),
    }
    if (lock && drawing()) constrain(draft, lock)
  }
  function advance(e: PointerEvent, commit: boolean) {
    const d = draft!
    const hit = v.pointer(e)
    if (ed.tool === 'Offset') {
      const point = v.ray.ray.intersectPlane(d.plane, new V())
      if (!point) return
      const value = ed.grid(point.sub(d.base).dot(d.direction!))
      const p = ed.selected[0]
      if (!p) return
      if (commit) {
        if (!value) throw Error('Move the pointer away from the starting edge')
        reset()
        void applyOffset(ed, p, value)
        return
      }
      if (d.offset === value) return
      d.offset = value
      measure.value = value + ' m'
      const token = ++offsetToken
      if (preview) {
        release(preview)
        preview = undefined
        v.render()
      }
      if (value)
        void offsetProfile(p, value)
          .then((specs) => {
            if (token !== offsetToken || draft !== d) return
            const lines = new T.Group()
            for (const spec of specs) {
              const obj = makeObject({
                ...p,
                holes: undefined,
                faceFinishes: undefined,
                angle: 0,
                h: 0,
                ...spec,
              })
              const edges = new T.LineSegments(
                new T.EdgesGeometry(obj.geometry),
                new T.LineBasicMaterial({ color: 0xe4660a, depthTest: false, transparent: true }),
              )
              edges.position.copy(obj.position)
              edges.quaternion.copy(obj.quaternion)
              edges.renderOrder = 11
              lines.add(edges)
              release(obj)
            }
            preview = lines
            v.guides.add(lines)
            v.render()
          })
          .catch(() => {
            if (token === offsetToken) tag.textContent = 'Offset too large'
          })
      return
    }
    if (ed.tool === 'Dimension') {
      v.showAnnotations = true
      if (d.markEnd && v.pending) {
        const a = v.screen(d.base),
          b = v.screen(d.markEnd)
        const distance = new T.Vector2(e.offsetX, e.offsetY).sub(a).dot(perpendicular(a, b))
        const mark = v.pending
        mark.offset = Math.min(4096, Math.max(-4096, Math.round(distance)))
        marker.hidden = true
        if (commit) {
          reset()
          ed.edit(() => {
            ;(ed.doc.dimensions ??= []).push(mark)
          })
        }
      } else {
        const end = point(hit)
        if (!end) return
        const length = d.base.distanceTo(end)
        if (length < 0.00001 || v.screen(d.base).distanceTo(v.screen(end)) < 2) {
          v.pending = undefined
          if (commit) notice('Choose a different endpoint')
        } else {
          measure.value = formatDistance(length, 'm')
          v.pending = {
            start: d.markStart!,
            end: anchor(
              end,
              snap?.part ?? ed.doc.parts.find((p) => p.id === hit?.object.userData.id),
            ),
            offset: 0,
            unit: 'm',
          }
          if (commit) {
            d.markEnd = end
            notice('Click to place the dimension line')
          }
        }
      }
      v.render()
      return
    }
    if (drawing()) {
      let end = point(
        hit,
        ed.tool === 'Measure' && (ed.tapeMode !== 0 || !d.tapeEdge) ? undefined : d.plane,
      )
      if (lock && ed.tool === 'Line') {
        const start = segmentStart(d)
        const distance =
          axisDistance(v.ray.ray, start, lock) ?? (v.screen(start).y - e.offsetY) / v.scale
        const amount = snap ? snap.point.clone().sub(start).dot(lock) : ed.grid(distance)
        end = start.clone().addScaledVector(lock, amount)
        indicate(end, axisName(lock) + ' axis')
        tracking.innerHTML = trace(start, end, true)
      } else if (end && ed.tool === 'Line') align(d, end, e)
      if (end && ed.tool === 'Line') {
        const [x, z] = d.points.at(-1)!
        const direction = end.clone().sub(new V(x, 0, z).applyQuaternion(d.q).add(d.base))
        if (direction.lengthSq() > 1e-10) d.direction = direction.normalize()
      }
      if (end) draw(d, end, commit)
    } else {
      const dx = e.offsetX - d.px,
        dy = e.offsetY - d.py
      const delta = new V()
      let amount = 0
      if (ed.tool === 'Move') {
        const end = v.ray.ray.intersectPlane(d.plane, new V())
        const target = ed.snapping ? feature(hit) : undefined
        marker.hidden = true
        tracking.replaceChildren()
        if (lock) {
          const value = target
            ? target.point.clone().sub(d.base).dot(lock)
            : ed.grid(axisDistance(v.ray.ray, d.base, lock) ?? -dy / v.scale)
          delta.copy(lock).multiplyScalar(value)
          const dest = d.base.clone().add(delta)
          if (target) tracking.innerHTML = trace(target.point, dest, true)
          indicate(dest, axisName(lock) + ' axis')
        } else if (target && !e.shiftKey) {
          delta.copy(target.point).sub(d.base)
          indicate(target.point, target.kind)
        } else if (e.shiftKey) delta.y = ed.grid(-dy / v.scale)
        else if (end) {
          delta.copy(end).sub(d.base)
          delta.set(ed.grid(delta.x), 0, ed.grid(delta.z))
        }
        if (delta.lengthSq() > 1e-12) d.direction = delta.clone().normalize()
      } else if (ed.tool === 'Push/Pull') {
        const axis = v.screen(d.base.clone().add(d.normal)).sub(v.screen(d.base))
        const distance = axisDistance(v.ray.ray, d.base, d.normal)
        amount = ed.grid(
          axis.length() < v.scale * 0.12 || distance === undefined ? -dy / v.scale : distance,
        )
      } else if (ed.tool === 'Rotate')
        amount = Math.round(dx / (e.shiftKey ? 1 : 5)) * (e.shiftKey ? 1 : 5)
      else amount = Math.max(0.01, Math.round((1 + dx / 140) * 100) / 100)
      modify(d, amount, delta, commit)
    }
    if (commit && !draft && !lastCopy && ed.tool !== 'Line' && ed.tool !== 'Measure') {
      const tool = ed.tool
      const ids = ed.ids.join(',')
      last = (raw) => {
        if (tool === ed.tool && ids === ed.ids.join(',')) exact(d, raw, true)
      }
    }
  }
  c.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || ['Orbit', 'Pan', 'Zoom'].includes(ed.tool)) return
    c.setPointerCapture(e.pointerId)
    down = e
    last = undefined
    lastCopy = undefined
    try {
      if (draft) {
        if (
          ed.tool === 'Push/Pull' &&
          lastPull &&
          previousStart &&
          e.timeStamp - previousStart.timeStamp < 450 &&
          Math.hypot(e.clientX - previousStart.clientX, e.clientY - previousStart.clientY) < 4
        ) {
          modify(draft, lastPull, new V(), true)
          previousStart = undefined
          return
        }
        advance(e, true)
        down = undefined
        return
      }
      if (ed.tool === 'Lasso') {
        stroke = [[e.offsetX, e.offsetY]]
        return
      }
      previousStart = e
      if (ed.tool !== 'Select') start(e)
    } catch (err) {
      ed.cancel()
      notice(err)
    }
  })
  c.addEventListener('pointermove', (e) => {
    if (e.buttons & 6 || document.activeElement === measure) return
    try {
      if (draft) {
        advance(e, false)
        tag.textContent = measure.value
        tag.style.left = Math.min(e.offsetX + 16, v.width - 130) + 'px'
        tag.style.top = Math.max(5, e.offsetY - 32) + 'px'
      } else if (down && ed.tool === 'Lasso') {
        if (stroke.length < 2000) stroke.push([e.offsetX, e.offsetY])
        lasso.innerHTML = `<polygon stroke="#b65a08" stroke-dasharray="5 3" fill="#ffb94833" points="${stroke.map((p) => p.join(',')).join(' ')}"/>`
      } else if (ed.tool === 'Eraser') previewErase(e)
      else if (drawing() || ed.tool === 'Move') point(v.pointer(e))
      else if (down && ed.tool === 'Select') {
        const x = down.offsetX,
          y = down.offsetY
        marquee.classList.toggle('crossing', e.offsetX < down.offsetX)
        Object.assign(marquee.style, {
          display: 'block',
          left: Math.min(x, e.offsetX) + 'px',
          top: Math.min(y, e.offsetY) + 'px',
          width: Math.abs(x - e.offsetX) + 'px',
          height: Math.abs(y - e.offsetY) + 'px',
        })
      }
    } catch (error) {
      ed.cancel()
      notice(error)
    }
  })
  c.addEventListener('pointerup', (e) => {
    if (!down || e.button !== 0) return
    const drag =
      (ed.tool === 'Lasso' && stroke.length >= 3) ||
      Math.hypot(e.offsetX - down.offsetX, e.offsetY - down.offsetY) > 5
    try {
      if (ed.tool === 'Select' || ed.tool === 'Lasso') {
        if (drag) {
          const bounds = new T.Box2().setFromPoints([
            new T.Vector2(down.offsetX, down.offsetY),
            new T.Vector2(e.offsetX, e.offsetY),
          ])
          const ids: number[] = []
          for (const [id, o] of v.objects) {
            const center = v.screen(new T.Box3().setFromObject(o).getCenter(new V()))
            if (
              ed.tool === 'Lasso'
                ? contains(stroke, center.x, center.y)
                : windowPick(o, v.camera, v.width, v.height, bounds, e.offsetX < down.offsetX)
            )
              ids.push(id)
          }
          const picked = new Set(ids)
          const groups = new Set(
            ed.visible
              .filter((p) => picked.has(p.id))
              .map((p) => pathOf(p)[ed.scope.length])
              .filter(Boolean),
          )
          if (!e.altKey && groups.size)
            for (const p of ed.visible) {
              if (groups.has(pathOf(p)[ed.scope.length])) picked.add(p.id)
            }
          if (e.ctrlKey || e.metaKey || e.shiftKey) {
            const existing = new Set(ed.ids)
            for (const id of picked) {
              if (e.shiftKey && (e.ctrlKey || e.metaKey || existing.has(id))) existing.delete(id)
              else existing.add(id)
            }
            ed.ids = [...existing]
          } else ed.ids = [...picked]
          ed.update()
        } else if (ed.tool === 'Select') start(e)
        clear()
      } else if (draft && (drag || ed.tool === 'Freehand')) advance(e, true)
    } catch (err) {
      ed.cancel()
      notice(err)
    }
    down = undefined
  })
  c.addEventListener('dblclick', (e) => {
    if (!ed.nav && ed.tool === 'Orbit') v.centerAt(e)
    if (!ed.nav && ed.tool === 'Select' && e.button === 0 && ed.editableGroup !== undefined)
      ed.enterGroup()
  })
  c.addEventListener('pointercancel', () => ed.cancel())
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift' && held) {
      held = undefined
      updateConstraint()
    }
  })
  window.addEventListener('keydown', (e) => {
    if (
      document.querySelector('dialog[open]') ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.repeat
    )
      return
    if (ed.tool === 'Line' && draft) {
      if (e.key === 'Alt') {
        e.preventDefault()
        inferenceMode = (inferenceMode + 1) % 3
        held = current = undefined
        updateConstraint()
        return
      }
      if (e.key === 'Shift' && !lock && draft.direction) {
        held = current ?? { direction: draft.direction.clone(), kind: 'Through point' }
        updateConstraint()
      }
      if (e.key === 'ArrowDown' && !lock && (held || current?.reference)) {
        held = held ? undefined : current
        updateConstraint()
        e.preventDefault()
        return
      }
    }
    if (e.altKey) return
    if (e.key === 'Control' && ed.tool === 'Measure') {
      ed.tapeMode = (ed.tapeMode + 1) % 3
      if (ed.tapeMode === 2) v.pendingGuide = undefined
      v.render()
      ed.refresh()
    }
    if (e.key === 'Control' && ed.tool === 'Move') {
      copying = !copying
      updateConstraint()
    }
    if (e.key === 'Control' && ed.tool === 'Rectangle') {
      centered = !centered
      if (draft) draft.centered = centered
      updateConstraint()
    }
    if (
      e.key.startsWith('Arrow') &&
      (drawing() || ed.tool === 'Move') &&
      ed.tool !== 'Measure' &&
      ed.tool !== 'Dimension'
    ) {
      e.preventDefault()
      let next =
        e.key === 'ArrowRight'
          ? new V(1, 0, 0)
          : e.key === 'ArrowLeft'
            ? new V(0, 0, 1)
            : e.key === 'ArrowUp'
              ? up.clone()
              : undefined
      if (next) next.applyQuaternion(v.axes.quaternion)
      if (next && lock?.equals(next)) next = undefined
      if (draft && drawing() && constrain(draft, next) === false) {
        notice('The line must stay in the current sketch plane')
        return
      }
      held = undefined
      lock = next
      updateConstraint()
      return
    }
    if (
      e.key === 'Enter' &&
      document.activeElement === document.body &&
      draft &&
      ed.tool === 'Line' &&
      draft.points.length > 1
    )
      create(shape(draft, 0, 0, true))
  })
}
