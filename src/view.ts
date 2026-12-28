import { dimensionSvg } from './dimensions'
import { guideSvg } from './guides'
import type { Dimension, Guide } from './model'
import { inside } from './groups'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { geometry, orient, position, up } from './geometry'
import { surface } from './finishes'
import { glass, type Part, type Project } from './model'

const V = T.Vector3
import {
  directions,
  views,
  FrustumFit,
  tangent,
  type Projection,
  type CameraState,
  ViewHistory,
} from './camera'
export { views }
type Renderable = T.Mesh | T.Line
export function release(object: T.Object3D) {
  object.removeFromParent()
  object.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line) {
      o.geometry.dispose()
      for (const mat of [o.material].flat()) mat.dispose()
    }
  })
}
function materialsFor(g: T.BufferGeometry, p: Part) {
  if (!p.faceFinishes) return surface(p.finish, p.kind === 'bush')
  const colors = new Map<string, number>()
  g.clearGroups()
  const count = g.index?.count ?? g.getAttribute('position').count
  for (let start = 0; start < count; start += 3) {
    const color = p.faceFinishes[start / 3] ?? p.finish
    if (!colors.has(color)) colors.set(color, colors.size)
    const index = colors.get(color)!
    const last = g.groups.at(-1)
    if (last && last.materialIndex === index) last.count += 3
    else g.addGroup(start, 3, index)
  }
  return Array.from(colors.keys(), (c) => surface(c, p.kind === 'bush'))
}
export function makeObject(p: Part): Renderable {
  const g = geometry(p)
  const obj =
    p.kind === 'line'
      ? new T.Line(g, new T.LineBasicMaterial({ color: p.finish }))
      : new T.Mesh(g, materialsFor(g, p))
  obj.userData.id = p.id
  obj.userData.flat = !p.h && p.kind !== 'line'
  obj.name = p.name
  obj.position.copy(position(p))
  obj.quaternion.copy(orient(p))
  obj.castShadow = p.finish !== glass
  obj.receiveShadow = true
  return obj
}
export class View {
  scene = new T.Scene()
  models = new T.Group()
  guides = new T.Group()
  axes = new T.Group()
  grid = new T.Group()
  sun = new T.DirectionalLight(0xfff6e6, 2.06)
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  canvas = this.renderer.domElement
  backEdges = false
  fov = 35
  shift = 0
  history = new ViewHistory()
  camera: T.OrthographicCamera | T.PerspectiveCamera = new T.PerspectiveCamera(
    this.fov,
    1,
    0.001,
    20000,
  )
  controls: OrbitControls
  ray = new T.Raycaster()
  objects = new Map<number, Renderable>()
  private signatures = new Map<number, string>()
  private frame = 0
  private floor = new T.Mesh(
    new T.PlaneGeometry(500, 500),
    new T.ShadowMaterial({ color: 0x455062, opacity: 0.21, depthWrite: false }),
  )
  scope: number[] = []
  dimensions = false
  showGuides = true
  pendingGuide?: Guide
  private construction = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  private lines: Guide[] = []
  showAnnotations = true
  pending?: Dimension
  private marks: Dimension[] = []
  private visibleParts = new Map<number, Part>()
  private selected: Part[] = []
  private labels = document.createElement('div')
  edges = true
  style = 'Shaded'
  section?: T.Plane
  constructor(
    public host: HTMLElement,
    public cube: HTMLElement,
  ) {
    this.construction.id = 'construction'
    host.append(this.canvas, this.construction, this.labels)
    this.labels.id = 'dimensions'
    this.canvas.setAttribute('aria-label', '3D modeling viewport')
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.sun.position.set(-9, 16, 9)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.normalBias = 0.017
    this.sun.shadow.bias = -0.00015
    this.sun.shadow.radius = 3
    this.floor.rotation.x = -Math.PI / 2
    this.floor.position.y = -0.006
    this.floor.receiveShadow = true
    this.scene.add(
      this.models,
      this.guides,
      this.sun,
      this.sun.target,
      new T.HemisphereLight(0xf8faff, 0xe2ded6, 1.91),
      this.axes,
      this.grid,
      this.floor,
    )
    // A derivative-filtered grid fades before the horizon instead of
    // aliasing into a solid band when viewed at a shallow angle.
    const plane = new T.Mesh(
      new T.PlaneGeometry(2000, 2000, 80, 80),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        vertexShader: `varying vec2 uvWorld;
        void main(){
          uvWorld=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
        fragmentShader: `varying vec2 uvWorld;
        float gridStroke(vec2 p){
          vec2 stepSize=max(fwidth(p),vec2(0.00001));
          vec2 dist=abs(fract(p-0.5)-0.5)/stepSize;
          vec2 a=(1.-smoothstep(vec2(0.),vec2(1.),dist))*(1.-smoothstep(vec2(.035),vec2(.32),stepSize));
          return max(a.x,a.y);
        }
        void main(){
          float alpha=.155*gridStroke(uvWorld)+.095*gridStroke(uvWorld/5.);
          gl_FragColor=vec4(0.48,0.46,0.38,alpha);
        }`,
      }),
    )
    plane.rotation.x = -Math.PI / 2
    this.grid.add(plane)
    for (const [v, color] of [
      [new V(1, 0, 0), 0xe47068],
      [new V(0, 0, -1), 0x62ad7c],
      [up, 0xab7b39],
    ] as const) {
      for (const sign of [1, -1]) {
        const g = new T.BufferGeometry().setFromPoints([
          new V(),
          v.clone().multiplyScalar(sign * 500),
        ])
        const mat =
          sign < 0
            ? new T.LineDashedMaterial({ color, dashSize: 0.25, gapSize: 0.16 })
            : new T.LineBasicMaterial({ color })
        mat.transparent = true
        mat.opacity = 0.82
        this.axes.add(new T.Line(g, mat).computeLineDistances())
      }
    }
    this.camera.position.fromArray(directions.Home).setLength(40)
    this.controls = new OrbitControls(this.camera, this.canvas)
    this.controls.mouseButtons = { LEFT: null, MIDDLE: T.MOUSE.ROTATE, RIGHT: T.MOUSE.PAN }
    this.controls.zoomToCursor = true
    this.controls.minZoom = 0.001
    this.controls.maxZoom = 1000
    this.controls.rotateSpeed = 0.64
    let lastMiddle: PointerEvent | undefined, pressed: PointerEvent | undefined
    this.canvas.addEventListener('pointerdown', (e) => {
      pressed = e.button === 1 ? e : undefined
    })
    this.canvas.addEventListener('pointerup', (e) => {
      if (
        e.button !== 1 ||
        !pressed ||
        Math.hypot(e.clientX - pressed.clientX, e.clientY - pressed.clientY) > 4
      )
        return
      if (
        lastMiddle &&
        e.timeStamp - lastMiddle.timeStamp < 420 &&
        Math.hypot(e.clientX - lastMiddle.clientX, e.clientY - lastMiddle.clientY) < 6
      ) {
        this.centerAt(e)
        lastMiddle = undefined
      } else lastMiddle = e
    })
    this.controls.minDistance = 0.005
    let before: CameraState | undefined
    let lastWheel = 0
    this.controls.addEventListener('start', () => {
      before = this.state()
    })
    this.controls.addEventListener('end', () => {
      const now = performance.now()
      if (before && JSON.stringify(before) !== JSON.stringify(this.state())) {
        if (!this.wheeling || now - lastWheel > 300) this.history.push(before)
        lastWheel = this.wheeling ? now : 0
      }
      before = undefined
    })
    this.canvas.addEventListener(
      'wheel',
      () => {
        this.wheeling = true
        queueMicrotask(() => (this.wheeling = false))
      },
      { capture: true },
    )
    this.controls.addEventListener('change', this.render)
    this.controls.update()
    this.resize()
    new ResizeObserver(() => this.resize()).observe(host)
  }
  get width() {
    return this.host.clientWidth || 1
  }
  get height() {
    return this.host.clientHeight || 1
  }
  get scale() {
    return this.camera instanceof T.OrthographicCamera
      ? (this.camera.zoom * this.height) / (this.camera.top * 2)
      : this.height /
          (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.controls.getDistance())
  }
  resize() {
    const cam = this.camera
    if (cam instanceof T.OrthographicCamera) {
      cam.right = this.width / 100
      cam.left = -cam.right
      cam.top = this.height / 100
      cam.bottom = -cam.top
    } else {
      cam.aspect = this.width / this.height
      if (this.shift)
        cam.setViewOffset(
          this.width,
          this.height,
          0,
          this.shift * this.height,
          this.width,
          this.height,
        )
      else cam.clearViewOffset()
    }
    cam.updateProjectionMatrix()
    this.renderer.setSize(this.width, this.height)
    this.render()
  }
  private wheeling = false
  get projection(): Projection {
    return this.camera instanceof T.OrthographicCamera
      ? 'Parallel'
      : this.controls.minPolarAngle === Math.PI / 2
        ? 'TwoPoint'
        : 'Perspective'
  }
  state(): CameraState {
    return {
      eye: this.camera.position.toArray(),
      target: this.controls.target.toArray(),
      perspective: this.projection !== 'Parallel',
      twoPoint: this.projection === 'TwoPoint',
      shift: this.shift || undefined,
      zoom: this.camera.zoom,
      fov: this.fov,
    }
  }
  restore(state: CameraState) {
    this.fov = state.fov ?? 35
    this.project(state.twoPoint ? 'TwoPoint' : state.perspective ? 'Perspective' : 'Parallel')
    this.controls.target.fromArray(state.target)
    this.camera.position.fromArray(state.eye)
    if (this.camera instanceof T.PerspectiveCamera) this.camera.fov = this.fov
    this.camera.zoom = state.zoom
    this.shift = state.twoPoint ? (state.shift ?? 0) : 0
    this.resize()
    this.camera.updateProjectionMatrix()
    this.controls.update()
    this.render()
  }
  shiftLens(value: number) {
    if (!Number.isFinite(value) || Math.abs(value) > 1)
      throw Error('Enter a lens shift from −100% to 100%')
    if (this.projection !== 'TwoPoint') this.level()
    this.shift = value
    this.resize()
  }
  // Recenter on the existing subject by shifting the film plane. Near top
  // and bottom views need a fresh elevation because there is no horizon.
  level() {
    if (this.projection === 'TwoPoint') return
    const dir = this.camera.position.clone().sub(this.controls.target)
    const span = Math.hypot(dir.x, dir.z)
    const shift = dir.y / (2 * span * tangent(this.fov))
    const keep = this.projection === 'Perspective' && Math.abs(shift) <= 0.45
    if (keep) this.controls.target.y = this.camera.position.y
    this.project('TwoPoint')
    if (keep) this.shiftLens(shift)
    else this.frameView()
  }
  project(mode: Projection) {
    if (mode !== 'TwoPoint' && this.shift) {
      this.controls.target.y -= (this.shift * this.height) / this.scale
      this.shift = 0
    }
    const enabled = mode !== 'Parallel'
    const scale = this.scale
    const dir = this.camera.position.clone().sub(this.controls.target)
    if (mode === 'TwoPoint') {
      const distance = dir.length()
      dir.y = 0
      if (dir.length() < distance * 0.001) dir.set(0.66, 0, 1)
      dir.setLength(distance)
    }
    this.controls.minPolarAngle = mode === 'TwoPoint' ? Math.PI / 2 : 0
    this.controls.maxPolarAngle = mode === 'TwoPoint' ? Math.PI / 2 : Math.PI
    if (enabled !== this.camera instanceof T.PerspectiveCamera) {
      this.camera = enabled
        ? new T.PerspectiveCamera(this.fov, 1, 0.001, 20000)
        : new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 20000)
      dir.setLength(
        enabled
          ? this.height / (2 * scale * tangent(this.fov))
          : Math.max(40, (2 * this.width) / scale),
      )
      if (!enabled) this.camera.zoom = scale / 50
      this.controls.object = this.camera
    }
    this.camera.position.copy(dir).add(this.controls.target)
    this.resize()
    this.controls.update()
    this.render()
  }
  lens(degrees: number) {
    if (!(degrees >= 5 && degrees <= 120)) throw Error('Enter a field of view from 5° to 120°')
    if (this.projection === 'Parallel') this.project('Perspective')
    this.fov = degrees
    if (this.camera instanceof T.PerspectiveCamera) this.camera.fov = degrees
    this.camera.updateProjectionMatrix()
    this.render()
  }
  zoomRegion(x: number, y: number, w: number, h: number) {
    if (w < 4 || h < 4) return
    this.history.push(this.state())
    const zoom = Math.min(this.width / w, this.height / h)
    const offset = new V(
      (x + w / 2 - this.width / 2) / this.scale,
      (this.height / 2 - y - h / 2 - this.shift * this.height * (1 - 1 / zoom)) / this.scale,
      0,
    ).applyQuaternion(this.camera.quaternion)
    this.controls.target.add(offset)
    this.camera.position.add(offset)
    if (this.camera instanceof T.OrthographicCamera)
      this.camera.zoom = Math.min(1000, this.camera.zoom * zoom)
    else this.camera.position.lerp(this.controls.target, 1 - 1 / zoom)
    this.camera.updateProjectionMatrix()
    this.controls.update()
    this.render()
  }
  frameView(view?: string, ids?: number[], direction?: T.Vector3) {
    if ((view || direction) && this.projection === 'TwoPoint') this.project('Perspective')
    if (this.shift) this.shiftLens(0)
    const target = this.controls.target
    const dir =
      direction?.clone() ??
      (view ? new V().fromArray(directions[view]) : this.camera.position.clone().sub(target))
    const objects = ids?.length ? ids.map((id) => this.objects.get(id)!) : [this.models]
    const b = new T.Box3()
    objects.forEach((o) => b.expandByObject(o, true))
    if (b.isEmpty()) b.set(new V(-5, 0, -5), new V(5, 3, 5))
    b.getCenter(target)
    const size = b.getSize(new V()).length() || 1
    this.camera.position.copy(dir.setLength(size * 2)).add(target)
    this.controls.update()
    const projected = new T.Box3()
    this.camera.updateMatrixWorld()
    const inv = this.camera.matrixWorldInverse
    const fit = new FrustumFit(this.width, this.height, this.fov)
    const depth = this.controls.getDistance()
    for (const o of objects)
      o.traverse((mesh) => {
        if (!(mesh instanceof T.Mesh || mesh instanceof T.Line) || !mesh.userData.id) return
        const matrix = new T.Matrix4().multiplyMatrices(inv, mesh.matrixWorld)
        const attr = mesh.geometry.getAttribute('position')
        const v = new V()
        for (let i = 0; i < attr.count; i++) {
          v.fromBufferAttribute(attr, i).applyMatrix4(matrix)
          v.z += depth
          projected.expandByPoint(v)
          fit.include(v)
        }
      })
    if (projected.isEmpty()) {
      projected.copy(b).applyMatrix4(inv)
      projected.min.z += depth
      projected.max.z += depth
      fit.include(new V(projected.min.x, projected.min.y, projected.max.z))
      fit.include(projected.max)
    }
    const center = projected.getCenter(new V())
    const ext = projected.getSize(new V())
    const k = Math.min(
      (this.width * 0.83) / Math.max(0.01, ext.x),
      ((this.height - 65) * 0.8) / Math.max(0.01, ext.y),
    )
    const solution = fit.solve()
    if (this.camera instanceof T.PerspectiveCamera) {
      center.x = solution.x
      center.y = solution.y
    }
    const offset = new V(center.x, center.y, 0).applyQuaternion(this.camera.quaternion)
    target.add(offset)
    if (this.camera instanceof T.OrthographicCamera) this.camera.zoom = k / 50
    this.camera.position
      .copy(
        dir.setLength(
          this.camera instanceof T.OrthographicCamera ? Math.max(40, size * 2) : solution.distance,
        ),
      )
      .add(target)
    this.camera.far = Math.max(20000, 10 * size)
    this.camera.near = Math.max(0.0001, Math.min(0.01, size * 0.00005))
    this.camera.updateProjectionMatrix()
    this.controls.update()
    this.render()
  }
  sync(doc: Project, selected: number[]) {
    this.axes.position.fromArray(doc.axes?.origin ?? [0, 0, 0])
    this.axes.rotation.y = ((doc.axes?.angle ?? 0) * Math.PI) / 180
    this.grid.position.copy(this.axes.position)
    this.grid.quaternion.copy(this.axes.quaternion)
    this.selected = doc.parts.filter((p) => selected.includes(p.id))
    const visible = new Set(doc.layers.filter((l) => !l.hidden).map((l) => l.name))
    this.lines = doc.guides ?? []
    this.marks = doc.dimensions ?? []
    this.visibleParts.clear()
    const seen = new Set<number>()
    for (const p of doc.parts) {
      if (!visible.has(p.layer) || !inside(p, this.scope)) continue
      this.visibleParts.set(p.id, p)
      seen.add(p.id)
      const active = selected.includes(p.id)
      const sig = JSON.stringify([p, active, this.edges, this.style, this.backEdges])
      if (this.signatures.get(p.id) === sig) continue
      const prev = this.objects.get(p.id)
      if (prev) release(prev)
      const obj = makeObject(p)
      if (obj instanceof T.Mesh) {
        for (const mat of [obj.material].flat() as T.MeshStandardMaterial[]) {
          if (this.style === 'Monochrome') {
            mat.map = null
            mat.color.set(0xfafafa)
          }
          if (this.style === 'X-ray') {
            mat.transparent = true
            mat.opacity = 0.17
            mat.depthWrite = false
          }
          if (active) mat.emissive.setHex(0x693609)
          if (obj.userData.flat) {
            mat.polygonOffsetFactor = -1
            mat.polygonOffsetUnits = -1
          }
        }
        if (active || (p.kind !== 'bush' && this.edges)) {
          const line = new T.LineSegments(
            new T.EdgesGeometry(obj.geometry, p.terrain ? 0 : 20),
            new T.LineBasicMaterial({
              color: active ? 0xe37c09 : 0x28323b,
              transparent: true,
              opacity: active ? 1 : 0.74,
              depthTest: !active,
            }),
          )
          line.renderOrder = active ? 5 : 1
          obj.add(line)
          if (this.backEdges && !active) {
            const behind = new T.LineSegments(
              line.geometry.clone(),
              new T.LineDashedMaterial({
                color: 0x433e37,
                transparent: true,
                opacity: 0.54,
                depthFunc: T.GreaterDepth,
                depthWrite: false,
                dashSize: 0.09,
                gapSize: 0.07,
              }),
            )
            behind.computeLineDistances()
            behind.renderOrder = 2
            obj.add(behind)
          }
        }
      } else if (active) (obj.material as T.LineBasicMaterial).color.set(0xe37c09)
      this.signatures.set(p.id, sig)
      this.objects.set(p.id, obj)
      this.models.add(obj)
    }
    for (const [id, obj] of this.objects)
      if (!seen.has(id)) {
        release(obj)
        this.objects.delete(id)
        this.signatures.delete(id)
      }
    const bounds = new T.Box3().setFromObject(this.models)
    const extent = Math.max(8, bounds.getSize(new V()).length() * 0.61)
    bounds.getCenter(this.sun.target.position)
    this.sun.position.set(-0.9, 1.6, 0.9).multiplyScalar(extent).add(this.sun.target.position)
    const cam = this.sun.shadow.camera
    Object.assign(cam, {
      left: -extent,
      right: extent,
      top: extent,
      bottom: -extent,
      far: extent * 5,
    })
    cam.updateProjectionMatrix()
    this.render(true)
  }
  render = (shadow: unknown = false) => {
    if (shadow === true) this.renderer.shadowMap.needsUpdate = true
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.renderer.clippingPlanes = this.section ? [this.section] : []
      this.renderer.render(this.scene, this.camera)
      this.drawCube()
      this.construction.innerHTML = guideSvg(
        this.showGuides ? this.lines : [],
        this.pendingGuide,
        this.camera,
        this.width,
        this.height,
      )
      this.drawDimensions()
    })
  }
  screen(v: T.Vector3) {
    const p = v.clone().project(this.camera)
    return new T.Vector2(((p.x + 1) * this.width) / 2, ((1 - p.y) * this.height) / 2)
  }
  centerAt(e: MouseEvent) {
    this.history.push(this.state())
    const hit = this.pointer(e)
    const focus = hit?.point ?? this.controls.target
    const forward = this.camera.getWorldDirection(new V())
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(forward, focus)
    const picked = this.ray.ray.intersectPlane(plane, new V())
    this.ray.setFromCamera(new T.Vector2(), this.camera)
    const center = this.ray.ray.intersectPlane(plane, new V())
    if (!picked || !center) return
    const delta = picked.sub(center)
    this.camera.position.add(delta)
    this.controls.target.add(delta)
    this.controls.update()
    this.render()
  }
  pointer(e: MouseEvent) {
    const r = this.canvas.getBoundingClientRect()
    this.ray.params.Line.threshold = 5 / this.scale
    this.ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) * 2) / r.width - 1,
        1 - ((e.clientY - r.top) * 2) / r.height,
      ),
      this.camera,
    )
    const hits = this.ray
      .intersectObjects(this.models.children, false)
      .filter((h) => !this.section || this.section.distanceToPoint(h.point) >= 0)
    // A new profile sits exactly on its supporting plane. Prefer it at equal depth.
    return (
      hits.find((h) => h.object.userData.flat && h.distance <= hits[0].distance + 0.00001) ??
      hits[0]
    )
  }
  async snapshotImage() {
    this.renderer.render(this.scene, this.camera)
    this.drawDimensions()
    const out = document.createElement('canvas')
    out.width = this.canvas.width
    out.height = this.canvas.height
    const ctx = out.getContext('2d')!
    ctx.drawImage(this.canvas, 0, 0)
    const svg = this.labels.querySelector('svg')
    if (svg) {
      const img = new Image()
      img.src =
        'data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(new XMLSerializer().serializeToString(svg))
      await img.decode()
      ctx.drawImage(img, 0, 0, out.width, out.height)
    }
    return new Promise<Blob>((resolve, reject) =>
      out.toBlob((b) => (b ? resolve(b) : reject(Error('Image export failed')))),
    )
  }
  drawDimensions() {
    const render = (m: Dimension, i: number) =>
      dimensionSvg(m, i, this.visibleParts, this.camera, (p) => this.screen(p))
    const svg =
      (this.showAnnotations ? this.marks.map(render).join('') : '') +
      (this.pending ? render(this.pending, -1) : '') +
      this.selectionDimensions()
    this.labels.innerHTML = svg
      ? `<svg width="${this.width}" height="${this.height}">${svg}</svg>`
      : ''
  }
  private selectionDimensions() {
    if (!this.dimensions || !this.selected.length) return ''
    const bounds = new T.Box3()
    for (const p of this.selected) {
      const obj = this.objects.get(p.id)
      if (obj) bounds.expandByObject(obj, true)
    }
    if (bounds.isEmpty()) return ''
    const size = bounds.getSize(new V())
    const corners = Array.from({ length: 8 }, (_, i) =>
      this.screen(
        new V(
          i & 1 ? bounds.max.x : bounds.min.x,
          i & 2 ? bounds.max.y : bounds.min.y,
          i & 4 ? bounds.max.z : bounds.min.z,
        ),
      ),
    )
    const center = this.screen(bounds.getCenter(new V()))
    let svg = ''
    for (let axis = 0; axis < 3; axis++) {
      const bit = 1 << axis
      const length = size.getComponent(axis)
      const dir = corners[bit].clone().sub(corners[0])
      if (dir.length() < 32) continue
      const out = new T.Vector2(-dir.y, dir.x).normalize()
      const start = corners.reduce((a, b) =>
        b.clone().sub(center).dot(out) > a.clone().sub(center).dot(out) ? b : a,
      )
      const i = corners.indexOf(start) & ~bit
      const a = corners[i],
        b = corners[i + bit]
      const x = a.clone().addScaledVector(out, 25),
        y = b.clone().addScaledVector(out, 25)
      const mid = x.clone().lerp(y, 0.5)
      const text = Math.round(length * 10000) / 10000 + ' m'
      const w = text.length * 7.8 + 12
      svg += `<path stroke="#b65a08" fill="none" d="M${a.x} ${a.y}L${x.x} ${x.y}L${y.x} ${y.y}L${b.x} ${b.y}"/><rect x="${mid.x - w / 2}" y="${mid.y - 11}" width="${w}" height="22" fill="#753b0c" rx="4"/><text fill="white" font-size="12" font-weight="550" text-anchor="middle" x="${mid.x}" y="${mid.y + 4}">${text}</text>`
    }
    return svg
  }
  drawCube() {
    const q = this.camera.quaternion.clone().invert()
    const project = (v: T.Vector3) => {
      const p = v.clone().applyQuaternion(q)
      return [56 + p.x * 27, 55 - p.y * 27]
    }
    const dir = new V(0, 0, 1).applyQuaternion(this.camera.quaternion)
    let svg = ''
    for (const name of views.slice(1, 7)) {
      const n = new V().fromArray(directions[name])
      if (n.dot(dir) < 0.005) continue
      const a = Math.abs(n.y) > 0.9 ? new V(1, 0, 0) : up.clone().cross(n)
      const b = n.clone().cross(a)
      const [x, y] = project(n),
        [xx, xy] = project(n.clone().add(a)),
        [yx, yy] = project(n.clone().add(b))
      svg += `<g data-view="${name}" transform="matrix(${(xx - x) / 27} ${(xy - y) / 27} ${(x - yx) / 27} ${(y - yy) / 27} ${x} ${y})"><rect x="-27" y="-27" width="54" height="54" fill="${n.y > 0.9 ? '#fff' : n.z > 0.5 ? '#f4f3ee' : '#d5d4cd'}" stroke="#86867e" stroke-width="1.1"/><text text-anchor="middle" y="4" fill="#49493f" font-size="11" font-weight="650">${name.toUpperCase()}</text></g>`
    }
    const axes = [
      ['X', new V(1, 0, 0), '#b55036'],
      ['Y', new V(0, 0, 1), '#397755'],
      ['Z', new V(0, 1, 0), '#8b6227'],
    ] as const
    const triad = document.getElementById('triad')!
    triad.innerHTML = `<svg width="92" height="92">${axes
      .map(([label, axis, color]) => {
        const p = axis.applyQuaternion(q)
        return `<path d="M46 46 l${p.x * 34} ${-p.y * 34}" stroke="${color}" stroke-width="2"/><text fill="${color}" x="${46 + p.x * 46}" y="${50 - p.y * 46}" text-anchor="middle" font-size="11" font-weight="650">${label}</text>`
      })
      .join('')}<circle cx="46" cy="46" r="3" fill="#46443b"/></svg>`
    this.cube.innerHTML = `<svg viewBox="0 0 112 110">${svg}</svg>`
  }
}
