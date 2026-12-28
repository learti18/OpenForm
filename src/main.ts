import { Photo } from './photo'
import { terrain } from './terrain'
import { lettering } from './lettering'
import { flip } from './sketch'
import { applyOffset } from './offset'
import { navigation, type NavigationTool } from './navigation'
import { membership, pathOf, regroup, commonScope } from './groups'
import { desktop, native, openNativeFile, type Inspection } from './native'
import { dxfParts, type DxfDrawing } from './dxf'
import { geometry, worldGeometry } from './geometry'
import './style.css'
import { alongPath } from './sweep'
import { stitch, dissolve } from './topology'
import license from '../LICENSE?raw'
import notices from '../THIRD_PARTY_NOTICES.txt?raw'
import { sectionLines, sectionSvg, partsList } from './drawings'
import * as T from 'three'
import { Editor, $, measure, notice, tools, keys } from './editor'
import { sweep, type ProfileOp } from './solids'
import {
  dimensionUnits,
  type DimensionUnit,
  parseProject,
  lengthInMeters,
  addPart,
  type Part,
} from './model'
import { gestures } from './gestures'
import { setup, refresh, icon, esc, folded, expanded, filter, setFilter } from './ui'
import { views } from './view'
import { exportModel, importModel, download } from './io'
if (!document.createElement('canvas').getContext('webgl2')) {
  document.body.innerHTML =
    '<main style="padding:3rem;height:100vh;display:block"><h2>OpenForm needs WebGL 2</h2><p>Open this file in a desktop browser with hardware acceleration enabled. Check graphics settings and restart the browser.</p></main>'
  throw Error('WebGL 2 unavailable')
}
const ed = new Editor(),
  v = ed.view
const popup = $('popup'),
  modal = $<HTMLDialogElement>('modal'),
  file = $<HTMLInputElement>('file')
const content = document.querySelector('main')!
if (window.innerWidth <= 920) content.classList.add('closed')
setup()
const photo = new Photo(ed)
ed.clearPhoto = () => photo.clear()
navigation(ed)
gestures(ed)
ed.refresh = () => refresh(ed)
ed.update()
v.frameView('Home')
if (desktop) {
  native<string | null>('boot')
    .then((raw) => {
      if (raw) {
        const doc = parseProject(raw)
        ed.history.doc = doc
        ed.layer = doc.layers[0].name
        ed.update()
        v.frameView('Home')
      }
      if (window.openFormDesktop?.smoke) {
        const report = meshInspection(ed.doc.parts[0])
        report.then(async (r) => {
          if (
            r.triangles === 12 &&
            r.boundaries === 0 &&
            v.canvas.width > 0 &&
            ed.doc.parts.length > 10
          ) {
            v.renderer.render(v.scene, v.camera)
            const data = ed.snapshot()
            await native('recover', { data })
            const restored = await native<string>('boot')
            const dxf = await native<DxfDrawing>('readDxf', {
              data: '0\nSECTION\n2\nENTITIES\n0\nLINE\n10\n0\n20\n0\n11\n2\n21\n4\n0\nCIRCLE\n10\n0\n20\n0\n40\n500\n0\nENDSEC\n0\nEOF\n',
            })
            if (restored === data && dxfParts(dxf).length === 2 && dxfParts(dxf)[1].w === 1)
              void native('ready')
          }
        })
      }
    })
    .catch(notice)
}
function meshInspection(p: import('./model').Part) {
  const g = geometry(p)
  const t = g.index ? g.toNonIndexed() : g
  const vertices = Array.from(t.getAttribute('position').array)
  if (t !== g) t.dispose()
  g.dispose()
  return native<Inspection>('inspect', { vertices })
}
function inspectSelection() {
  const p = ed.selected[0]
  if (ed.selected.length !== 1 || p.kind === 'line') {
    notice('Select one mesh or solid first')
    return
  }
  meshInspection(p)
    .then((r) => {
      const ok = !r.boundaries && !r.nonManifold && !r.inconsistent && !r.degenerate
      const details = [
        ['Triangles', r.triangles],
        ['Welded vertices', r.vertices],
        ['Boundary edges', r.boundaries],
        ['Non-manifold edges', r.nonManifold],
        ['Orientation conflicts', r.inconsistent],
        ['Degenerate faces', r.degenerate],
        ['Area (m²)', r.area.toFixed(6)],
        ['Signed volume (m³)', ok ? r.signedVolume.toFixed(6) : '—'],
      ]
      ask(
        'Solid inspection',
        `<p>${esc(p.name)} · ${ok ? 'Edge checks passed' : 'Check the highlighted counts'}</p>` +
          details
            .map(
              ([label, n], i) =>
                `<div class="shortcut">${label}<b style="color:${i > 1 && i < 6 && n ? 'var(--accent)' : 'inherit'}">${n}</b></div>`,
            )
            .join('') +
          '<p>Checks edge incidence at 1 µm. Self-intersections and clearances are not tested.</p>',
        'Close',
        () => {},
        true,
      )
    })
    .catch(notice)
}
function ask(
  title: string,
  html: string,
  ok: string,
  callback: (values: string[]) => void,
  info = false,
) {
  modal.innerHTML = `<form><h2>${title}</h2>${html}<div class="dialogActions">${info ? '' : '<button type="button" data-action="cancel">Cancel</button>'}<button class="primary">${ok}</button></div></form>`
  modal.querySelector('form')!.onsubmit = (e) => {
    e.preventDefault()
    const values = Array.from(modal.querySelectorAll('input,select'), (n) =>
      (n as HTMLInputElement).value.trim(),
    )
    try {
      callback(values)
      modal.close()
    } catch (err) {
      modal.querySelector('h2')!.textContent = String((err as Error).message)
    }
  }
  modal.showModal()
  modal.querySelector('input')?.select()
}
function promptFor(title: string, value: string, callback: (value: string) => void) {
  ask(
    title,
    `<input maxlength="100" aria-label="${title}" value="${esc(value)}" required>`,
    'Apply',
    ([s]) => {
      if (!s) throw Error('Enter a value')
      callback(s)
    },
  )
}
type MenuItem = [string, string, string?, string?]
const toolItem = (i: number, label: string, icon: string): MenuItem => [
  'tool:' + i,
  label,
  icon,
  keys[i],
]
const projections: MenuItem[] = [
  ['Parallel', 'Parallel Projection', 'Box'],
  ['Perspective', 'Perspective', 'Cuboid'],
  ['TwoPoint', 'Two-Point Perspective', 'House'],
]
const standards = views.map((s): MenuItem => ['view:' + s, s, 'Frame'])
const menus: Record<string, MenuItem[]> = {
  File: [
    ['new', 'New model', 'FilePlus', 'Ctrl N'],
    ['open', 'Open or import…', 'FolderOpen', 'Ctrl O'],
    ['save', 'Save project', 'Save', 'Ctrl S'],
    ...(desktop ? ([['saveAs', 'Save as…', 'FileDown', 'Ctrl Shift S']] as MenuItem[]) : []),
    ['rename', 'Rename…', 'Pencil'],
    ['Export', 'Export…', 'Download'],
    ['demo', 'Load Cedar House', 'House'],
  ],
  Edit: [
    ['undo', 'Undo', 'Undo2', 'Ctrl Z'],
    ['redo', 'Redo', 'Redo2', 'Ctrl Y'],
    ['all', 'Select all', 'SquareDashed', 'Ctrl A'],
    ['copy', 'Duplicate', 'Copy', 'Ctrl D'],
    ['component', 'Make Component…', 'Component', 'G'],
    ['linked', 'Create linked copy', 'Component'],
    ['unique', 'Make unique', 'Square'],
    ['array', 'Linear array…', 'Layers'],
    ['group', 'Group', 'Group', 'Ctrl G'],
    ['ungroup', 'Ungroup', 'Ungroup', 'Ctrl Shift G'],
    ['editGroup', 'Edit selected group', 'Group'],
    ['exitGroup', 'Close group', 'Ungroup'],
    ['delete', 'Delete', 'Trash2', 'Del'],
    ['deleteGuides', 'Delete Guides', 'Eraser'],
  ],
  Camera: [
    ['previous', 'Previous', 'ArrowLeft', 'Alt ←'],
    ['next', 'Next', 'ArrowRight', 'Alt →'],
    ['Standard', 'Standard Views', 'ChevronRight'],
    ...projections,
    ['matchPhoto', 'Match New Photo…', 'Image'],
    ['editPhoto', 'Edit Matched Photo', 'Pencil'],
    ['zoomPhoto', 'Zoom to Photo', 'Scan'],
    ['clearPhoto', 'Remove Photo', 'X'],
    toolItem(11, 'Orbit', 'Orbit'),
    toolItem(12, 'Pan', 'Hand'),
    toolItem(13, 'Zoom', 'ZoomIn'),
    ['lens', 'Field of View…', 'Camera'],
    ['shiftLens', 'Vertical Lens Shift…', 'Settings2'],
    ['nav:Zoom Window', 'Zoom Window', 'Scan', 'Shift W'],
    ['fit', 'Zoom Extents', 'Maximize', 'Shift Z'],
    ['focus', 'Fit Selection', 'Focus'],
    ['nav:Align View', 'Align View to Face', 'Frame'],
    ['position', 'Position Camera…', 'Camera'],
    ['nav:Walk', 'Walk', 'Footprints'],
    ['nav:Look Around', 'Look Around', 'Eye'],
    ['angles', 'Camera Angle…', 'Settings2'],
  ],
  Standard: standards,
  Draw: [
    toolItem(1, 'Line', 'Pencil'),
    toolItem(17, 'Freehand', 'Pencil'),
    toolItem(21, 'Arc from Center', 'Spline'),
    toolItem(14, '2-Point Arc', 'Spline'),
    toolItem(24, '3-Point Arc', 'Spline'),
    toolItem(22, 'Pie', 'Circle'),
    toolItem(2, 'Rectangle', 'RectangleHorizontal'),
    toolItem(19, 'Rotated Rectangle', 'RectangleHorizontal'),
    toolItem(3, 'Circle', 'Circle'),
    toolItem(15, 'Polygon', 'Pentagon'),
    ['box', 'Box by dimensions…', 'Box'],
    ['cylinder', 'Cylinder by dimensions…', 'Circle'],
    ['faces', 'Create faces from edges', 'SquareDashed'],
    ['mergeFaces', 'Merge adjacent faces', 'Blend'],
  ],
  Toolbars: [
    ['largeTools', 'Large Tool Set', 'Grid3X3'],
    ['labels', 'Labeled tools', 'Pencil'],
  ],
  View: [
    ['Toolbars', 'Toolbars…', 'ChevronRight'],
    ['BackEdges', 'Back Edges', 'Box', 'K'],
    ['Grid', 'Grid', 'Grid3X3'],
    ['Axes', 'Axes', 'Axis3D'],
    ['guides', 'Guides', 'Ruler'],
    ['Edges', 'Edges', 'Box'],
    ['Shadows', 'Shadows', 'Sun'],
    ['fit', 'Zoom extents', 'Maximize', 'Shift Z'],
    ['focus', 'Fit selection', 'Scan'],
    ['Projection', 'Camera views…', 'Box'],
    ['Style', 'Display style…', 'Settings2'],
    ['section', 'Section plane…', 'Layers'],
    ['Scenes', 'Saved views…', 'Frame'],
    ['annotations', 'Toggle dimension labels', 'MoveHorizontal'],
    ['panel', 'Toggle sidebar', 'PanelRight'],
  ],
  Help: [
    ['help', 'Getting started', 'CircleHelp'],
    ['shortcuts', 'Keyboard shortcuts', 'Keyboard', '?'],
    ['about', 'About OpenForm', 'Box'],
  ],
  Export: [
    ...(desktop ? ([['dxf', 'DXF model (.dxf)', 'Frame']] as MenuItem[]) : []),
    ['glb', 'glTF binary (.glb)', 'Box'],
    ['obj', 'Wavefront (.obj)', 'Cuboid'],
    ['stl', 'STL in mm (.stl)', 'Component'],
    ['png', 'Viewport image (.png)', 'Image'],
    ['plan', 'Section drawing (.svg)', 'Frame'],
    ['list', 'Parts list (.csv)', 'Layers'],
    ['save', 'OpenForm project', 'Save'],
  ],
  Tools: [
    toolItem(0, 'Select', 'MousePointer2'),
    toolItem(18, 'Lasso', 'Lasso'),
    toolItem(23, 'Tag · Assign to active layer', 'Layers'),
    toolItem(9, 'Eraser', 'Eraser'),
    toolItem(8, 'Paint Bucket', 'PaintBucket'),
    toolItem(5, 'Move', 'Move'),
    toolItem(6, 'Rotate', 'RotateCw'),
    toolItem(7, 'Scale', 'Scaling'),
    ['flip', 'Flip…', 'FlipHorizontal'],
    toolItem(4, 'Push/Pull', 'Push'),
    toolItem(28, 'Offset', 'Proportions'),
    ['offset', 'Offset by distance…', 'Proportions'],
    ['follow', 'Follow Me · Follow path', 'Spline'],
    ['walls', 'Offset walls…', 'Square'],
    toolItem(10, 'Tape Measure', 'Ruler'),
    toolItem(20, 'Protractor', 'RotateCw'),
    toolItem(16, 'Dimensions', 'MoveHorizontal'),
    ['text', 'Text…', 'Pencil', 'Shift T'],
    ['text3d', '3D Text…', 'Cuboid'],
    ['axesSetup', 'Axes…', 'Axis3D'],
    toolItem(26, 'Interact', 'MousePointerClick'),
    ['travel', 'Set travel…', 'Move'],
    ['Sandbox', 'Sandbox…', 'Grid3X3'],
    ['section', 'Section Plane…', 'Layers'],
    ...(desktop ? ([['inspect', 'Inspect solid…', 'Scan']] as MenuItem[]) : []),
    ['box', 'Box by dimensions…', 'Box'],
    ['cylinder', 'Cylinder by dimensions…', 'Circle'],
    ['faces', 'Create faces from edges', 'SquareDashed'],
    ['Profiles', 'Profile tools…', 'Layers'],
    ['shell', 'Outer Shell', 'Box'],
    ['Solids', 'Solid tools…', 'Blend'],
    ['rotate3d', 'Rotate around axis…', 'Move3D'],
    ['array', 'Linear array…', 'Layers'],
    ['custom', 'Custom color…', 'Palette'],
    ['shortcuts', 'All shortcuts', 'Keyboard'],
  ],
  Sandbox: [
    ['terrain', 'From scratch…', 'Grid3X3'],
    ['brush', 'Sculpt terrain…', 'Move3D'],
    ['stamp', 'Stamp level pad…', 'Square'],
  ],
  Profiles: [
    ['follow', 'Follow path', 'Spline'],
    ['walls', 'Offset walls…', 'Square'],
    ['loft', 'Taper and twist…', 'Layers'],
    ['revolve', 'Revolve…', 'RotateCw'],
  ],
  Solids: [
    ['add', 'Union', 'Group'],
    ['subtract', 'Subtract from first', 'Blend'],
    ['intersect', 'Intersection', 'Component'],
    ['trim', 'Trim first and keep cutter', 'Proportions'],
    ['split', 'Split overlapping pair', 'Layers'],
    ['shell', 'Outer Shell', 'Box'],
  ],
  Projection: [...projections, ['lens', 'Field of View…', 'Camera'], ...standards],
  Scenes: [],
  Style: ['Shaded', 'Monochrome', 'X-ray'].map((s) => ['style:' + s, s, 'Box']),
  Spacing: [-1, 0, 0.001, 0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1].map((n) => [
    'step:' + n,
    n < 0 ? 'Geometry only' : n ? n + ' m' : 'Off',
    'Magnet',
  ]),
}
function menu(name: string, origin: DOMRect, entries = menus[name]) {
  if (name === 'Scenes') {
    entries = [['saveView', 'Save current view…', 'Plus']]
    for (const [idx, scene] of (ed.doc.views || []).entries()) {
      entries.push(['recall:' + idx, esc(scene.name), 'Frame'])
    }
    if (entries.length > 1) entries.push(['clearViews', 'Remove saved views…', 'Trash2'])
  }
  if (name === 'File' && window.innerWidth <= 720)
    entries = [
      ...entries,
      ...['Edit', 'View', 'Camera', 'Draw', 'Tools', 'Help'].map((key): MenuItem => [
        key,
        key,
        'ChevronRight',
      ]),
    ]
  popup.classList.toggle('toolMenu', name === 'Tools')
  popup.innerHTML = entries
    .map(
      ([cmd, label, svg, key]) =>
        `<button data-action="${cmd}">${icon((cmd === 'guides' && v.showGuides) || cmd === v.projection || cmd === (ed.largeTools ? 'largeTools' : 'labels') || (cmd === 'BackEdges' && v.backEdges) ? 'Check' : svg || '', 16)}${label}<kbd>${key || ''}</kbd></button>`,
    )
    .join('')
  popup.hidden = false
  popup.style.left =
    Math.max(6, Math.min(window.innerWidth - popup.offsetWidth - 6, origin.left)) + 'px'
  popup.style.top =
    (origin.bottom + popup.offsetHeight + 8 > window.innerHeight
      ? Math.max(6, origin.top - popup.offsetHeight - 6)
      : origin.bottom + 5) + 'px'
}
// Preserve right-drag panning. Use a stationary right-click to target the
// object under the pointer without losing a multi-selection it belongs to.
let rightDown: PointerEvent | undefined
v.canvas.addEventListener('contextmenu', (e) => e.preventDefault())
v.canvas.addEventListener('pointerdown', (e) => {
  rightDown = e.button === 2 ? e : undefined
})
v.canvas.addEventListener('pointermove', (e) => {
  if (rightDown && Math.hypot(e.clientX - rightDown.clientX, e.clientY - rightDown.clientY) > 4)
    rightDown = undefined
})
v.canvas.addEventListener('pointerup', (e) => {
  if (!rightDown || e.button !== 2) return
  rightDown = undefined
  if (ed.nav || ed.tool !== 'Select') return
  const hit = v.pointer(e)
  const p = ed.visible.find((part) => part.id === hit?.object.userData.id)
  if (!p || !ed.ids.includes(p.id)) ed.select(p, false, e.altKey)
  const items: MenuItem[] = []
  if (p) {
    items.push(
      ['info', 'Entity Info', 'Settings2'],
      ['delete', 'Erase', 'Eraser', 'Del'],
      ['focus', 'Zoom Selection', 'Focus'],
    )
    if (ed.editableGroup !== undefined)
      items.push(
        ['editGroup', 'Edit Group', 'Group'],
        ['ungroup', 'Explode Group', 'Ungroup', 'Ctrl Shift G'],
      )
    else items.push(['group', 'Make Group', 'Group', 'Ctrl G'])
    items.push(['component', 'Make Component…', 'Component', 'G'])
    if (ed.selected.some((part) => part.component)) items.push(['unique', 'Make Unique', 'Square'])
    items.push(['copy', 'Duplicate', 'Copy', 'Ctrl D'], ['flip', 'Flip…', 'FlipHorizontal'])
    if (ed.ids.length === 1) {
      items.push(
        ['sameMaterial', 'Select Same Material', 'PaintBucket'],
        ['sameLayer', 'Select Same Layer', 'Layers'],
      )
      if (['box', 'circle', 'path'].includes(p.kind))
        items.push(['tool:28', 'Offset', 'Proportions', 'F'])
    } else if (
      ed.selected.every(
        (part) => !part.h && !part.component && ['box', 'circle', 'path'].includes(part.kind),
      )
    ) {
      items.push(['mergeFaces', 'Merge Adjacent Faces', 'Blend'])
    } else if (ed.selected.every((part) => part.h)) items.push(['Solids', 'Solid Tools…', 'Blend'])
    if (desktop && p.h) items.push(['inspect', 'Inspect Solid…', 'Scan'])
  } else {
    items.push(
      ['all', 'Select All', 'SquareDashed', 'Ctrl A'],
      ['fit', 'Zoom Extents', 'Maximize', 'Shift Z'],
      ['Standard', 'Standard Views…', 'Frame'],
      ['Toolbars', 'Toolbars…', 'Grid3X3'],
    )
  }
  if (ed.scope.length) items.push(['exitGroup', 'Close Group', 'X', 'Esc'])
  menu('Context', new DOMRect(e.clientX, e.clientY), items)
})

function paint(color: string) {
  ed.finish = color
  if (ed.ids.length && ed.tool !== 'Paint')
    ed.edit(() =>
      ed.selected.forEach((p) => {
        p.finish = color
        delete p.faceFinishes
      }),
    )
  else ed.setTool('Paint')
}
function command(cmd: string, e?: MouseEvent, origin?: DOMRect) {
  const [op, arg] = cmd.split(':'),
    i = +arg,
    layer = ed.doc.layers[i]
  const selected = ed.selected
  if (menus[cmd]) {
    menu(cmd, origin ?? $('menus').getBoundingClientRect())
    return
  }
  switch (op) {
    case 'info':
      content.classList.remove('closed')
      folded.delete('Properties')
      ed.refresh()
      document.querySelector('aside')!.scrollTop = 0
      return
    case 'sameLayer':
    case 'sameMaterial': {
      const key = op === 'sameLayer' ? 'layer' : 'finish'
      if (!selected.length) return
      const matches = ed.visible.filter((p) => p[key] === selected[0][key])
      const groups = new Set(matches.map((p) => pathOf(p)[ed.scope.length]).filter(Boolean))
      const ids = new Set(matches.map((p) => p.id))
      ed.ids = ed.visible
        .filter((p) => ids.has(p.id) || groups.has(pathOf(p)[ed.scope.length]))
        .map((p) => p.id)
      ed.update()
      return
    }
    case 'largeTools':
    case 'labels':
      ed.largeTools = op === 'largeTools'
      try {
        localStorage.setItem('openform.toolbar', op)
      } catch {
        notice('Toolbar preference applies to this session')
      }
      ed.refresh()
      return
    case 'BackEdges':
      v.backEdges = !v.backEdges
      if (v.backEdges) v.edges = true
      break
    case 'component':
      if (!selected.length) {
        notice('Select geometry first')
        return
      }
      promptFor(
        'Make Component · name',
        selected.length === 1 ? selected[0].name : 'Component',
        (name) => {
          ed.edit(() => {
            if (selected.length > 1) regroup(ed.doc, selected, ed.scope, false)
            ed.makeComponent()
            for (const p of ed.selected) p.name = name
          })
        },
      )
      return
    case 'commands':
      showCommands()
      return
    case 'tool':
      ed.setTool(tools[i])
      return
    case 'cancel':
      modal.close()
      return
    case 'new':
    case 'demo':
      ask(
        op === 'new' ? 'New model' : 'Load Cedar House',
        '<p>This replaces the current workspace. You can undo it during this session. Save a project file first to keep a separate copy.</p>',
        op === 'new' ? 'New model' : 'Load example',
        () => {
          setFilter('')
          ed.start(op === 'new')
          ed.setTool('Select')
        },
      )
      return
    case 'rename':
      promptFor('Rename model', ed.doc.title, (s) => ed.edit(() => (ed.doc.title = s)))
      return
    case 'axesSetup': {
      const [x, y, z] = ed.doc.axes?.origin ?? [0, 0, 0]
      ask(
        'Drawing axes',
        `<label>Origin X, Y, Z<input value="${x}, ${z}, ${y}" required></label><label>Rotation about vertical (°)<input type="number" step="any" required value="${ed.doc.axes?.angle ?? 0}"></label><p>Sets the horizontal drawing plane, snap grid and arrow locks. Properties stay in world coordinates.</p><button type="button" id="resetAxes">Reset to world axes</button>`,
        'Apply',
        ([origin, a]) => {
          const [x, z, y] = origin.split(',').map(lengthInMeters)
          if (y === undefined) throw Error('Provide X, Y, Z')
          v.axes.visible = true
          ed.edit(() => {
            ed.doc.axes = { origin: [x, y, z], angle: Number(a) }
          })
        },
      )
      $('resetAxes').onclick = () => {
        ed.edit(() => delete ed.doc.axes)
        modal.close()
      }
      return
    }
    case 'terrain':
      promptFor('Terrain width, depth, grid spacing', '12, 10, 0.5', (s) => {
        const [w, d, step] = s.split(',').map(lengthInMeters)
        const spec = terrain(w, d, step)
        ed.setTool('Select')
        ed.edit(() => {
          ed.ids = [ed.add({ ...spec, finish: '#97ab76' }).id]
        })
        v.history.push(v.state())
        v.frameView('Iso', ed.ids)
        ed.refresh()
      })
      return
    case 'stamp':
    case 'brush':
      ask(
        op === 'stamp' ? 'Stamp level pad' : 'Sculpt terrain',
        `<label>Radius<input required value="2 m"></label><label>${op === 'stamp' ? 'Pad elevation' : 'Rise per click'}<input required value="0.5 m"></label>`,
        'Use brush',
        ([r, h]) => {
          const radius = lengthInMeters(r)
          if (radius <= 0) throw Error('Enter a positive radius')
          ed.brush = { radius, rise: lengthInMeters(h), stamp: op === 'stamp' }
          ed.setTool('Sculpt')
        },
      )
      return
    case 'travel':
      if (!selected.length) {
        notice('Select a part to give it an action')
        return
      }
      promptFor('Toggle travel X, Y, Z', '0, 300 mm, 0', (raw) => {
        const [x, z, y] = raw.split(',').map(lengthInMeters)
        if (y === undefined) throw Error('Provide three offsets')
        ed.edit(() => selected.forEach((p) => (p.travel = x || y || z ? [x, y, z] : undefined)))
        ed.setTool('Interact')
      })
      return
    case 'text':
      promptFor('Text label', ed.caption, (s) => {
        ed.caption = s
        ed.setTool('Text')
      })
      return
    case 'text3d':
      ask(
        '3D text',
        '<label>Text<input value="OpenForm" maxlength="64" required></label><label>Capital height<input value="200 mm" required></label><label>Extrusion depth<input value="20 mm" required></label><label>Baseline origin X, Y, Z<input value="0, 0, 0" required></label><p>Creates an upright mesh from Latin outlines. Use Move and Rotate to place the sign.</p>',
        'Create',
        ([text, height, depth, origin]) => {
          const spec = lettering(text, lengthInMeters(height), lengthInMeters(depth))
          const [x, z, y] = origin.split(',').map(lengthInMeters)
          if (y === undefined) throw Error('Provide X, Y, Z')
          ed.setTool('Select')
          ed.edit(() => {
            ed.ids = [ed.add({ ...spec, x: spec.x! + x, y: spec.y! + y, z: spec.z! + z }).id]
          })
          v.history.push(v.state())
          v.frameView('Front', ed.ids)
          ed.refresh()
        },
      )
      return
    case 'flip': {
      if (!selected.length) {
        notice('Select parts to mirror')
        return
      }
      ask(
        'Flip selection',
        '<label>Mirror across center along<select><option>X</option><option>Y</option><option>Z</option></select></label><p>Mirrored parts become unique. Primitive face overrides reset to the base finish.</p>',
        'Flip',
        ([axis]) => {
          const bounds = new T.Box3()
          for (const part of selected) bounds.expandByObject(v.objects.get(part.id)!, true)
          ed.edit(() =>
            flip(ed.doc, selected, bounds.getCenter(new T.Vector3()), 'XZY'.indexOf(axis)),
          )
        },
      )
      return
    }
    case 'offset': {
      if (selected.length !== 1) {
        notice('Select a rectangle, polygon or circle')
        return
      }
      const base = selected[0]
      promptFor('Offset distance · negative for inset', '-100 mm', (raw) => {
        void applyOffset(ed, base, lengthInMeters(raw))
      })
      return
    }
    case 'follow':
      ed.edit(() => {
        const path = ed.selected.find((p) => p.kind === 'line')
        const profile = ed.selected.find((p) => p.kind !== 'line')
        if (!path || !profile || ed.selected.length !== 2)
          throw Error('Select a section and a line or arc path')
        const spec = alongPath(profile, path)
        ed.remove()
        ed.ids = [addPart(ed.doc, { ...spec, ...membership(commonScope([profile, path])) }).id]
      })
      return
    case 'mergeFaces':
      ed.edit(() => {
        ed.ids = dissolve(ed.doc, ed.selected)
      })
      return
    case 'faces':
      ed.edit(() => {
        ed.ids = stitch(ed.doc, ed.selected, ed.finish, true)
      })
      return
    case 'inspect':
      inspectSelection()
      return
    case 'open':
      if (desktop) {
        void openNativeFile()
          .then((f) => {
            if (f) return readFile(f)
          })
          .catch(notice)
        return
      }
      file.click()
      return
    case 'saveAs':
    case 'save':
      ed.cancel()
      if (desktop) {
        void native<string | null>('save', {
          name: ed.doc.title + '.openform',
          data: ed.snapshot(),
          choose: op === 'saveAs',
        })
          .then((name) => {
            if (name) notice('Saved ' + name)
          })
          .catch(notice)
        return
      }
      download(ed.doc.title + '.openform', ed.snapshot(), 'application/json')
      notice('Project downloaded')
      return
    case 'dxf': {
      const items = ed.visible.map((p) => {
        const g = worldGeometry(p),
          flat = g.index ? g.toNonIndexed() : g
        const vertices = Array.from(flat.getAttribute('position').array)
        flat.dispose()
        if (flat !== g) g.dispose()
        return [p.layer, p.kind === 'line', vertices]
      })
      native<string | null>('dxf', { name: ed.doc.title + '.dxf', items })
        .then((saved) => {
          if (saved) notice('Exported ' + saved)
        })
        .catch(notice)
      return
    }
    case 'glb':
    case 'obj':
    case 'stl':
      exportModel(ed.doc.title, ed.visible, op).catch(notice)
      return
    case 'plan':
      ask(
        'Section drawing',
        '<label>Cut perpendicular to<select><option>Z</option><option>X</option><option>Y</option></select></label><label>Plane position<input value="1.5 m" required></label><p>Export visible cross sections and overall dimensions as a 1:100 vector drawing. Choose Z for a floor plan.</p>',
        'Export SVG',
        ([axis, value]) => {
          const offset = lengthInMeters(value)
          const plane = new T.Plane(
            new T.Vector3(+(axis === 'X'), +(axis === 'Z'), +(axis === 'Y')),
            -offset,
          )
          const lines = sectionLines(ed.visible, plane)
          download(
            ed.doc.title + '-section.svg',
            sectionSvg(lines, ed.doc.title + ' · ' + axis + ' = ' + offset + ' m'),
            'image/svg+xml',
          )
        },
      )
      return
    case 'list':
      download(ed.doc.title + '-parts.csv', '\ufeff' + partsList(ed.visible), 'text/csv')
      return
    case 'png':
      void v
        .snapshotImage()
        .then((blob) => download(ed.doc.title + '.png', blob, 'image/png'))
        .catch(notice)
      return
    case 'undo':
    case 'redo':
      ed.undo(op === 'redo')
      return
    case 'delete':
      ed.edit(() => ed.remove())
      return
    case 'copy':
      ed.edit(() => ed.duplicate())
      return
    case 'all':
      ed.cancel()
      ed.ids = ed.visible.map((p) => p.id)
      break
    case 'editGroup':
      ed.enterGroup()
      return
    case 'exitGroup':
      ed.exitGroup(arg === undefined ? undefined : i)
      return
    case 'group':
    case 'ungroup':
      ed.edit(() => regroup(ed.doc, selected, ed.scope, op === 'ungroup'))
      return
    case 'linked':
      ed.edit(() => ed.linkedCopy())
      return
    case 'unique':
      ed.edit(() => ed.selected.forEach((p) => delete p.component))
      return
    case 'rotate3d': {
      if (!selected.length) {
        notice('Select objects to rotate')
        return
      }
      ask(
        'Rotate around axis',
        '<label>World axis<select><option>X</option><option>Y</option><option>Z</option></select></label><label>Angle in degrees<input type="number" step="any" value="90" required></label>',
        'Rotate',
        ([axis, angle]) => {
          const direction = new T.Vector3(+(axis === 'X'), +(axis === 'Z'), +(axis === 'Y'))
          const rotation = new T.Quaternion().setFromAxisAngle(
            direction,
            (Number(angle) * Math.PI) / 180,
          )
          const bounds = new T.Box3()
          for (const p of selected) bounds.expandByObject(v.objects.get(p.id)!)
          const center = bounds.getCenter(new T.Vector3())
          ed.edit(() =>
            ed.selected.forEach((p) => {
              const obj = v.objects.get(p.id)!
              const base = obj.position.clone().sub(center).applyQuaternion(rotation).add(center)
              p.q = rotation.clone().multiply(obj.quaternion).normalize().toArray()
              p.angle = 0
              p.x = base.x
              p.y = base.y
              p.z = base.z
            }),
          )
        },
      )
      return
    }
    case 'array':
      if (!selected.length) {
        notice('Select objects first')
        return
      }
      ask(
        'Linear array',
        '<label>Additional copies<input type="number" value="4" min="1" max="200" required></label><label>Step along X, Y, Z<input value="1 m, 0, 0" required></label>',
        'Create copies',
        ([n, steps]) => {
          const [x, z, y] = steps.split(',').map(lengthInMeters)
          if (y === undefined) throw Error('Enter three step values')
          ed.edit(() => ed.duplicate(+n, new T.Vector3(x, y, z)))
        },
      )
      return
    case 'box':
    case 'cylinder': {
      const cylinder = op === 'cylinder'
      ask(
        cylinder ? 'Create cylinder' : 'Create box',
        `<label>${cylinder ? 'Diameter, height' : 'Width, depth, height'}<input value="${cylinder ? '1, 2' : '3, 2, 2.5'}" required></label><label>Base center X, Y, Z<input value="0, 0, 0" required></label><p>Lengths default to meters. You can also use mm, cm, ft or in.</p>`,
        'Create',
        ([size, offset]) => {
          const [w, d, h] = size.split(',').map(lengthInMeters),
            [x, z, y] = offset.split(',').map(lengthInMeters)
          if (!(w > 0 && d > 0 && (cylinder || h > 0)) || y === undefined)
            throw Error('Check sizes and center coordinates')
          ed.edit(() => {
            ed.ids = [
              ed.add({
                kind: cylinder ? 'circle' : 'box',
                name: cylinder ? 'Cylinder' : 'Box',
                w,
                d: cylinder ? w : d,
                h: cylinder ? d : h,
                x,
                y,
                z,
              }).id,
            ]
          })
          ed.setTool('Select')
        },
      )
      return
    }
    case 'walls':
    case 'loft':
    case 'revolve': {
      ed.cancel()
      const p = ed.selected[0],
        type = op as ProfileOp
      if (ed.selected.length !== 1 || !['path', 'circle', 'box'].includes(p.kind)) {
        notice('Select one rectangle, circle or closed polygon first')
        return
      }
      const [title, labels, defaults, desc] = {
        walls: [
          'Offset walls',
          ['Wall thickness', 'Height'],
          ['0.15 m', String(p.h || 2.8)],
          'Creates an open ring inside the selected outline.',
        ],
        loft: [
          'Taper and twist',
          ['Height', 'Top scale factor', 'Twist in degrees'],
          [String(p.h || 2), '0.6', '0'],
          'Extrudes the base with a scaled or rotated top.',
        ],
        revolve: [
          'Revolve',
          ['Distance to axis', 'Sweep in degrees'],
          ['0 m', '360'],
          'The profile width becomes the radius and depth becomes the height. The axis passes through the base center at zero offset from the inner edge.',
        ],
      }[type] as [string, string[], string[], string]
      ask(
        title,
        labels
          .map((l, j) => `<label>${l}<input value="${defaults[j]}" required></label>`)
          .join('') +
          '<p>' +
          desc +
          '</p>',
        'Create solid',
        (values) => {
          const [a, b, c = 0] = values.map(lengthInMeters)
          if (
            (type === 'revolve' ? a < 0 || b > 360 : a <= 0) ||
            b <= 0 ||
            Math.abs(c) > 720 ||
            (type === 'loft' && b > 100)
          )
            throw Error('Check the dimensions and angles')
          const before = ed.snapshot()
          void sweep(p, type, a, b, c)
            .then((spec) => {
              if (before !== ed.snapshot()) throw Error('The model changed. Try again.')
              ed.edit(() => {
                ed.doc.parts = ed.doc.parts.filter((part) => part.id !== p.id)
                const part = addPart(ed.doc, {
                  ...spec,
                  name: title,
                  ...membership(pathOf(p)),
                  layer: p.layer,
                  finish: p.finish,
                  id: p.id,
                })
                ed.ids = [part.id]
              })
            })
            .catch(notice)
        },
      )
      return
    }
    case 'add':
    case 'shell':
    case 'trim':
    case 'split':
    case 'subtract':
    case 'intersect':
      void ed.boolean(op)
      return
    case 'matchPhoto':
      photo.open()
      return
    case 'editPhoto':
      photo.edit()
      return
    case 'zoomPhoto':
      photo.reset()
      return
    case 'clearPhoto':
      photo.clear()
      return
    case 'previous':
    case 'next': {
      ed.setTool('Select')
      const state = v.history.step(v.state(), op === 'next')
      if (state) v.restore(state)
      else notice('No more camera views in this direction')
      ed.refresh()
      return
    }
    case 'nav':
      ed.setNavigation(arg as NavigationTool)
      return
    case 'position':
      promptFor('Eye height above surface', ed.eyeHeight + ' m', (s) => {
        const height = lengthInMeters(s)
        if (height < 0) throw Error('Use a positive camera height')
        ed.eyeHeight = height
        ed.setNavigation('Position Camera')
      })
      return
    case 'shiftLens':
      promptFor('Two-point lens shift · percent', Math.round(v.shift * 1000) / 10 + '%', (s) => {
        const value = Number(s.replace(/%$/, '')) / 100
        if (!Number.isFinite(value) || Math.abs(value) > 1) throw Error('Enter −100% to 100%')
        ed.setTool('Select')
        v.history.push(v.state())
        v.shiftLens(value)
        ed.refresh()
      })
      return
    case 'lens':
      promptFor('Vertical field of view', v.fov + '°', (s) => {
        const angle = Number(s.replace(/°$/, ''))
        if (!(angle >= 5 && angle <= 120)) throw Error('Enter 5° to 120°')
        v.history.push(v.state())
        v.lens(angle)
        ed.refresh()
      })
      return
    case 'angles': {
      const dir = v.camera.position.clone().sub(v.controls.target).normalize()
      const deg = (a: number) => Math.round((a * 1800) / Math.PI) / 10
      ask(
        'Camera angle',
        `<label>Azimuth from front (°)<input type="number" step="any" required value="${deg(Math.atan2(dir.x, dir.z))}"></label><label>Elevation (°)<input type="number" step="any" min="-90" max="90" required value="${deg(Math.asin(dir.y))}"></label><p>Positive azimuth moves toward the right side. The view will fit the visible model.</p>`,
        'Apply',
        ([a, b]) => {
          const az = (Number(a) * Math.PI) / 180,
            el = (Number(b) * Math.PI) / 180
          v.history.push(v.state())
          v.frameView(
            undefined,
            undefined,
            new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)),
          )
          ed.refresh()
        },
      )
      return
    }
    case 'fit':
    case 'focus':
    case 'view':
      v.history.push(v.state())
      v.frameView(op === 'view' ? arg : undefined, op === 'focus' ? ed.ids : undefined)
      ed.refresh()
      return
    case 'Parallel':
    case 'Perspective':
    case 'TwoPoint':
      v.history.push(v.state())
      if (op === 'TwoPoint') v.level()
      else v.project(op)
      break
    case 'panel':
      content.classList.toggle('closed')
      requestAnimationFrame(() => v.frameView())
      return
    case 'saveView':
      promptFor('Save view', 'View ' + ((ed.doc.views?.length ?? 0) + 1), (name) =>
        ed.edit(() => {
          const views = (ed.doc.views ??= [])
          const scene = {
            name,
            ...v.state(),
            hidden: ed.doc.layers.filter((l) => l.hidden).map((l) => l.name),
          }
          const old = views.findIndex((s) => s.name === name)
          if (old < 0) views.push(scene)
          else views[old] = scene
        }),
      )
      return
    case 'recall': {
      const scene = ed.doc.views![i]
      ed.edit(() => {
        ed.doc.layers.forEach((l) => (l.hidden = scene.hidden.includes(l.name)))
        v.history.push(v.state())
        v.restore(scene)
      })
      return
    }
    case 'clearViews':
      ask(
        'Remove saved views',
        '<p>Remove all camera bookmarks from this document?</p>',
        'Remove all',
        () => ed.edit(() => delete ed.doc.views),
      )
      return
    case 'section':
      ask(
        'Section plane',
        '<label>Cut along<select><option>Z</option><option>X</option><option>Y</option><option>Off</option></select></label><label>Keep geometry below<input value="2 m"></label><p>View only. Exports keep the complete solids.</p>',
        'Apply',
        ([axis, value]) => {
          v.section =
            axis === 'Off'
              ? undefined
              : new T.Plane(
                  new T.Vector3(+(axis === 'X'), +(axis === 'Z'), +(axis === 'Y')).negate(),
                  lengthInMeters(value),
                )
          v.render(true)
        },
      )
      return
    case 'annotations':
      v.showAnnotations = !v.showAnnotations
      break
    case 'dimension': {
      const mark = ed.doc.dimensions?.[i]
      if (!mark) return
      ed.cancel()
      const remove = () => ed.edit(() => ed.doc.dimensions!.splice(i, 1))
      if (ed.tool === 'Eraser') {
        remove()
        return
      }
      if (mark.caption) {
        ask(
          'Text label',
          `<label>Text<input required maxlength="100" value="${esc(mark.caption)}"></label><label>Horizontal offset (px)<input type="number" min="-4096" max="4096" required value="${mark.dx}"></label><label>Vertical offset (px)<input type="number" min="-4096" max="4096" required value="${mark.offset}"></label><button type="button" id="deleteNote">Remove label</button>`,
          'Apply',
          ([s, x, y]) =>
            ed.edit(() => {
              mark.caption = s
              mark.dx = Number(x)
              mark.offset = Number(y)
            }),
        )
        $('deleteNote').onclick = () => {
          modal.close()
          remove()
        }
        return
      }
      ask(
        'Dimension',
        `<label>Display units<select>${dimensionUnits.map((u) => `<option value="${u}" ${u === mark.unit ? 'selected' : ''}>${u === 'ft-in' ? 'Feet and inches (1/16″)' : u}</option>`).join('')}</select></label><label>Label offset in pixels<input type="number" min="-4096" max="4096" required value="${mark.offset}"></label><button id="deleteDimension" type="button">Remove dimension</button>`,
        'Apply',
        ([unit, offset]) =>
          ed.edit(() => {
            mark.unit = unit as DimensionUnit
            mark.offset = Number(offset)
          }),
      )
      $('deleteDimension').onclick = () => {
        modal.close()
        remove()
      }
      return
    }
    case 'dims':
      v.dimensions = !v.dimensions
      break
    case 'guides':
      v.showGuides = !v.showGuides
      break
    case 'deleteGuides':
      ed.edit(() => delete ed.doc.guides)
      return
    case 'Grid':
      v.grid.visible = !v.grid.visible
      break
    case 'Axes':
      v.axes.visible = !v.axes.visible
      break
    case 'Edges':
      v.edges = !v.edges
      break
    case 'Shadows':
      v.sun.castShadow = !v.sun.castShadow
      break
    case 'style':
      v.style = arg
      break
    case 'fold':
      if (folded.has(arg)) folded.delete(arg)
      else folded.add(arg)
      break
    case 'snap':
      ed.snapping = !ed.snapping
      break
    case 'step':
      ed.snapping = i !== 0
      if (i !== 0) ed.spacing = Math.max(0, i)
      break
    case 'paint':
      paint(arg)
      return
    case 'custom':
      ask('Custom color', `<input type="color" value="${ed.finish}">`, 'Use color', ([color]) =>
        paint(color),
      )
      return
    case 'search':
      if (filter) setFilter('')
      else
        promptFor('Find object', '', (s) => {
          setFilter(s)
          ed.refresh()
        })
      break
    case 'expand':
      if (expanded.has(layer.name)) expanded.delete(layer.name)
      else expanded.add(layer.name)
      break
    case 'layer':
      ed.cancel()
      if (!layer.hidden) {
        ed.layer = layer.name
        ed.ids = ed.visible.filter((p) => p.layer === layer.name).map((p) => p.id)
      }
      break
    case 'active':
      ed.layer = layer.name
      layer.hidden = false
      ed.persist()
      break
    case 'pick': {
      const p = ed.doc.parts.find((p) => p.id === i)!
      if (!ed.visible.includes(p)) {
        notice('Show the layer first')
        return
      }
      ed.cancel()
      ed.select(p, e?.shiftKey, true)
      return
    }
    case 'hide':
      ed.edit(() => (layer.hidden = !layer.hidden))
      return
    case 'addLayer':
    case 'renameLayer':
      promptFor(op === 'addLayer' ? 'New layer' : 'Rename layer', layer?.name ?? '', (name) => {
        if (ed.doc.layers.some((l) => l.name === name)) throw Error('Choose a unique name')
        ed.edit(() => {
          if (layer) {
            ed.doc.parts.filter((p) => p.layer === layer.name).forEach((p) => (p.layer = name))
            layer.name = name
          } else ed.doc.layers.push({ name, hidden: false })
          ed.layer = name
          expanded.add(name)
        })
      })
      return
    case 'deleteLayer':
      ed.edit(() => {
        if (ed.doc.layers.length < 2) throw Error('Keep at least one layer')
        ed.doc.layers.splice(i, 1)
        ed.doc.parts
          .filter((p) => p.layer === layer.name)
          .forEach((p) => (p.layer = ed.doc.layers[0].name))
      })
      return
    case 'help':
      ask(
        'Getting started',
        '<p>Choose File → New model for a blank workspace. Press R, click a corner, then type 4, 3 and press Enter. Press P, click the face and enter 2.5 to extrude it.</p><p>Middle-drag to orbit, Shift+middle-drag to pan and scroll to zoom. Press Shift+Z to fit. F offsets a face. Use Shift-click for multiple objects and Alt-click for one group member.</p><p>For openings, select the wall, then Shift-click an overlapping cutter. Choose Tools → Solid tools → Subtract from first.</p><p>Save project writes an editable file. Keep a separate copy of important models.</p>',
        'Got it',
        () => {},
        true,
      )
      return
    case 'shortcuts':
      ask(
        'Keyboard shortcuts',
        tools.map((t, j) => `<div class="shortcut">${t}<b>${keys[j]}</b></div>`).join('') +
          '<p>Shift+Z fits the model. Shift+W zooms to a window. G makes a component. K toggles back edges. Shift+S opens search. Escape cancels a gesture. Delete removes selection. Ctrl+Z undoes the last edit.</p>',
        'Close',
        () => {},
        true,
      )
      return
    case 'about':
      ask(
        'OpenForm 0.2',
        '<p>An independent open-source 3D modeler. The editor works locally, including file conversions. Project code is available under the MIT license.</p><p>Built with Rust, Three.js, Manifold, Inter and Lucide.</p><details><summary>Licenses and credits</summary><pre style="white-space:pre-wrap;user-select:text">' +
          esc(license + '\n\n' + notices) +
          '</pre></details>',
        'Close',
        () => {},
        true,
      )
      return
  }
  ed.update()
}
document.addEventListener('pointerdown', (e) => {
  if (!popup.contains(e.target as Node)) popup.hidden = true
})
document.addEventListener('click', (e) => {
  const element = (e.target as HTMLElement).closest<HTMLElement>(
    '[data-action],[data-view],[data-pick]',
  )
  const origin = element?.getBoundingClientRect()
  popup.hidden = true
  if (element)
    command(
      element.dataset.pick ?? element.dataset.action ?? 'view:' + element.dataset.view,
      e,
      origin,
    )
})
$('side').addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement
  const key = input.dataset.field
  if (!key) return
  ed.edit(() => {
    for (const p of ed.selected) {
      if (key === 'name' || key === 'layer') p[key] = input.value.trim()
      else if (key === 'angle') p.angle = Number(input.value)
      else if (
        key === 'w' ||
        key === 'd' ||
        key === 'h' ||
        key === 'x' ||
        key === 'y' ||
        key === 'z'
      ) {
        const value = lengthInMeters(input.value)
        if (p.kind === 'line' && key === 'h' && value !== 0)
          throw Error('Close the profile before extruding')
        p[key] = value
      }
    }
  })
})
file.onchange = async () => {
  const f = file.files?.[0]
  file.value = ''
  if (f) await readFile(f)
}
async function readFile(f: File) {
  try {
    if (f.size > 65_000_000) throw Error('Open a file smaller than 65 MB')
    if (desktop && /\.dxf$/i.test(f.name)) {
      const drawing = await native<DxfDrawing>('readDxf', { data: await f.text() })
      const specs = dxfParts(drawing)
      ed.edit(() => {
        ed.ids = specs.map((spec) => {
          const existing = ed.doc.layers.find((l) => l.name === spec.layer)
          if (existing) existing.hidden = false
          else ed.doc.layers.push({ name: spec.layer, hidden: false })
          return addPart(ed.doc, { ...spec, ...membership(ed.scope) }).id
        })
        if (drawing.skipped)
          notice(`Skipped ${drawing.skipped} unsupported or paper-space entities`)
      })
      v.frameView(undefined, ed.ids)
    } else if (/\.(obj|stl|dae|glb)$/i.test(f.name)) {
      const imported = await importModel(f)
      ed.edit(() => {
        ed.ids = imported.map((spec) => ed.add(spec).id)
      })
      v.frameView(undefined, ed.ids)
    } else {
      const doc = parseProject(await f.text())
      setFilter('')
      ed.load(doc)
      ed.setTool('Select')
    }
  } catch (error) {
    notice('Could not open file. ' + (error as Error).message)
  }
}
window.addEventListener('keydown', (e) => {
  if (modal.open) return
  const input = e.target as HTMLElement
  if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) {
    if (e.key === 'Enter') {
      e.preventDefault()
      const value = input.value
      input.blur()
      if (input === measure) ed.applyMeasurement(value)
    }
    if (e.key === 'Escape') {
      input.blur()
      ed.cancel()
      ed.update()
    }
    return
  }
  const key = e.key.toUpperCase()
  if (
    (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(e.key)) ||
    (e.shiftKey && key === 'Z' && !e.ctrlKey && !e.metaKey)
  ) {
    e.preventDefault()
    command(key === 'Z' ? 'fit' : e.key === 'ArrowLeft' ? 'previous' : 'next')
    return
  }
  if (e.ctrlKey || e.metaKey) {
    const action: Record<string, string> = {
      K: 'commands',
      Z: e.shiftKey ? 'redo' : 'undo',
      Y: 'redo',
      A: 'all',
      S: e.shiftKey ? 'saveAs' : 'save',
      O: 'open',
      N: 'new',
      D: 'copy',
      G: e.shiftKey ? 'ungroup' : 'group',
    }
    if (action[key]) {
      e.preventDefault()
      command(action[key])
    }
    return
  }
  if (e.key === 'Escape') {
    if (!popup.hidden) {
      popup.hidden = true
      return
    }
    if (!ed.nav && ed.scope.length && ed.tool === 'Select') {
      ed.exitGroup()
      return
    }
    ed.setTool('Select')
    ed.select()
    v.render()
    return
  }
  if (key === 'DELETE' || key === 'BACKSPACE') {
    command('delete')
    return
  }
  if (e.shiftKey && ['I', 'B'].includes(key)) {
    e.preventDefault()
    if (key === 'I') ed.setTool('Interact')
    else command('brush')
    return
  }
  if (e.shiftKey && key === 'T') {
    e.preventDefault()
    command('text')
    return
  }
  if (e.shiftKey && e.code === 'Space') {
    e.preventDefault()
    ed.setTool('Lasso')
    return
  }
  if (e.shiftKey) {
    const actions: Record<string, string> = {
      W: 'nav:Zoom Window',
      S: 'commands',
      G: 'tool:15',
      K: 'tool:21',
      F: 'offset',
    }
    if (actions[key]) {
      e.preventDefault()
      command(actions[key])
      return
    }
  }
  if (key === 'G' || key === 'K') {
    e.preventDefault()
    command(key === 'G' ? 'component' : 'BackEdges')
    return
  }
  if (key === '?') {
    command('shortcuts')
    return
  }
  if (/^[.0-9+-]$/.test(key) || (ed.tool === 'Move' && ['X', '*', '/'].includes(key))) {
    measure.focus()
    measure.select()
    return
  }
  const i = keys.indexOf(e.code === 'Space' ? 'Space' : key)
  if (i >= 0) {
    e.preventDefault()
    ed.setTool(tools[i])
  }
})
function showCommands() {
  const all = Object.entries(menus).flatMap(([group, options]) =>
    options
      .filter(([cmd]) => !menus[cmd])
      .map(([cmd, name, svg, key]) => ({ cmd, name, svg, key, group })),
  )
  tools.forEach((name, i) =>
    all.push({
      name,
      cmd: name === 'Text' ? 'text' : 'tool:' + i,
      svg: 'MousePointerClick',
      key: keys[i],
      group: 'Tools',
    }),
  )
  modal.innerHTML =
    '<h2>Find a command</h2><input id="query" placeholder="Search tools and commands" aria-label="Search tools and commands"><div id="command-list"></div>'
  const list = $('command-list'),
    input = $<HTMLInputElement>('query')
  let index = 0
  function results() {
    const query = input.value.toLowerCase().trim()
    const matches = all.filter(({ name, group }) =>
      (name + ' ' + group).toLowerCase().includes(query),
    )
    index = (index + matches.length) % (matches.length || 1)
    list.innerHTML =
      matches
        .map(
          ({ name, cmd, key, svg, group }, i) =>
            `<button data-run="${cmd}" class="${index === i ? 'selected' : ''}">${icon(svg || 'Box', 16)}${esc(name)}<small>${key || group}</small></button>`,
        )
        .join('') || '<p>No matching commands</p>'
    list.querySelector('.selected')?.scrollIntoView({ block: 'nearest' })
  }
  input.oninput = () => {
    index = 0
    results()
  }
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      list.querySelector<HTMLButtonElement>('.selected')?.click()
    }
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      index += e.key === 'ArrowDown' ? 1 : -1
      results()
    }
  }
  list.onclick = (e) => {
    const cmd = (e.target as HTMLElement).closest('button')?.dataset.run
    if (cmd) {
      e.stopPropagation()
      modal.close()
      command(cmd)
    }
  }
  modal.showModal()
  results()
  input.focus()
}
