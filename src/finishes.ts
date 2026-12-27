import * as T from 'three'
import { oak, walnut, glass, lawn, water, concrete, sand, slate } from './model'
const tiles = new Map<string, T.CanvasTexture>()
// Generate repeatable finishes locally, shared by the swatches and the viewport.
export function tile(color: string) {
  if (![oak, walnut, lawn, water, concrete, sand, slate].includes(color)) return
  if (!tiles.has(color)) {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const ctx = c.getContext('2d')!
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 256, 256)
    const data = ctx.getImageData(0, 0, 256, 256)
    let seed = 1953
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const wood = color === oak || color === walnut
    const grain = Array.from({ length: 256 }, () => random() * 25 - 12)
    for (let j = 0; j < 256; j++)
      for (let i = 0; i < 256; i++) {
        const x = i + 1.6 * Math.sin(0.04 * i + 0.025 * j)
        let tone = (random() - 0.5) * (color === lawn ? 73 : 28)
        if (wood)
          tone +=
            grain[Math.floor(x + 256) % 256] +
            Math.cos(x * 1.8) * 7 +
            (i % 32 === 0 ? -46 : grain[Math.floor(i / 32)])
        if (color === water)
          tone += 12 * Math.cos(i * 0.2 + j * 0.25) + 10 * Math.sin(i * 0.4 + Math.sin(j * 0.1) * 3)
        for (let k = 0; k < 3; k++) data.data[4 * (j * 256 + i) + k] += tone
      }
    ctx.putImageData(data, 0, 0)
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    tiles.set(color, map)
  }
  return tiles.get(color)!
}
export function surface(color: string, flat = false) {
  const map = tile(color)
  const pane = color === glass
  return new T.MeshStandardMaterial({
    color: map ? 0xffffff : color,
    map: map ?? null,
    flatShading: flat,
    roughness: pane ? 0.21 : 0.82,
    metalness: pane ? 0.15 : 0,
    side: T.DoubleSide,
    transparent: pane,
    opacity: pane ? 0.58 : 1,
    depthWrite: !pane,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
}
