import {
  Tag,
  Camera,
  ArrowLeft,
  ArrowRight,
  Footprints,
  Focus,
  Lasso,
  FlipHorizontal,
  Proportions,
  MoveHorizontal,
  Pentagon,
  Spline,
  Box,
  MousePointer2,
  Pencil,
  RectangleHorizontal,
  Circle,
  Move,
  RotateCw,
  Scaling,
  PaintBucket,
  Eraser,
  Ruler,
  Orbit,
  Hand,
  ZoomIn,
  Maximize,
  Layers,
  PanelRight,
  Magnet,
  Grid3X3,
  Axis3D,
  Sun,
  Undo2,
  Redo2,
  Download,
  Save,
  HardDrive,
  ChevronDown,
  Eye,
  EyeOff,
  Plus,
  ChevronRight,
  Check,
  CircleHelp,
  Search,
  Pipette,
  Cuboid,
  Palette,
  Trash2,
  Copy,
  Group,
  Ungroup,
  Settings2,
  Blend,
  Scan,
  Frame,
  X,
  Folder,
  FolderOpen,
  Square,
  FilePlus,
  FileDown,
  Image,
  House,
  Component,
  SquareDashed,
  MousePointerClick,
  Keyboard,
  Move3D,
  Ellipsis,
  Menu,
} from 'lucide'
import { largeTools } from './toolset'
import { inside } from './groups'
import { keys, tools, $, type Editor } from './editor'
import { tile } from './finishes'
import { palette, round, glass, type Part } from './model'
import { metrics } from './geometry'

const icons = {
  Tag,
  Camera,
  ArrowLeft,
  ArrowRight,
  Footprints,
  Focus,
  Lasso,
  FlipHorizontal,
  Proportions,
  MoveHorizontal,
  Pentagon,
  Spline,
  Box,
  MousePointer2,
  Pencil,
  RectangleHorizontal,
  Circle,
  Move,
  RotateCw,
  Scaling,
  PaintBucket,
  Eraser,
  Ruler,
  Orbit,
  Hand,
  ZoomIn,
  Maximize,
  Layers,
  PanelRight,
  Magnet,
  Grid3X3,
  Axis3D,
  Sun,
  Undo2,
  Redo2,
  Download,
  Save,
  HardDrive,
  ChevronDown,
  Eye,
  EyeOff,
  Plus,
  ChevronRight,
  Check,
  CircleHelp,
  Search,
  Pipette,
  Cuboid,
  Palette,
  Trash2,
  Copy,
  Group,
  Ungroup,
  Settings2,
  Blend,
  Scan,
  Frame,
  X,
  Folder,
  FolderOpen,
  Square,
  FilePlus,
  FileDown,
  Image,
  House,
  Component,
  SquareDashed,
  MousePointerClick,
  Keyboard,
  Move3D,
  Ellipsis,
  Menu,
}
export const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export function icon(name: string, size = 18) {
  const paths =
    name === 'Push'
      ? '<path d="m3 13 9 5 9-5v5l-9 5-9-5z M3 13l5-3m8 0 5 3m-9 5v5M12 12V1m-4 4 4-4 4 4"/>'
      : (icons[name as keyof typeof icons]
          ?.map(
            ([tag, attrs]) =>
              `<${tag} ${Object.entries(attrs)
                .map(([k, v]) => `${k}="${v}"`)
                .join(' ')} />`,
          )
          .join('') ?? '')
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`
}
export function btn(action: string, label: string, svg: string, size = 18, cls = 'icon') {
  return `<button data-action="${action}" title="${esc(label)}" aria-label="${esc(label)}" class="${cls}">${icon(svg, size)}</button>`
}
const toolIcons = [
  'MousePointer2',
  'Pencil',
  'RectangleHorizontal',
  'Circle',
  'Push',
  'Move',
  'RotateCw',
  'Scaling',
  'PaintBucket',
  'Eraser',
  'Ruler',
  'Orbit',
  'Hand',
  'ZoomIn',
  'Spline',
  'Pentagon',
  'MoveHorizontal',
  'Pencil',
  'Lasso',
  'RectangleHorizontal',
  'RotateCw',
  'Spline',
  'Circle',
  'Layers',
  'Spline',
]
const hints = [
  'Shift toggles. Ctrl adds. Ctrl+Shift removes. Drag right to enclose, left to cross.',
  'Hover an edge for alignment. Shift locks, Alt cycles inference. Enter ends a line.',
  'Pick opposite corners or type width, depth. Ctrl centers. Arrows lock the plane.',
  'Pick a center, then a radius. Type a length for precision.',
  'Pull to extrude. Push inward to cut. Double-click another face to repeat.',
  'Click two points. Ctrl toggles copy. Type X, Y, Z offsets, then x4 or /4 for copies.',
  'Drag horizontally or enter degrees. Shift adjusts by 1°.',
  'Drag horizontally or enter a scale factor.',
  'Paint one face. Shift paints the whole object. Alt samples a finish.',
  'Click a highlighted seam to merge faces. Click inside a part to erase it.',
  'Ctrl cycles guide lines, guide points and distance. Pick two points or type a length.',
  'Drag to orbit. Shift-drag to pan. Double-click to center.',
  'Drag to pan the view. Scroll to zoom.',
  'Drag up or down to zoom.',
  'Pick two endpoints, then set the bulge with a click or signed distance.',
  'Pick the center. Set a radius or type radius, sides. Default is six sides.',
  'Pick two points, then click to place the label. Click a label to edit it.',
  'Drag a continuous stroke. Finish near the start for a face.',
  'Drag around object centers to select. Shift adds to the selection.',
  'Pick the first edge, then set the perpendicular width or type a distance.',
  'Pick the angle vertex, a reference point and the second direction.',
  'Pick a center and start point, then set a sweep. Type degrees for precision.',
  'Pick a center and radius, then set the sector angle.',
  'Click a part to assign it to the active layer.',
  'Click the start, a point on the arc, then its end.',
  'Click a point to attach the text. Click a label to edit its position.',
  'Click a configured part to toggle its travel. Set travel in Tools.',
  'Click terrain to apply the brush. Hold Shift to reverse a rise or fall.',
  'Pick a face near its edge. Move inward or outward and click, or type a distance.',
]
export const folded = new Set<string>(),
  expanded = new Set<string>()
export let filter = ''
export function setFilter(s: string) {
  filter = s
}
export function setup() {
  $('menus').innerHTML = ['File', 'Edit', 'View', 'Camera', 'Draw', 'Tools', 'Help']
    .map((m) => `<button data-action="${m}">${m}</button>`)
    .join('')
  $('actions').innerHTML =
    `<button class="find" data-action="commands" title="Find a command (Ctrl+K)" aria-label="Find a command">${icon('Search', 16)} <kbd>Ctrl K</kbd></button><i></i><button id="undo" data-action="undo" title="Undo (Ctrl+Z)" aria-label="Undo">${icon('Undo2')}</button><button id="redo" data-action="redo" title="Redo (Ctrl+Y)" aria-label="Redo">${icon('Redo2')}</button><i></i><button id="save" data-action="save" title="Save project (Ctrl+S)" aria-label="Save project">${icon('Save')}</button><button data-action="Export" class="primary">${icon('Download', 16)}Export${icon('ChevronDown', 14)}</button>${btn('panel', 'Toggle sidebar', 'PanelRight', 19)}`
  $('rename').dataset.action = 'rename'
}
function section(name: string, actions: string, html: string) {
  const closed = folded.has(name)
  return `<section class="${closed ? 'fold' : ''}"><div class="head"><button aria-expanded="${!closed}" data-action="fold:${name}">${icon(closed ? 'ChevronRight' : 'ChevronDown', 16)}${name}</button>${actions}</div><div class="contents">${html}</div></section>`
}
function fields(p: Part, list: [string, keyof Part][]) {
  return `<div class="fields">${list.map(([label, k]) => `<label>${label}<input data-field="${k}" value="${typeof p[k] === 'string' ? esc(String(p[k])) : round(Number(p[k]))}"></label>`).join('')}</div>`
}
function properties(ed: Editor) {
  const items = ed.selected,
    p = items[0]
  if (!p) return ''
  let info = ''
  if (items.length === 1) {
    const g = ed.view.objects.get(p.id)!.geometry
    const stats = p.kind === 'line' ? null : metrics(g)
    info =
      (p.component
        ? `<div class="fields"><span>${ed.doc.parts.filter((x) => x.component === p.component).length} linked instances</span><button data-action="unique">Make unique</button></div>`
        : '') +
      fields(p, [['Object name', 'name']]) +
      fields(p, [
        ['Width (m)', 'w'],
        ['Depth (m)', 'd'],
        ['Height (m)', 'h'],
      ]) +
      fields(p, [
        ['X (m)', 'x'],
        ['Y (m)', 'z'],
        ['Z (m)', 'y'],
      ]) +
      fields(p, [['Rotation (°)', 'angle']]) +
      (stats
        ? `<div class="metrics">${round(stats.area)} m² area${p.h && !p.terrain ? ' · ' + round(stats.volume) + ' m³ volume' : ''}</div>`
        : '')
  } else
    info = `<b>${items.length} objects selected</b><div class="fields"><button data-action="group">Group</button><button data-action="ungroup">Ungroup</button><button data-action="Solids">Solids ${icon('ChevronDown', 13)}</button></div>`
  return section(
    'Properties',
    btn('dims', 'Show selection dimensions', 'Ruler', 16, ed.view.dimensions ? 'active' : 'icon') +
      btn('copy', 'Duplicate', 'Copy', 16) +
      btn('delete', 'Delete', 'Trash2', 16),
    (ed.editableGroup !== undefined
      ? `<div class="fields"><button data-action="editGroup">${icon('Group', 16)} Edit group ${ed.editableGroup}</button></div>`
      : '') +
      info +
      `<div class="fields"><label>Layer<select data-field="layer">${ed.doc.layers.map((l) => `<option ${l.name === p.layer ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label></div>`,
  )
}
function scene(ed: Editor) {
  const rows = ed.doc.layers
    .map((l, i) => {
      const show = expanded.has(l.name) || !!filter
      const parts = ed.doc.parts.filter(
        (p) =>
          inside(p, ed.scope) &&
          p.layer === l.name &&
          p.name.toLowerCase().includes(filter.toLowerCase()),
      )
      if (filter && !parts.length) return ''
      return `<div class="row ${l.hidden ? 'dim' : ''}">${btn('expand:' + i, 'Expand ' + l.name, show ? 'ChevronDown' : 'ChevronRight', 14)}<button class="rowname" data-action="layer:${i}" title="Select layer contents">${icon(show ? 'FolderOpen' : 'Folder', 17)}<span>${esc(l.name)}</span><small class="count">${parts.length}</small></button>${btn('hide:' + i, (l.hidden ? 'Show ' : 'Hide ') + l.name, l.hidden ? 'EyeOff' : 'Eye', 16)}</div>${show ? `<div class="children"><div class="row"><button data-action="active:${i}">${l.name === ed.layer ? 'Drawing here' : 'Draw here'}</button>${btn('renameLayer:' + i, 'Rename layer', 'Pencil', 14)}${btn('deleteLayer:' + i, 'Remove layer', 'Trash2', 14)}</div>${parts.map((p) => `<div class="row ${ed.ids.includes(p.id) ? 'selected' : ''}"><button class="rowname" data-action="pick:${p.id}">${icon(p.component ? 'Component' : 'Box', 15)}<span>${esc(p.name)}</span></button></div>`).join('')}</div>` : ''}`
    })
    .join('')
  return section(
    'Layers',
    btn('search', filter ? 'Clear search' : 'Find object', filter ? 'X' : 'Search', 16) +
      btn('addLayer', 'Add layer', 'Plus', 18),
    rows || 'No matching objects',
  )
}
const backgrounds = new Map<string, string>()
function materials(ed: Editor) {
  const chosen = palette.find(([n, c]) => c === ed.finish)
  return section(
    'Materials',
    btn('tool:8', 'Paint (B), Alt-click to sample', 'PaintBucket', 16) +
      btn('custom', 'Custom color', 'Plus', 18),
    `<div class="swatches">${palette
      .map(([name, color]) => {
        const map = tile(color)
        if (map && !backgrounds.has(color)) {
          const variable = '--tile-' + color.slice(1)
          document.documentElement.style.setProperty(variable, 'url(' + map.image.toDataURL() + ')')
          backgrounds.set(color, 'var(' + variable + ')')
        }
        const background = map
          ? backgrounds.get(color)
          : color === glass
            ? 'linear-gradient(125deg,#89a9bc,#d8e8ed 44%,#aac7d6 48%,#8aaabf)'
            : color
        return `<button aria-label="${name}" data-action="paint:${color}" title="${name}" class="swatch ${ed.finish === color ? 'chosen' : ''}" style="background:${background}">${ed.finish === color ? icon('Check', 16) : ''}</button>`
      })
      .join(
        '',
      )}</div><div class="material-name">${chosen?.[0] ?? 'Custom color'}<small>${ed.finish.toUpperCase()}</small></div>`,
  )
}
export function refresh(ed: Editor) {
  const v = ed.view
  const tool = (i: number) =>
    btn(
      'tool:' + i,
      tools[i] + ' (' + keys[i] + ')',
      toolIcons[i],
      i > 10 ? 19 : 20,
      !ed.nav && ed.tool === tools[i] ? 'active' : '',
    ).replace('</button>', i < 11 || i >= 14 ? `<span>${tools[i]}</span></button>` : '</button>')
  $('tools').classList.toggle('large', ed.largeTools)
  $('tools').setAttribute('aria-label', ed.largeTools ? 'Large Tool Set' : 'Modeling tools')
  $('tools').innerHTML = ed.largeTools
    ? largeTools(ed, icon)
    : [0, 1, 2, 3, 14, 15, 4, 5, 6, 7, 8, 9, 10, 16]
        .map((i) => ([1, 4, 8, 10].includes(i) ? '<i></i>' : '') + tool(i))
        .join('')
  $('camera').innerHTML =
    btn('previous', 'Previous view (Alt + Left)', 'ArrowLeft', 17, 'historyButton') +
    btn('next', 'Next view (Alt + Right)', 'ArrowRight', 17, 'historyButton') +
    '<i class="historyButton"></i>' +
    tool(11) +
    tool(12) +
    tool(13) +
    btn(
      'nav:Zoom Window',
      'Zoom window (Shift W)',
      'Scan',
      18,
      ed.nav === 'Zoom Window' ? 'active' : 'windowZoom',
    ) +
    btn('fit', 'Zoom extents (Shift Z)', 'Maximize', 18) +
    '<i></i>' +
    btn('view:Home', 'Home view', 'House', 18) +
    btn('view:Iso', 'Isometric direction', 'Box', 18)
  if (ed.largeTools) {
    $('camera').innerHTML =
      btn('previous', 'Previous view (Alt + Left)', 'ArrowLeft', 17, 'historyButton') +
      btn('next', 'Next view (Alt + Right)', 'ArrowRight', 17, 'historyButton') +
      '<i></i>' +
      btn('view:Home', 'Home view', 'House', 18) +
      btn('view:Iso', 'Isometric direction', 'Box', 18) +
      ['Top', 'Front', 'Right', 'Back', 'Left', 'Bottom']
        .map(
          (name) =>
            `<button class="elevation" data-pick="view:${name}" title="${name} view">${name}</button>`,
        )
        .join('') +
      '<i></i>' +
      btn('fit', 'Zoom Extents (Shift Z)', 'Maximize', 18)
  }
  $('scope').innerHTML = ed.scope.length
    ? `<button data-action="exitGroup:0">Model</button>` +
      ed.scope
        .map(
          (id, i) =>
            `${icon('ChevronRight', 14)}<button data-action="exitGroup:${i + 1}" ${i + 1 === ed.scope.length ? 'disabled' : ''}>Group ${id}</button>`,
        )
        .join('') +
      btn('exitGroup', 'Close group (Esc)', 'X', 15)
    : ''
  $('viewMode').innerHTML =
    `<button id="projection" data-action="Projection">${icon('Box', 16)}${v.projection === 'TwoPoint' ? 'Two-point' : v.projection}${icon('ChevronDown', 13)}</button><button data-action="Style">${icon('Cuboid', 16)}${v.style}${icon('ChevronDown', 13)}</button>`
  if (v.projection === 'TwoPoint') {
    const percent = Math.round(v.shift * 1000) / 10
    $('viewMode').insertAdjacentHTML(
      'beforeend',
      `<label id="shiftControl" title="Reframe vertically without tilting the camera. Double-click to center.">Lens shift<input id="lensShift" type="range" min="-100" max="100" step="0.1" value="${percent}" aria-label="Vertical lens shift in percent"><output>${percent}%</output></label>`,
    )
    const slider = $<HTMLInputElement>('lensShift')
    const output = $('shiftControl').querySelector('output')!
    let recorded = false
    slider.oninput = () => {
      if (!recorded) v.history.push(v.state())
      recorded = true
      v.shiftLens(slider.valueAsNumber / 100)
      output.textContent = slider.value + '%'
    }
    slider.onchange = () => {
      recorded = false
      slider.blur()
    }
    $('shiftControl').ondblclick = () => {
      v.history.push(v.state())
      v.shiftLens(0)
      slider.value = '0'
      output.textContent = '0%'
    }
  }
  $('rename').innerHTML = `<span>${esc(ed.doc.title)}</span>${icon('ChevronDown', 14)}`
  document.title = ed.doc.title + ' — OpenForm'
  $('saved').innerHTML = icon(ed.saved ? 'Check' : 'CircleHelp', 16)
  $('saved').title = ed.saved
    ? 'Saved locally on this device'
    : 'Save to a file to keep this project'
  $<HTMLButtonElement>('undo').disabled = !ed.history.canUndo
  $<HTMLButtonElement>('redo').disabled = !ed.history.canRedo
  $('hint').innerHTML =
    `<b>${ed.tool}</b><span class="clip">${hints[tools.indexOf(ed.tool)]}</span>`
  if (ed.tool === 'Measure') {
    const mode = ['Guide lines', 'Guide points', 'Distance'][ed.tapeMode]
    $('hint').innerHTML =
      `<b>Tape Measure · ${mode}</b><span class="clip">Ctrl switches mode. Pick two points or enter a length.</span>`
  }
  if (ed.nav) {
    const help = {
      'Zoom Window': 'Drag a rectangle around the area to enlarge.',
      'Align View': 'Click a face to look straight at it.',
      'Position Camera': 'Click a floor to stand there, or drag from the floor to a target.',
      'Look Around': 'Drag to look around. Type an eye height and press Enter.',
      Walk: 'Drag or use WASD. Ctrl runs, Shift lifts, Alt passes through walls. Esc exits.',
    }
    $('hint').innerHTML = `<b>${ed.nav}</b><span class="clip">${help[ed.nav]}</span>`
  }
  $('snap').innerHTML =
    btn('snap', 'Toggle snapping', 'Magnet', 16, ed.snapping ? 'enabled' : '') +
    `<button data-action="Spacing">${ed.snapping ? (ed.spacing ? ed.spacing + ' m' : 'Geometry') : 'Off'} ${icon('ChevronDown', 13)}</button>`
  const toggles: [string, string, boolean][] = [
    ['Grid', 'Grid3X3', v.grid.visible],
    ['Axes', 'Axis3D', v.axes.visible],
    ['Edges', 'Box', v.edges],
    ['Shadows', 'Sun', v.sun.castShadow],
  ]
  const children = Array.from(document.querySelectorAll('.children')).map((n) => n.scrollTop)
  $('side').innerHTML =
    properties(ed) +
    scene(ed) +
    materials(ed) +
    section(
      'Display',
      btn('Style', 'Display style', 'Settings2', 17),
      toggles
        .map(
          ([n, s, on]) =>
            `<button class="toggle" data-action="${n}" aria-pressed="${on}">${icon(s, 17)}${n}<i></i></button>`,
        )
        .join(''),
    )
  document.querySelectorAll('.children').forEach((n, i) => (n.scrollTop = children[i] || 0))
}
