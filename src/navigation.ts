import { Vector3, MathUtils, Plane } from 'three'
import { WalkSpace } from './walk'
import { $, type Editor, notice } from './editor'
export const navigationTools = [
  'Zoom Window',
  'Position Camera',
  'Walk',
  'Look Around',
  'Align View',
] as const
export type NavigationTool = (typeof navigationTools)[number]
export function navigation(ed: Editor) {
  const v = ed.view,
    c = v.canvas,
    box = $('marquee')
  const held = new Set<string>()
  let start: PointerEvent | undefined,
    animation = 0,
    last = 0
  let space: WalkSpace | undefined,
    revision = -1
  let origin: Vector3 | undefined, aim: Vector3 | undefined
  let stride = 0,
    turn = 0,
    run = false,
    rise = false,
    pass = false
  const cross = document.createElement('div')
  cross.id = 'walkOrigin'
  cross.hidden = true
  v.host.append(cross)
  const updateModifiers = (e: MouseEvent | KeyboardEvent) => {
    run = e.ctrlKey
    pass = e.altKey
    rise = e.shiftKey
  }
  function surface(e: PointerEvent) {
    return (
      v.pointer(e)?.point ??
      v.ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3())
    )
  }
  const forward = () => v.camera.getWorldDirection(new Vector3())
  function drag(e: PointerEvent) {
    if (!start) return
    const dx = e.offsetX - start.offsetX,
      dy = e.offsetY - start.offsetY
    if (ed.nav === 'Position Camera') {
      const point = surface(e)
      aim = point && Math.hypot(dx, dy) > 5 ? point : undefined
    } else if (ed.nav === 'Walk') {
      updateModifiers(e)
      const strength = (x: number) =>
        Math.sign(x) * MathUtils.clamp((Math.abs(x) - 5) / 115, 0, 1.5)
      stride = strength(-dy)
      turn = strength(dx)
      if (!animation) {
        last = performance.now()
        animation = requestAnimationFrame(tick)
      }
    } else if (ed.nav === 'Zoom Window') {
      box.classList.remove('crossing')
      Object.assign(box.style, {
        display: 'block',

        left: Math.min(e.offsetX, start.offsetX) + 'px',
        top: Math.min(e.offsetY, start.offsetY) + 'px',
        width: Math.abs(dx) + 'px',
        height: Math.abs(dy) + 'px',
      })
    } else {
      const dir = forward(),
        yaw = Math.atan2(dir.x, -dir.z) + dx * 0.004
      const pitch = MathUtils.clamp(Math.asin(dir.y) - dy * 0.004, -1.54, 1.54)
      dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
      const distance = Math.min(5, Math.max(0.5, v.controls.getDistance()))
      v.controls.target.copy(v.camera.position).addScaledVector(dir, distance)
      v.controls.update()
      v.render()
      start = e
    }
  }
  function stop() {
    start = undefined
    origin = aim = undefined
    space = undefined
    run = rise = pass = false
    cross.hidden = true
    stride = turn = 0
    held.clear()
    cancelAnimationFrame(animation)
    animation = 0
    box.style.display = 'none'
  }
  ed.stopNavigation = stop
  function tick(now: number) {
    if (
      (!held.size && !stride && !turn) ||
      ed.nav !== 'Walk' ||
      document.querySelector('dialog[open]')
    ) {
      animation = 0
      return
    }
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now
    if (turn && !rise) {
      const dir = forward().applyAxisAngle(new Vector3(0, 1, 0), -turn * delta * 1.45)
      const distance = v.controls.getDistance()
      v.controls.target.copy(v.camera.position).addScaledVector(dir, distance)
      v.controls.update()
    }
    const f = forward().setY(0).normalize(),
      r = new Vector3(-f.z, 0, f.x)
    const sign = (a: string, b: string) => Number(held.has(a)) - Number(held.has(b))
    const longitudinal = sign('w', 's') + stride
    let step = f
      .multiplyScalar(rise ? 0 : longitudinal)
      .addScaledVector(r, sign('d', 'a') + (rise ? turn : 0))
      .setY(sign('e', 'q') + (rise ? longitudinal : 0))
      .clampLength(0, 1.5)
      .multiplyScalar(delta * ed.walkSpeed * (run ? 3 : 1))
    if (!pass && step.lengthSq()) {
      if (!space || revision !== ed.revision) {
        space = new WalkSpace(v.objects.values())
        revision = ed.revision
      }
      step = space.move(v.camera.position, step, ed.eyeHeight)
    }
    v.camera.position.add(step)
    v.controls.target.add(step)
    v.controls.update()
    v.render()
    animation = requestAnimationFrame(tick)
  }
  c.addEventListener(
    'pointerdown',
    (e) => {
      if (!ed.nav || e.button !== 0) return
      e.stopImmediatePropagation()
      const hit = v.pointer(e)
      if (ed.nav === 'Align View') {
        if (!hit?.face) {
          notice('Pick a flat face')
          return
        }
        const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
        if (n.dot(v.ray.ray.direction) > 0) n.negate()
        v.history.push(v.state())
        v.frameView(undefined, [hit.object.userData.id], n)
        ed.setTool('Select')
        return
      }
      if (ed.nav === 'Position Camera') {
        const point = surface(e)
        if (!point) {
          notice('Pick a floor or surface')
          return
        }
        origin = point.clone()
        aim = undefined
      }
      if (ed.nav === 'Walk') {
        updateModifiers(e)
        cross.style.left = e.offsetX + 'px'
        cross.style.top = e.offsetY + 'px'
        cross.hidden = false
      }
      if (ed.nav !== 'Zoom Window') v.history.push(v.state())
      start = e
      c.setPointerCapture(e.pointerId)
    },
    true,
  )
  c.addEventListener(
    'pointermove',
    (e) => {
      if (!ed.nav || !start) return
      e.stopImmediatePropagation()
      drag(e)
    },
    true,
  )
  c.addEventListener(
    'pointerup',
    (e) => {
      if (!ed.nav || !start || e.button !== 0) return
      e.stopImmediatePropagation()
      if (ed.nav === 'Position Camera' && origin) {
        const eye = origin.clone()
        eye.y += ed.eyeHeight
        const dir = aim ? aim.clone().sub(eye) : forward().setY(0)
        if (Math.hypot(dir.x, dir.z) < 0.001) dir.set(0, 0, -1)
        v.project('Perspective')
        v.camera.position.copy(eye)
        v.controls.target.copy(eye).add(dir.setLength(3))
        v.controls.update()
        v.render()
        ed.setNavigation('Look Around')
      } else if (ed.nav === 'Walk') {
        stride = turn = 0
        cross.hidden = true
      } else if (ed.nav === 'Zoom Window') {
        v.zoomRegion(
          Math.min(e.offsetX, start.offsetX),
          Math.min(e.offsetY, start.offsetY),
          Math.abs(e.offsetX - start.offsetX),
          Math.abs(e.offsetY - start.offsetY),
        )
        ed.setTool('Select')
      }
      start = undefined
    },
    true,
  )
  const aliases: Record<string, string> = {
    ArrowUp: 'w',
    ArrowLeft: 'a',
    ArrowDown: 's',
    ArrowRight: 'd',
  }
  const key = (e: KeyboardEvent) => aliases[e.key] ?? e.key.toLowerCase()
  window.addEventListener(
    'keydown',
    (e) => {
      if (ed.nav === 'Walk') updateModifiers(e)
      if (
        ed.nav !== 'Walk' ||
        document.querySelector('dialog[open]') ||
        e.target instanceof HTMLInputElement ||
        (e.ctrlKey && !aliases[e.key]) ||
        e.metaKey ||
        !['w', 'a', 's', 'd', 'e', 'q'].includes(key(e))
      )
        return
      e.preventDefault()
      e.stopImmediatePropagation()
      held.add(key(e))
      if (!animation) {
        v.history.push(v.state())
        last = performance.now()
        animation = requestAnimationFrame(tick)
      }
    },
    true,
  )
  window.addEventListener('keyup', (e) => {
    held.delete(key(e))
    updateModifiers(e)
  })
  c.addEventListener('pointercancel', stop)
  window.addEventListener('blur', stop)
}
