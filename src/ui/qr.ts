// A QR code for one short link: version 4, error correction L, byte mode, mask 0. Holds 78 bytes.
const SIZE = 33
const DATA = 80
const CHECK = 20
export const QR_MAX = 78

const EXP: number[] = []
const LOG: number[] = []
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x
  LOG[x] = i
  x <<= 1
  if (x & 256) x ^= 285
}
const times = (a: number, b: number): number => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0)

/** Reed-Solomon check bytes of `data`. */
function checkBytes(data: readonly number[]): number[] {
  let generator = [1]
  for (let i = 0; i < CHECK; i++) {
    const next = [...generator, 0]
    generator.forEach((g, j) => (next[j + 1] ^= times(g, EXP[i])))
    generator = next
  }
  const rest = [...data, ...Array<number>(CHECK).fill(0)]
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i]
    generator.forEach((g, j) => (rest[i + j] ^= times(g, lead)))
  }
  return rest.slice(data.length)
}

/** Rows of dark (true) and light modules; null when `text` is too long. */
export function qrCode(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)]
  if (bytes.length > QR_MAX) return null
  const bits = [0, 1, 0, 0]
  const push = (value: number, n: number): void => {
    for (let i = n - 1; i >= 0; i--) bits.push((value >> i) & 1)
  }
  push(bytes.length, 8)
  for (const b of bytes) push(b, 8)
  push(0, 4)
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2))
  for (let pad = 236; data.length < DATA; pad ^= 236 ^ 17) data.push(pad)
  const stream = [...data, ...checkBytes(data)].flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1))

  const cells: (boolean | null)[][] = Array.from({ length: SIZE }, () => Array<boolean | null>(SIZE).fill(null))
  const finder = (top: number, left: number): void => {
    for (let y = -1; y < 8; y++) {
      for (let x = -1; x < 8; x++) {
        if (cells[top + y]?.[left + x] === undefined) continue
        const ring = Math.max(Math.abs(y - 3), Math.abs(x - 3))
        cells[top + y][left + x] = ring !== 2 && ring !== 4
      }
    }
  }
  finder(0, 0)
  finder(0, SIZE - 7)
  finder(SIZE - 7, 0)
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) cells[26 + y][26 + x] = Math.max(Math.abs(y), Math.abs(x)) !== 1
  for (let i = 8; i < SIZE - 8; i++) cells[6][i] = cells[i][6] = i % 2 === 0
  // Level L with mask 0, already with its own check bits.
  const format = 0b111011111000100
  for (let i = 0; i < 15; i++) {
    const on = ((format >> i) & 1) === 1
    cells[i < 6 ? i : i < 8 ? i + 1 : SIZE - 15 + i][8] = on
    cells[8][i < 8 ? SIZE - 1 - i : i === 8 ? 7 : 14 - i] = on
  }
  cells[SIZE - 8][8] = true

  let next = 0
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5
    for (let i = 0; i < SIZE; i++) {
      const y = up ? SIZE - 1 - i : i
      for (const x of [right, right - 1]) if (cells[y][x] === null) cells[y][x] = ((stream[next++] ?? 0) ^ ((x + y) % 2 === 0 ? 1 : 0)) === 1
    }
  }
  return cells.map((row) => row.map(Boolean))
}

/** Always dark on white, with the white margin a camera needs. */
export function qrSvg(text: string): string {
  const code = qrCode(text)
  if (!code) return ''
  const path = code.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x + 4} ${y + 4}h1v1h-1z`] : []))).join('')
  return `<svg class="qr" viewBox="0 0 ${SIZE + 8} ${SIZE + 8}" role="img" aria-label="QR code of the link" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`
}
