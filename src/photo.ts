import { solvePhoto } from './camera'
import { notice, type Editor } from './editor'
import type { Point } from './model'
export class Photo {
  private img = new Image()
  private panel = document.createElement('div')
  private marks: Point[] = []
  private original?: { grid: boolean; axes: boolean }
  private chooser = document.createElement('input')
  constructor(private ed: Editor) {
    const v = ed.view
    this.img.id = 'photo'
    this.img.hidden = true
    this.img.alt = ''
    this.panel.id = 'matching'
    this.panel.hidden = true
    v.host.prepend(this.img)
    v.host.append(this.panel)
    this.chooser.type = 'file'
    this.chooser.accept = 'image/png,image/jpeg,image/webp'
    this.chooser.id = 'referencePhoto'
    this.chooser.hidden = true
    v.host.append(this.chooser)
    this.chooser.onchange = async () => {
      const f = this.chooser.files?.[0]
      this.chooser.value = ''
      if (!f) return
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 25000000) {
        notice('Use a PNG, JPEG or WebP under 25 MB')
        return
      }
      const src = URL.createObjectURL(f)
      try {
        const temp = new Image()
        temp.src = src
        await temp.decode()
        if (temp.width * temp.height > 50000000) throw Error()
        this.clear()
        this.img.src = src
        this.img.hidden = false
        this.original = { grid: v.grid.visible, axes: v.axes.visible }
        this.edit()
      } catch {
        URL.revokeObjectURL(src)
        notice('Could not decode this photo. Use up to 50 megapixels.')
      }
    }
  }
  open() {
    this.chooser.click()
  }
  clear() {
    const v = this.ed.view
    if (this.original) {
      v.axes.visible = this.original.axes
      v.grid.visible = this.original.grid
      this.original = undefined
    }
    this.panel.hidden = this.img.hidden = true
    this.marks = []
    if (this.img.src) URL.revokeObjectURL(this.img.src)
    this.img.removeAttribute('src')
    v.canvas.style.opacity = ''
    v.render()
    this.ed.refresh()
  }
  private pixels() {
    const { width, height } = this.ed.view
    const scale = Math.min(width / this.img.naturalWidth, height / this.img.naturalHeight)
    return this.marks.map(([x, y]): Point => [width / 2 + x * scale, height / 2 + y * scale])
  }
  edit() {
    if (this.img.hidden) {
      notice('Choose Match New Photo first')
      return
    }
    this.ed.setTool('Select')
    const v = this.ed.view
    v.canvas.style.opacity = '0'
    this.panel.hidden = false
    this.panel.innerHTML =
      '<svg width="100%" height="100%"></svg><div><strong></strong><button id="backPoint">Undo point</button><button id="useLens" class="primary">Match</button><button id="closePhoto">Remove</button></div>'
    const svg = this.panel.querySelector('svg')!
    const use = this.panel.querySelector<HTMLButtonElement>('#useLens')!
    const help = this.panel.querySelector('strong')!
    const paint = () => {
      const n = this.marks.length
      help.textContent =
        n === 8
          ? 'Check the lines, then match the lens'
          : (n < 4 ? 'First wall' : 'Perpendicular wall') +
            ' · line ' +
            (1 + Math.floor((n % 4) / 2)) +
            ' · ' +
            (n % 2 ? 'end' : 'start')
      use.disabled = n !== 8
      const pts = this.pixels()
      svg.innerHTML = pts
        .map(([x, y], i) => {
          const color = i < 4 ? '#ff9940' : '#8ae881'
          return (
            (i % 2
              ? `<line x1="${pts[i - 1][0]}" y1="${pts[i - 1][1]}" x2="${x}" y2="${y}" stroke="${color}" stroke-width="3"/>`
              : '') + `<circle cx="${x}" cy="${y}" r="5" fill="${color}" stroke="#292820"/>`
          )
        })
        .join('')
    }
    paint()
    svg.onclick = (e) => {
      if (this.marks.length === 8) return
      const rect = svg.getBoundingClientRect()
      const scale = Math.min(v.width / this.img.naturalWidth, v.height / this.img.naturalHeight)
      this.marks.push([
        (e.clientX - rect.left - v.width / 2) / scale,
        (e.clientY - rect.top - v.height / 2) / scale,
      ])
      paint()
    }
    this.panel.querySelector<HTMLButtonElement>('#backPoint')!.onclick = () => {
      this.marks.pop()
      paint()
    }
    this.panel.querySelector<HTMLButtonElement>('#closePhoto')!.onclick = () => this.clear()
    use.onclick = () => {
      try {
        const { fov, direction } = solvePhoto(this.pixels(), v.width, v.height)
        v.history.push(v.state())
        v.project('Perspective')
        v.lens(fov)
        v.frameView(undefined, undefined, direction)
        v.grid.visible = v.axes.visible = false
        this.panel.hidden = true
        v.canvas.style.opacity = '.68'
        this.ed.setTool('Pan')
        notice('Lens matched at ' + fov.toFixed(1) + '°. Pan and zoom to align.')
      } catch (err) {
        help.textContent = (err as Error).message
      }
    }
  }
  reset() {
    if (this.img.hidden) {
      notice('Choose Match New Photo first')
      return
    }
    try {
      const v = this.ed.view
      const { fov, direction } = solvePhoto(this.pixels(), v.width, v.height)
      v.history.push(v.state())
      v.project('Perspective')
      v.lens(fov)
      v.frameView(undefined, undefined, direction)
      this.ed.refresh()
    } catch (e) {
      notice(e)
    }
  }
}
