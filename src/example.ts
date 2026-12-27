import {
  addPart,
  white,
  oak,
  glass,
  black,
  lawn,
  concrete,
  walnut,
  water,
  leaf,
  graphite,
  sand,
  type Project,
} from './model'

export function villa() {
  const doc: Project = {
    version: 1,
    title: 'Cedar House',
    layers: ['Roof', 'Upper floor', 'Ground floor', 'Windows & doors', 'Terrace', 'Landscape'].map(
      (name) => ({ name, hidden: false }),
    ),
    parts: [],
  }
  function box(
    i: number,
    name: string,
    finish: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    return addPart(doc, { name, finish, x, y, z, w, h, d, layer: doc.layers[i].name })
  }
  function glazing(x: number, y: number, z: number, w: number, h: number, n: number, side = false) {
    function piece(
      name: string,
      c: string,
      u: number,
      b: number,
      width: number,
      height: number,
      depth: number,
    ) {
      box(
        3,
        name,
        c,
        x + (side ? 0 : u),
        y + b,
        z + (side ? u : 0),
        side ? depth : width,
        height,
        side ? width : depth,
      )
    }
    piece('Glazing', glass, 0, 0, w, h, 0.04)
    for (let j = 0; j <= n; j++) piece('Mullion', black, w * (j / n - 0.5), 0, 0.066, h, 0.135)
    for (const b of [0, h - 0.085]) piece('Frame', black, 0, b, w, 0.085, 0.135)
  }
  box(5, 'Site', concrete, 0, 0, 0, 16, 0.18, 12.6)
  box(5, 'Grass', lawn, 0, 0.18, 0, 16, 0.09, 12.6)
  box(4, 'Plinth', concrete, 0, 0.27, -0.65, 13, 0.28, 9.3)
  box(4, 'Terrace', white, 0, 0.55, -0.65, 13.2, 0.14, 9.5)
  box(2, 'Back wall', white, 0, 0.69, -4.5, 12, 2.96, 0.28)
  box(2, 'West wall', white, -5.86, 0.69, -1, 0.28, 2.96, 7.24)
  box(2, 'Interior wall', sand, -2, 0.69, -1.9, 7.8, 2.96, 0.18)
  box(2, 'Partition', white, 2, 0.69, -1, 0.18, 2.96, 5)
  box(2, 'Entry surround', oak, -4.4, 0.69, 2.54, 2.75, 2.96, 0.3)
  box(3, 'Pivot door', walnut, -4.24, 0.69, 2.715, 1.38, 2.78, 0.07)
  box(3, 'Handle', black, -3.77, 1.52, 2.8, 0.046, 1.16, 0.065)
  glazing(0.84, 0.69, 2.52, 7.72, 2.96, 6)
  box(2, 'Corner pier', white, 5.4, 0.69, 2.48, 1.35, 2.96, 0.38)
  glazing(5.9, 0.69, -0.96, 6.54, 2.96, 5, true)
  box(2, 'East pier', white, 5.92, 0.69, -4.26, 0.32, 2.96, 0.76)
  box(2, 'Canopy', white, 0, 3.65, -0.7, 13.25, 0.38, 8.76)
  box(2, 'Shadow reveal', graphite, 0, 3.59, -0.74, 13, 0.06, 8.56)
  for (const x of [-6.19, 6.19]) box(2, 'Column', white, x, 0.69, 3.3, 0.32, 2.96, 0.36)
  box(1, 'West return', white, -5.98, 4.03, -0.7, 0.38, 2.83, 8.76)
  box(1, 'Rear facade', white, -1.26, 4.03, -4.6, 9.36, 2.83, 0.28)
  box(1, 'Bedroom wall', sand, -0.8, 4.03, -1.1, 9, 2.83, 0.18)
  box(1, 'Cedar cladding', oak, -4.49, 4.03, 2.73, 2.62, 2.83, 0.26)
  for (let j = 0; j < 16; j++)
    box(1, 'Timber fin', oak, -5.7 + j * 0.16, 4.03, 2.97, 0.085, 2.83, 0.24)
  glazing(-0.21, 4.03, 2.04, 5.94, 2.83, 5)
  box(1, 'Balcony return', white, 2.95, 4.03, 2.7, 0.38, 2.83, 1.96)
  box(1, 'Studio end', oak, 3.56, 4.03, 0.735, 3.48, 2.83, 1.02)
  box(1, 'Studio back', oak, 3.56, 4.03, -4.0125, 3.48, 2.83, 0.985)
  box(1, 'Studio sill', oak, 3.56, 4.03, -1.6475, 3.48, 0.13, 3.745)
  box(1, 'Studio lintel', oak, 3.56, 6.68, -1.6475, 3.48, 0.18, 3.745)
  box(1, 'Studio partition', sand, 2.05, 4.03, -1.6475, 0.22, 2.83, 3.745)
  glazing(5.31, 4.16, -1.6475, 3.745, 2.52, 3, true)
  for (let j = 0; j < 10; j++)
    box(1, 'Privacy screen', oak, 3.34 + 0.2 * j, 4.03, 1.37, 0.095, 2.83, 0.33)
  box(1, 'Balustrade', glass, -0.18, 4.03, 3.52, 5.99, 1.02, 0.035)
  box(1, 'Handrail', black, -0.18, 5.05, 3.52, 5.99, 0.043, 0.055)
  for (let j = 0; j < 5; j++)
    box(1, 'Baluster', graphite, -3.16 + 1.49 * j, 4.03, 3.52, 0.03, 1.02, 0.05)
  box(0, 'Studio roof', graphite, 3.56, 6.86, -1.58, 4.1, 0.18, 6.3)
  box(0, 'Roof slab', white, -1.515, 6.86, -0.7, 9.31, 0.38, 8.76)
  box(0, 'Roof membrane', '#e3e2dd', -1.515, 7.24, -0.7, 8.93, 0.024, 8.38)
  for (const x of [-6.08, 3.05]) box(0, 'Parapet', white, x, 7.24, -0.7, 0.18, 0.14, 8.76)
  for (const z of [-4.99, 3.59]) box(0, 'Parapet', white, -1.515, 7.24, z, 8.95, 0.14, 0.18)
  for (let i = 0; i < 3; i++)
    box(4, 'Entry step', white, -3.87, 0.27 + 0.14 * i, 5.15 - i * 0.42, 3.44, 0.14, 0.46)
  box(4, 'Pool surround', concrete, 2.42, 0.27, 5.05, 8.42, 0.22, 2.3)
  box(4, 'Pool', water, 2.42, 0.49, 5.05, 8.04, 0.025, 1.92)
  for (const i of [0, 3])
    box(4, 'Coping', white, 2.42, 0.49, 4.03 + (i * 2.04) / 3, 8.42, 0.08, 0.14)
  for (const x of [-1.71, 6.55]) box(4, 'Coping', white, x, 0.49, 5.05, 0.16, 0.08, 1.92)
  for (let i = 0; i < 6; i++)
    box(4, 'Stone paver', concrete, 7.28, 0.27, 3.1 - 1.08 * i, 1, 0.07, 0.94)
  function bush(x: number, y: number, z: number, s: number, height: number, c: string) {
    box(5, 'Shrub', c, x, y, z, s, height, s).kind = 'bush'
  }
  for (let i = 0; i < 11; i++)
    bush(
      7.22,
      0.27,
      -5.55 + i * 0.24,
      1.13,
      0.84 + Math.sin(i * 2) * 0.19,
      i % 2 ? leaf : '#71904b',
    )
  for (let i = 0; i < 5; i++)
    bush(-7, 0.27, 4.85 - i * 0.52, 1.32, 0.94 + i * 0.11, i % 2 ? leaf : '#71904b')
  for (const [x, z, s] of [
    [-7.03, 1, 1.14],
    [6.98, -4.6, 0.85],
    [-6.6, -4.58, 0.89],
  ]) {
    box(5, 'Trunk', walnut, x, 0.27, z, 0.22, 3 * s, 0.22).kind = 'circle'
    for (let i = 0; i < 7; i++)
      bush(
        x + Math.cos(i * 2) * s * 0.63,
        1.95 * s + (i % 3) * 0.48 * s,
        z + Math.sin(i * 2) * s * 0.61,
        1.96 * s,
        2 * s,
        i % 2 ? leaf : '#759451',
      )
    bush(x, 3.25 * s, z, 2 * s, 1.76 * s, '#86a157')
  }
  box(4, 'Planter', white, -0.64, 0.69, 3.55, 3.6, 0.42, 0.65)
  for (let i = 0; i < 9; i++)
    bush(
      -2.12 + i * 0.37,
      1.04,
      3.56,
      0.58,
      0.46 + 0.12 * Math.cos(i * 4),
      i % 2 ? leaf : '#759451',
    )
  return doc
}
