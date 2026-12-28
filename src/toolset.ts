import { tools, type Editor } from './editor'
type Item = [string, string, string, string?]
// The ordering is by modeling task. A row contains two adjacent tools.
const groups: [string, Item[]][] = [
  [
    'Selection',
    [
      ['tool:0', 'Select', 'MousePointer2', 'Space'],
      ['tool:18', 'Lasso', 'Lasso', 'Shift Space'],
      ['component', 'Make Component', 'Component', 'G'],
      ['tool:9', 'Eraser', 'Eraser', 'E'],
      ['tool:8', 'Paint Bucket', 'PaintBucket', 'B'],
      ['tool:23', 'Tag', 'Tag', 'Y'],
    ],
  ],
  [
    'Drawing',
    [
      ['tool:1', 'Line', 'Pencil', 'L'],
      ['tool:17', 'Freehand', 'Free', 'J'],
      ['tool:2', 'Rectangle', 'RectangleHorizontal', 'R'],
      ['tool:19', 'Rotated Rectangle', 'Tilt', 'U'],
      ['tool:3', 'Circle', 'Circle', 'C'],
      ['tool:15', 'Polygon', 'Pentagon', 'Shift G'],
      ['tool:21', 'Arc from Center', 'Arc', 'Shift K'],
      ['tool:14', '2-Point Arc', 'Arc2', 'A'],
      ['tool:24', '3-Point Arc', 'Arc3', 'N'],
      ['tool:22', 'Pie', 'Pie', 'I'],
    ],
  ],
  [
    'Modification',
    [
      ['tool:5', 'Move', 'Move', 'M'],
      ['tool:4', 'Push/Pull', 'Push', 'P'],
      ['tool:6', 'Rotate', 'RotateCw', 'Q'],
      ['follow', 'Follow Me', 'Sweep'],
      ['tool:7', 'Scale', 'Scale', 'S'],
      ['tool:28', 'Offset', 'Inset', 'F'],
      ['flip', 'Flip', 'FlipHorizontal'],
      ['tool:26', 'Interact', 'MousePointerClick', 'Shift I'],
    ],
  ],
  [
    'Construction',
    [
      ['tool:10', 'Tape Measure', 'Tape', 'T'],
      ['tool:16', 'Dimensions', 'Distance', 'D'],
      ['tool:20', 'Protractor', 'Angle', 'V'],
      ['text', 'Text', 'Text', 'Shift T'],
      ['axesSetup', 'Axes', 'Axes'],
      ['text3d', '3D Text', 'Letters'],
    ],
  ],
  [
    'Navigation',
    [
      ['tool:11', 'Orbit', 'Orbit', 'O'],
      ['tool:12', 'Pan', 'Hand', 'H'],
      ['tool:13', 'Zoom', 'ZoomIn', 'Z'],
      ['nav:Zoom Window', 'Zoom Window', 'Scan', 'Shift W'],
      ['fit', 'Zoom Extents', 'Maximize', 'Shift Z'],
      ['previous', 'Previous view', 'ArrowLeft', 'Alt ←'],
      ['position', 'Position Camera', 'Camera'],
      ['nav:Look Around', 'Look Around', 'Eye'],
      ['nav:Walk', 'Walk', 'Footprints'],
      ['section', 'Section Plane', 'Slice'],
    ],
  ],
]
const dot = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="1.65" stroke="none" fill="var(--mark)"/>`
const line = (d: string) => `<path d="${d}"/>`
const glyphs: Record<string, string> = {
  Free: line('M2 18Q3 9 8 8T11 15T16 12T22 5') + dot(2, 18) + dot(22, 5),
  Tilt: line('M2 11 18 4 22 13 6 20Z') + dot(2, 11) + dot(18, 4),
  Arc:
    line('M3 17A14 14 0 0 1 17 3') + '<path d="M3 17H17V3" stroke-dasharray="2 3"/>' + dot(17, 17),
  Arc2: line('M3 18Q12 -6 21 18') + dot(3, 18) + dot(21, 18),
  Arc3: line('M3 18Q12 -6 21 18') + dot(3, 18) + dot(12, 6) + dot(21, 18),
  Pie:
    '<path d="M4 20A16 16 0 0 1 20 4V20Z" fill="currentColor" fill-opacity=".23"/>' + dot(20, 20),
  Sweep: line('M3 6H12Q20 6 20 14V19H14V14Q14 12 12 12H3ZM14 17H20M6 6V12') + dot(3, 9),
  Scale:
    line('M4 4H20V20H4ZM8 16 16 8M11 8H16V13') +
    [4, 20].map((x) => [4, 20].map((y) => dot(x, y)).join('')).join(''),
  Inset: line('M2 4H22V20H2ZM7 9H17V15H7Z') + dot(7, 9),
  Tape:
    line('M2 12A8 8 0 1 1 18 12V19H9Q2 19 2 12ZM18 16H22V19H18M20 16V14') +
    '<circle cx="10" cy="11" r="3.5"/>',
  Distance: line('M3 5V18M21 5V18M3 11H21M7 8 3 11 7 14M17 8 21 11 17 14'),
  Angle: line('M2 18A10 10 0 0 1 22 18ZM12 18 20 4M6 12 8 14M12 8V11') + dot(12, 18),
  Text: line('M3 5H16M9.5 5V18M6 18H13M16 13H21V19') + dot(21, 19),
  Letters: line('M2 18 8 4 14 18M4 14H12M8 4H12L18 18H14M17 7H22V13H18M18 10H21'),
  Axes:
    '<path stroke="#e48862" d="M12 14 22 20"/><path stroke="#8ccc9b" d="M12 14 2 20"/><path stroke="#e4bd75" d="M12 14V2"/>' +
    dot(12, 14),
  Slice:
    line('M4 7 12 3 20 7V17L12 21 4 17ZM4 7 12 11 20 7M12 11V21') +
    '<path stroke="var(--mark)" d="M1 12 12 16 23 12"/>',
}
export function largeTools(ed: Editor, icon: (name: string, size: number) => string) {
  return groups
    .map(
      ([label, items]) =>
        `<div role="group" aria-label="${label}">${items
          .map(([cmd, name, key, shortcut]) => {
            const selected = cmd.startsWith('tool:')
              ? !ed.nav && ed.tool === tools[+cmd.slice(5)]
              : cmd === 'nav:' + ed.nav ||
                (cmd === 'position' && ed.nav === 'Position Camera') ||
                (cmd === 'text' && ed.tool === 'Text') ||
                (cmd === 'section' && !!ed.view.section)
            const title = name + (shortcut ? ' (' + shortcut + ')' : '')
            const svg = glyphs[key]
              ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${glyphs[key]}</svg>`
              : icon(key, 22)
            return `<button type="button" class="${selected ? 'active' : ''}" data-pick="${cmd}" data-glyph="${key}" aria-label="${name}" aria-pressed="${selected}" title="${title}">${svg}</button>`
          })
          .join('')}</div>`,
    )
    .join('')
}
