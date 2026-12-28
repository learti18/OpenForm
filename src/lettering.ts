import { ExtrudeGeometry, ShapePath } from 'three'
import outlines from '../assets/lettering.json?raw'
import { fromTriangles } from './geometry'
type FontData = { height: number; glyphs: Record<string, [number, number[][]]> }
const font = JSON.parse(outlines) as FontData

// Interpret the flattened quadratic/cubic paths without loading OS fonts.
export function lettering(text: string, height: number, depth: number) {
  if (!text.trim() || text.length > 64) throw Error('Enter 1 to 64 characters')
  if (height <= 0 || depth <= 0) throw Error('Provide positive height and extrusion')
  let cursor = 0
  const k = height / font.height
  const coords: number[] = []
  for (const char of text) {
    const glyph = font.glyphs[char]
    if (!glyph) throw Error('Missing outline for ' + char)
    const [advance, commands] = glyph
    const path = new ShapePath()
    for (const [cmd, x, y, a, b, u, v] of commands) {
      if (cmd === 0) path.moveTo(cursor + x * k, y * k)
      if (cmd === 1) path.lineTo(cursor + x * k, y * k)
      if (cmd === 2) path.quadraticCurveTo(cursor + x * k, y * k, cursor + a * k, b * k)
      if (cmd === 3)
        path.bezierCurveTo(cursor + x * k, y * k, cursor + a * k, b * k, cursor + u * k, v * k)
    }
    cursor += advance * k
    if (!commands.length) continue
    const g = new ExtrudeGeometry(path.toShapes(), { depth, curveSegments: 6, bevelEnabled: false })
    for (const value of g.getAttribute('position').array) coords.push(value)
    g.dispose()
    if (coords.length > 2700000) throw Error('Use fewer characters')
  }
  return { ...fromTriangles(coords), name: text }
}
