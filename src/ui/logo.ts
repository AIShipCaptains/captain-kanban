// A chosen picture, made small enough to keep with its project.
import { isLogo } from '../projects'

const SIZE = 64

const read = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

/** The whole picture, centred on a clear square; redrawing it leaves only pixels, so nothing in an SVG or its metadata is kept. */
export async function logoFrom(file: File): Promise<string> {
  const image = new Image()
  image.src = await read(file)
  await image.decode()
  // An SVG without a size has none here; it then fills the square.
  const [w, h] = [image.naturalWidth || SIZE, image.naturalHeight || SIZE]
  const scale = SIZE / Math.max(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const draw = canvas.getContext('2d')
  if (!draw) throw new Error('no canvas')
  draw.imageSmoothingQuality = 'high'
  draw.drawImage(image, (SIZE - w * scale) / 2, (SIZE - h * scale) / 2, w * scale, h * scale)
  for (const [type, quality] of [['image/png', 1], ['image/webp', 0.9], ['image/webp', 0.6], ['image/jpeg', 0.6]] as const) {
    const url = canvas.toDataURL(type, quality)
    if (isLogo(url)) return url
  }
  throw new Error('too large')
}
