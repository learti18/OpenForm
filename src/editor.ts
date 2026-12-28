import type { NavigationTool } from './navigation'
import { inside, pathOf, lastGroupId, copyMembership, membership, commonScope } from './groups'
import { desktop, native } from './native'
import {
  History,
  parseProject,
  empty,
  type Part,
  addPart,
  white,
  snap,
  type Project,
} from './model'
import { villa } from './example'
import { View } from './view'
import { combine } from './solids'
import { position, place, up, orient } from './geometry'
import * as T from 'three'
export const $ = <E extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as E
export const storageKey = 'openform.v1.model'
export const tools = [
  'Select',
  'Line',
  'Rectangle',
  'Circle',
  'Push/Pull',
  'Move',
  'Rotate',
  'Scale',
  'Paint',
  'Eraser',
  'Measure',
  'Orbit',
  'Pan',
  'Zoom',
  'Arc',
  'Polygon',
  'Dimension',
  'Freehand',
  'Lasso',
  'Rotated Rectangle',
  'Protractor',
  'Center Arc',
  'Pie',
  'Tag',
  '3-Point Arc',
  'Text',
  'Interact',
  'Sculpt',
  'Offset',
] as const
export type Tool = (typeof tools)[number]
export const keys = [
  'Space',
  'L',
  'R',
  'C',
  'P',
  'M',
  'Q',
  'S',
  'B',
  'E',
  'T',
  'O',
  'H',
  'Z',
  'A',
  'Shift G',
  'D',
  'J',
  'Shift Space',
  'U',
  'V',
  'Shift K',
  'I',
  'Y',
  'N',
  'Shift T',
  'Shift I',
  'Shift B',
  'F',
]
let timer = 0
export function notice(message: unknown) {
  $('notice').textContent = message instanceof Error ? message.message : String(message)
  clearTimeout(timer)
  timer = window.setTimeout(() => ($('notice').textContent = ''), 3600)
}
export const measure = $<HTMLInputElement>('measure')
function initial() {
  if (desktop) return villa()
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) return parseProject(raw)
  } catch {
    notice('Could not restore the last document. Save a file before closing.')
  }
  return villa()
}
export class Editor {
  history = new History(initial())
  view = new View($('viewport'), $('cube'))
  ids: number[] = []
  layer = this.doc.layers[0].name
  finish = white
  tool: Tool = 'Select'
  nav?: NavigationTool
  clearPhoto = () => {}
  stopNavigation = () => {}
  caption = ''
  brush = { radius: 2, rise: 0.5, stamp: false }
  largeTools = (() => {
    try {
      return localStorage.getItem('openform.toolbar') !== 'labels'
    } catch {
      return true
    }
  })()
  tapeMode = 0
  eyeHeight = 1.65
  walkSpeed = 1.5
  setNavigation(mode: NavigationTool) {
    this.setTool('Select')
    this.nav = mode
    if ((mode === 'Walk' || mode === 'Look Around') && this.view.projection !== 'Perspective') {
      this.view.history.push(this.view.state())
      this.view.project('Perspective')
    }
    this.view.canvas.style.cursor =
      mode === 'Zoom Window'
        ? 'zoom-in'
        : mode === 'Walk' || mode === 'Look Around'
          ? 'grab'
          : 'crosshair'
    this.refresh()
  }
  snapping = true
  spacing = 0.1
  saved = true
  refresh = () => {}
  cancel = () => {}
  applyMeasurement = (_raw: string) => {}
  get doc() {
    return this.history.doc
  }
  get selected() {
    const map = new Map(this.doc.parts.map((p) => [p.id, p]))
    return this.ids.map((i) => map.get(i)).filter((p): p is Part => !!p)
  }
  get scope() {
    return this.view.scope
  }
  get editableGroup() {
    return commonScope(this.selected)[this.scope.length]
  }
  enterGroup() {
    const id = this.editableGroup
    if (id === undefined) {
      notice('Select one group to edit')
      return
    }
    this.setTool('Select')
    this.scope.push(id)
    this.ids = []
    this.update()
  }
  exitGroup(level = this.scope.length - 1) {
    if (level < 0 || level >= this.scope.length) return
    this.setTool('Select')
    const prior = this.scope.splice(level)
    this.ids = this.visible.filter((p) => pathOf(p)[level] === prior[0]).map((p) => p.id)
    this.update()
  }
  get visible() {
    return this.doc.parts.filter(
      (p) => inside(p, this.scope) && this.doc.layers.some((l) => l.name === p.layer && !l.hidden),
    )
  }
  grid(n: number) {
    return snap(n, this.snapping ? this.spacing : 0)
  }
  snapshot() {
    return JSON.stringify(this.doc)
  }
  revision = 0
  update() {
    this.revision++
    while (this.scope.length && !this.doc.parts.some((p) => inside(p, this.scope))) this.scope.pop()
    const ids = new Set(this.visible.map((p) => p.id))
    this.ids = this.ids.filter((i) => ids.has(i))
    if (!this.doc.layers.some((l) => l.name === this.layer)) this.layer = this.doc.layers[0].name
    this.view.sync(this.doc, this.ids)
    this.refresh()
  }
  persist() {
    if (desktop) {
      this.saved = false
      const snapshot = this.snapshot()
      native('recover', { data: snapshot })
        .then(() => {
          if (snapshot === this.snapshot()) {
            this.saved = true
            this.refresh()
          }
        })
        .catch(notice)
      return
    }
    try {
      localStorage.setItem(storageKey, this.snapshot())
      this.saved = true
    } catch {
      this.saved = false
      notice('Autosave unavailable. Save an OpenForm file to keep changes.')
    }
  }
  commit(before: string, syncLinks = true) {
    if (syncLinks && this.doc.parts.some((p) => p.component)) {
      const original: Project = JSON.parse(before)
      const old = new Map(original.parts.map((p) => [p.id, p]))
      const changed = new Map<number, Part>()
      for (const part of this.doc.parts) {
        const prev = old.get(part.id)
        if (!part.component || prev?.component !== part.component) continue
        if (
          part.w !== prev.w ||
          part.h !== prev.h ||
          part.d !== prev.d ||
          part.finish !== prev.finish ||
          JSON.stringify(part.faceFinishes) !== JSON.stringify(prev.faceFinishes) ||
          JSON.stringify(part.points) !== JSON.stringify(prev.points) ||
          JSON.stringify(part.holes) !== JSON.stringify(prev.holes) ||
          JSON.stringify(part.triangles) !== JSON.stringify(prev.triangles)
        )
          changed.set(part.component, part)
      }
      for (const p of this.doc.parts) {
        const src = p.component && changed.get(p.component)
        if (src && src.kind === p.kind) {
          const { w, h, d, finish, triangles, points, holes, faceFinishes } = src
          Object.assign(p, { w, h, d, finish, triangles, points, holes, faceFinishes })
        }
      }
    }
    if (syncLinks && this.doc.dimensions?.length) {
      // Topology operations can reuse a removed part's numeric ID. Never silently reattach.
      const next = new Map(this.doc.parts.map((p) => [p.id, p]))
      const original: Project = JSON.parse(before)
      const previous = new Map(original.parts.map((p) => [p.id, p]))
      this.doc.dimensions = this.doc.dimensions.filter((m) =>
        [m.start, m.end].every((a) => {
          if (a.part === undefined) return true
          const p = next.get(a.part),
            old = previous.get(a.part)
          return (
            p &&
            (!old ||
              (p.kind === old.kind &&
                p.points?.length === old.points?.length &&
                p.triangles?.length === old.triangles?.length))
          )
        }),
      )
    }
    try {
      parseProject(this.snapshot())
    } catch {
      this.history.doc = JSON.parse(before)
      this.update()
      throw Error('Change exceeds document limits or has invalid dimensions')
    }
    this.history.record(before)
    this.persist()
    this.update()
  }
  edit(fn: () => void) {
    this.cancel()
    const before = this.snapshot()
    try {
      fn()
      this.commit(before)
    } catch (e) {
      this.history.doc = JSON.parse(before)
      this.update()
      notice(e)
    }
  }
  load(doc: Project) {
    this.clearPhoto()
    this.cancel()
    if (desktop) void native('detach').catch(notice)
    const before = this.snapshot()
    this.scope.length = 0
    this.history.doc = doc
    this.layer = doc.layers[0].name
    this.ids = []
    this.setTool('Select')
    this.view.section = undefined
    this.commit(before, false)
    this.view.history.clear()
    this.view.project('Perspective')
    this.view.lens(35)
    this.view.frameView('Home')
  }
  start(blank = true) {
    this.load(blank ? empty() : villa())
  }
  undo(redo = false) {
    this.cancel()
    this.history.step(redo)
    this.scope.length = 0
    if (desktop) void native('detach').catch(notice)
    this.ids = []
    this.persist()
    this.update()
  }
  select(p?: Part, toggle = false, single = false) {
    const group = p && pathOf(p)[this.scope.length]
    const ids =
      group && !single
        ? this.visible.filter((x) => pathOf(x)[this.scope.length] === group).map((x) => x.id)
        : p
          ? [p.id]
          : []
    if (!toggle) this.ids = ids
    else if (p && this.ids.includes(p.id)) this.ids = this.ids.filter((i) => !ids.includes(i))
    else this.ids = [...new Set([...this.ids, ...ids])]
    this.update()
  }
  setTool(t: Tool) {
    this.stopNavigation()
    this.nav = undefined
    this.cancel()
    this.tool = t
    this.view.controls.mouseButtons.LEFT =
      t === 'Orbit'
        ? T.MOUSE.ROTATE
        : t === 'Pan'
          ? T.MOUSE.PAN
          : t === 'Zoom'
            ? T.MOUSE.DOLLY
            : null
    this.view.canvas.style.cursor =
      t === 'Select'
        ? 'default'
        : t === 'Pan' || t === 'Orbit'
          ? 'grab'
          : t === 'Zoom'
            ? 'zoom-in'
            : 'crosshair'
    this.refresh()
  }
  add(spec: Partial<Part>) {
    this.doc.layers.find((l) => l.name === this.layer)!.hidden = false
    return addPart(this.doc, {
      layer: this.layer,
      finish: this.finish,
      ...spec,
      ...membership(this.scope),
    })
  }
  remove() {
    this.doc.parts = this.doc.parts.filter((p) => !this.ids.includes(p.id))
    this.ids = []
  }
  makeComponent() {
    if (!this.selected.length) throw Error('Select parts to make a component')
    let link = Math.max(0, ...this.doc.parts.map((p) => p.component ?? 0))
    for (const p of this.selected) p.component ??= ++link
  }
  linkedCopy() {
    this.makeComponent()
    this.duplicate()
  }
  duplicate(n = 1, delta = new T.Vector3(0.5, 0, 0.5)) {
    const parts = this.selected
    if (!parts.length) throw Error('Select objects to duplicate')
    if (
      !Number.isInteger(n) ||
      n < 1 ||
      n > 200 ||
      n * parts.length + this.doc.parts.length > 10000
    )
      throw Error('Choose 1–200 copies within the 10,000 part limit')
    this.ids = []
    let group = lastGroupId(this.doc)
    const marks = this.doc.dimensions?.slice() ?? []
    for (let i = 1; i <= n; i++) {
      const groups = new Map<number, number>()
      const remap = new Map<number, number>()
      for (const part of parts) {
        const { id, ...spec } = part
        const p = addPart(this.doc, {
          ...spec,
          ...copyMembership(part, this.scope.length, groups, () => ++group),
        })
        remap.set(id, p.id)
        place(p, position(part).addScaledVector(delta, i))
        this.ids.push(p.id)
      }
      for (const mark of marks) {
        const a = remap.get(mark.start.part ?? -1),
          b = remap.get(mark.end.part ?? -1)
        if (a && b)
          this.doc.dimensions!.push({
            ...mark,
            start: { ...mark.start, part: a },
            end: { ...mark.end, part: b },
          })
      }
    }
  }
  async cut(target: Part, profile: Part, cutter: Part) {
    const before = this.snapshot()
    try {
      const result = await combine([target, cutter], 'subtract')
      if (this.snapshot() !== before) throw Error('Model changed during cut. Try again.')
      this.edit(() => {
        this.doc.parts = this.doc.parts.filter((p) => p.id !== target.id && p.id !== profile.id)
        const p = addPart(this.doc, {
          ...result,
          ...membership(pathOf(target)),
          layer: target.layer,
          finish: target.finish,
          name: target.name,
          id: target.id,
        })
        this.ids = [p.id]
      })
    } catch (e) {
      notice(e)
    }
  }
  async boolean(op: 'add' | 'subtract' | 'intersect' | 'shell' | 'trim' | 'split') {
    this.cancel()
    const before = this.snapshot()
    const parts = this.selected
    try {
      if ((op === 'trim' || op === 'split') && parts.length !== 2)
        throw Error('Select a target first, then one cutter')
      const spec = await combine(parts, op === 'trim' || op === 'split' ? 'subtract' : op)
      const extra =
        op === 'split'
          ? [await combine(parts, 'intersect'), await combine([parts[1], parts[0]], 'subtract')]
          : []
      if (
        before !== this.snapshot() ||
        parts.some((p, i) => this.ids[i] !== p.id) ||
        parts.length !== this.ids.length
      )
        throw Error('Selection changed. Try the operation again.')
      this.edit(() => {
        if (op === 'trim') this.ids = [parts[0].id]
        this.remove()
        this.ids = [
          ...extra.map(
            (piece, i) =>
              addPart(this.doc, {
                ...piece,
                ...membership(commonScope(parts)),
                name: i ? 'Cutter remainder' : 'Shared volume',
                layer: parts[i].layer,
                finish: parts[i].finish,
              }).id,
          ),
          addPart(this.doc, {
            ...spec,
            ...membership(commonScope(parts)),
            layer: parts[0].layer,
            finish: parts[0].finish,
          }).id,
        ]
      })
    } catch (e) {
      notice(e)
    }
  }
}
export function transform(parts: Part[], rotate: number, scale: number, delta = new T.Vector3()) {
  if (!parts.length) return
  const center = new T.Box3().setFromPoints(parts.map(position)).getCenter(new T.Vector3())
  const q = new T.Quaternion().setFromAxisAngle(up, (rotate * Math.PI) / 180)
  for (const p of parts) {
    place(
      p,
      position(p).sub(center).multiplyScalar(scale).applyQuaternion(q).add(center).add(delta),
    )
    if (!p.q) p.angle += rotate
    else if (rotate) {
      p.q = q.clone().multiply(orient(p)).toArray()
      p.angle = 0
    }
    p.w *= scale
    p.h *= scale
    p.d *= scale
  }
}
