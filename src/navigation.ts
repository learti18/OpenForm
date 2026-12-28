import { Vector3, MathUtils, Plane } from 'three'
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
  const forward = () => v.camera.getWorldDirection(new Vector3())
  function drag(e: PointerEvent) {
    if (!start) return
    const dx = e.offsetX - start.offsetX,
      dy = e.offsetY - start.offsetY
    if (ed.nav === 'Zoom Window') {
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
    held.clear()
    cancelAnimationFrame(animation)
    animation = 0
    box.style.display = 'none'
  }
  ed.stopNavigation = stop
  function tick(now: number) {
    if (!held.size || ed.nav !== 'Walk') {
      animation = 0
      return
    }
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now
    const f = forward().setY(0).normalize(),
      r = new Vector3(-f.z, 0, f.x)
    const sign = (a: string, b: string) => Number(held.has(a)) - Number(held.has(b))
    const step = f
      .multiplyScalar(sign('w', 's'))
      .addScaledVector(r, sign('d', 'a'))
      .setY(sign('e', 'q'))
      .normalize()
      .multiplyScalar(delta * ed.walkSpeed)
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
        const point =
          hit?.point ?? v.ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3())
        if (!point) {
          notice('Pick a floor or surface')
          return
        }
        v.history.push(v.state())
        const dir = forward().setY(0)
        if (dir.length() < 0.001) dir.set(0, 0, -1)
        v.project('Perspective')
        v.camera.position.copy(point)
        v.camera.position.y += ed.eyeHeight
        v.controls.target.copy(v.camera.position).add(dir.setLength(3))
        v.controls.update()
        v.render()
        ed.setNavigation('Look Around')
        return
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
      if (ed.nav === 'Zoom Window') {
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
      if (
        ed.nav !== 'Walk' ||
        document.querySelector('dialog[open]') ||
        e.target instanceof HTMLInputElement ||
        e.ctrlKey ||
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
  window.addEventListener('keyup', (e) => held.delete(key(e)))
  c.addEventListener('pointercancel', stop)
  window.addEventListener('blur', stop)
}
