import { deflateSync } from "node:zlib"
import path from "node:path"
import { logo } from "../packages/tui/src/logo"

type RGBA = [number, number, number, number]

const themes: Record<string, { fg: RGBA; sh: RGBA }> = {
  dark: { fg: [224, 224, 224, 255], sh: [255, 255, 255, 64] },
  light: { fg: [45, 45, 45, 255], sh: [0, 0, 0, 64] },
  mid: { fg: [77, 107, 254, 255], sh: [77, 107, 254, 64] },
}
const palette: RGBA[] = [
  [255, 92, 138, 255],
  [255, 159, 67, 255],
  [255, 217, 61, 255],
  [78, 203, 113, 255],
  [46, 204, 207, 255],
  [77, 121, 255, 255],
  [166, 107, 255, 255],
]
const BG: RGBA = [0, 0, 0, 0]

const map: Record<string, [number, number]> = {
  "█": [1, 1], "▀": [1, 0], "▄": [0, 1],
  "_": [2, 2], "^": [1, 2], "~": [2, 0], ",": [0, 2], " ": [0, 0],
}

const argv = process.argv.slice(2)
const flag = (name: string, fallback: string) => {
  const i = argv.indexOf(name)
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback
}
const scale = Math.max(1, Number(flag("--scale", "2")))
const out = argv.find((a) => !a.startsWith("--"))
const jobs = out
  ? [{ out, theme: flag("--theme", "dark") }]
  : [...Object.keys(themes), "color"].map((theme) => ({
      out: path.resolve(import.meta.dir, "..", `balatro-logo-${theme}.png`),
      theme,
    }))

const rows = logo.left.map((l, i) => l + " " + (logo.right[i] ?? ""))
const charsW = Math.max(...rows.map((r) => r.length))
const halfH = rows.length * 2
const leftWidth = logo.left[0]?.length ?? 0
const leftLetters = Math.ceil(leftWidth / 5)
const rightLetters = Math.ceil((logo.right[0]?.length ?? 0) / 5)

function letterIndex(cx: number) {
  if (cx < leftWidth) return Math.min(leftLetters - 1, Math.floor(cx / 5))
  return Math.min(leftLetters + rightLetters - 1, leftLetters + Math.floor((cx - leftWidth - 1) / 5))
}

const grid: number[][] = []
for (let hy = 0; hy < halfH; hy++) {
  const line = rows[Math.floor(hy / 2)]
  const cell: number[] = []
  for (let cx = 0; cx < charsW; cx++) {
    const [t, b] = map[line[cx] ?? " "] ?? [0, 0]
    cell.push(hy % 2 === 0 ? t : b)
  }
  grid.push(cell)
}
const rowEmpty = (hy: number) => grid[hy].every((v) => v === 0)
const colEmpty = (cx: number) => grid.every((r) => r[cx] === 0)
let top = 0, bottom = halfH - 1, left = 0, right = charsW - 1
while (top < bottom && rowEmpty(top)) top++
while (bottom > top && rowEmpty(bottom)) bottom--
while (left < right && colEmpty(left)) left++
while (right > left && colEmpty(right)) right--

const pxW = (right - left + 1) * 8 * scale
const pxH = (bottom - top + 1) * 8 * scale

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (buf: Uint8Array) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type: string, data: Uint8Array) => {
  const body = new Uint8Array(12 + data.length)
  new DataView(body.buffer).setUint32(0, data.length)
  for (let i = 0; i < 4; i++) body[4 + i] = type.charCodeAt(i)
  body.set(data, 8)
  new DataView(body.buffer).setUint32(8 + data.length, crc(body.subarray(4, 8 + data.length)))
  return body
}
const ihdr = new Uint8Array(13)
new DataView(ihdr.buffer).setUint32(0, pxW)
new DataView(ihdr.buffer).setUint32(4, pxH)
ihdr[8] = 8
ihdr[9] = 6

for (const { out, theme } of jobs) {
  const { fg, sh } = themes[theme] ?? themes.dark
  const rainbow = theme === "color"
  const raw: number[] = []
  for (let hy = top; hy <= bottom; hy++) {
    for (let y = 0; y < 8 * scale; y++) {
      raw.push(0)
      for (let cx = left; cx <= right; cx++) {
        const color = rainbow ? palette[letterIndex(cx)]! : fg
        const shadow = rainbow ? ([color[0], color[1], color[2], 72] as RGBA) : sh
        const c = [BG, color, shadow][grid[hy][cx]]
        for (let x = 0; x < 8 * scale; x++) raw.push(...c)
      }
    }
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.from(raw))),
    chunk("IEND", new Uint8Array(0)),
  ])
  await Bun.write(out, png)
  console.log(`${out}  ${pxW}x${pxH}  theme=${theme} scale=${scale} crop=(${left},${top})-(${right},${bottom})`)
}
