// Rasterize the project's own inline vector mark at Windows icon sizes.
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
const svg = readFileSync('index.html', 'utf8').match(/<svg[\s\S]+?<\/svg\s*>/)[0]
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined })
const icons = []
for (const size of [16, 24, 32, 48, 64, 128, 256]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:80%;height:80%;padding:10%;background:#232422;border-radius:18%}</style>${svg}`,
  )
  icons.push({ size, png: await page.screenshot({ omitBackground: true }) })
  await page.close()
}
await browser.close()
const header = Buffer.alloc(6 + 16 * icons.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(icons.length, 4)
let offset = header.length
icons.forEach(({ size, png }, i) => {
  const base = 6 + i * 16
  header[base] = header[base + 1] = size % 256
  header.writeUInt16LE(1, base + 4)
  header.writeUInt16LE(32, base + 6)
  header.writeUInt32LE(png.length, base + 8)
  header.writeUInt32LE(offset, base + 12)
  offset += png.length
})
writeFileSync('desktop/openform.ico', Buffer.concat([header, ...icons.map((i) => i.png)]))
