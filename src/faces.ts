// The pictures of this computer's Orca bots, made small: Orca has no call for them, so they are read from each bot's folder, never written.
import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { deflateSync, inflateSync } from 'node:zlib'
import { isLogo, type Faces } from './projects'

/** Replaced in tests. */
export const place = { root: `${homedir()}/.orca/bots` }
const SIDES = [64, 48, 32]
const FILE_MAX = 8_000_000
const PIXELS_MAX = 4096 * 4096
const SIGNATURE = '89504e470d0a1a0a'

const paeth = (a: number, b: number, c: number): number => {
  const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)]
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/** The pixels of an 8-bit RGB or RGBA PNG, as Orca stores them; null for any other. */
function pixels(file: Buffer): { w: number; h: number; n: number; data: Uint8Array } | null {
  if (file.length < 33 || file.toString('hex', 0, 8) !== SIGNATURE) return null
  const [w, h] = [file.readUInt32BE(16), file.readUInt32BE(20)]
  const n = file[25] === 6 ? 4 : file[25] === 2 ? 3 : 0
  if (!n || file[24] !== 8 || file[28] !== 0 || !w || !h || w * h > PIXELS_MAX) return null
  const parts: Buffer[] = []
  for (let at = 8; at + 12 <= file.length; ) {
    const size = file.readUInt32BE(at)
    if (file.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + size))
    at += size + 12
  }
  const row = w * n
  const raw = inflateSync(Buffer.concat(parts), { maxOutputLength: (row + 1) * h })
  if (raw.length !== (row + 1) * h) return null
  const data = new Uint8Array(row * h)
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (row + 1)]
    for (let x = 0; x < row; x++) {
      const i = y * row + x
      const a = x >= n ? data[i - n] : 0
      const b = y ? data[i - row] : 0
      const c = y && x >= n ? data[i - row - n] : 0
      data[i] = raw[y * (row + 1) + 1 + x] + (filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? paeth(a, b, c) : 0)
    }
  }
  return { w, h, n, data }
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  let crc = -1
  for (const byte of body) {
    crc ^= byte
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  out.set(body, 4)
  out.writeUInt32BE((crc ^ -1) >>> 0, body.length + 4)
  return out
}

/** The middle square of a PNG, `side` pixels wide, as a PNG. */
function shrink({ w, h, n, data }: NonNullable<ReturnType<typeof pixels>>, side: number): Buffer {
  const square = Math.min(w, h)
  const [left, top] = [(w - square) >> 1, (h - square) >> 1]
  const edge = (i: number): number => Math.floor((i * square) / side)
  const out = new Uint8Array(side * side * 4)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const sum = [0, 0, 0, 0]
      let count = 0
      for (let sy = edge(y); sy < Math.max(edge(y + 1), edge(y) + 1); sy++) {
        for (let sx = edge(x); sx < Math.max(edge(x + 1), edge(x) + 1); sx++) {
          const i = ((top + sy) * w + left + sx) * n
          const alpha = n === 4 ? data[i + 3] : 255
          for (let k = 0; k < 3; k++) sum[k] += data[i + k] * alpha
          sum[3] += alpha
          count++
        }
      }
      const o = (y * side + x) * 4
      for (let k = 0; k < 3; k++) out[o + k] = sum[3] ? Math.round(sum[k] / sum[3]) : 0
      out[o + 3] = Math.round(sum[3] / count)
    }
  }
  const row = side * 4
  const raw = Buffer.alloc((row + 1) * side)
  for (let y = 0; y < side; y++) {
    raw[y * (row + 1)] = 4
    for (let x = 0; x < row; x++) {
      const i = y * row + x
      raw[y * (row + 1) + 1 + x] = (out[i] - paeth(x >= 4 ? out[i - 4] : 0, y ? out[i - row] : 0, y && x >= 4 ? out[i - row - 4] : 0)) & 255
    }
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(side, 0)
  head.writeUInt32BE(side, 4)
  head.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from(SIGNATURE, 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))])
}

/** Null when it cannot be read or stays too large. */
export function smallFace(file: Buffer): string | null {
  const image = pixels(file)
  for (const side of image ? SIDES : []) {
    const url = `data:image/png;base64,${shrink(image!, side).toString('base64')}`
    if (isLogo(url)) return url
  }
  return null
}

const made = new Map<string, { sig: string; face: string | null }>()
/** Each picture is made small once, and again only when its file changes. Links are not followed. */
export async function ownFaces(): Promise<Faces> {
  const out: Faces = {}
  for (const e of await readdir(place.root, { withFileTypes: true }).catch(() => [])) {
    if (!e.isDirectory()) continue
    const home = `${place.root}/${e.name}`
    try {
      const bot = JSON.parse(await readFile(`${home}/bot.json`, 'utf8')) as { id?: unknown; avatar?: unknown } | null
      // One of Orca's own drawings has no file.
      if (typeof bot?.id !== 'string' || typeof bot.avatar !== 'string' || !bot.avatar.startsWith('upload:')) continue
      if (!(await readdir(home, { withFileTypes: true })).some((f) => f.name === 'avatar.png' && f.isFile())) continue
      const path = `${home}/avatar.png`
      const { size, mtimeMs } = await stat(path)
      const sig = `${size}:${mtimeMs}`
      if (made.get(path)?.sig !== sig) made.set(path, { sig, face: size > FILE_MAX ? null : smallFace(await readFile(path)) })
      const face = made.get(path)?.face
      if (face) out[bot.id] = face
    } catch {
      // Not a bot's folder, or a picture being written: the next look tries again.
    }
  }
  return out
}
