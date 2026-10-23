/**
 * Signature images for the quote. Both return a transparent PNG data URL, cropped to the ink, so the
 * signature sits cleanly on the signature line.
 */

const SIGNATURE_FONT = 'ArchiiSignature'
const INK = '#1b2559'

let fontReady: Promise<void> | undefined

/** Loads the handwriting font once. (document.fonts.check says yes for an unknown font, so it is not used.) */
function loadSignatureFont(): Promise<void> {
  fontReady ??= (async () => {
    const face = new FontFace(SIGNATURE_FONT, "url('/fonts/MrsSaintDelafield-Regular.ttf')")
    document.fonts.add(await face.load())
  })()
  return fontReady
}

function cropToInk(canvas: HTMLCanvasElement, pad = 6): string {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process the image.')
  const { width, height } = canvas
  const data = ctx.getImageData(0, 0, width, height).data
  let top = height, left = width, right = 0, bottom = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        if (y > bottom) bottom = y
      }
    }
  }
  if (right <= left || bottom <= top) throw new Error('The signature is empty.')
  const w = right - left + 1 + pad * 2
  const h = bottom - top + 1 + pad * 2
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  out.getContext('2d')?.drawImage(canvas, left, top, w - pad * 2, h - pad * 2, pad, pad, w - pad * 2, h - pad * 2)
  return out.toDataURL('image/png')
}

/** Writes the name in a handwriting-style font, slightly slanted, in dark blue ink. */
export async function generateSignature(name: string): Promise<string> {
  const text = name.trim()
  if (!text) throw new Error('Type the ARCHII signatory name first.')
  await loadSignatureFont()
  const size = 230
  const probe = document.createElement('canvas').getContext('2d')
  if (!probe) throw new Error('Could not process the image.')
  probe.font = `${size}px ${SIGNATURE_FONT}`
  const textWidth = Math.ceil(probe.measureText(text).width)
  const canvas = document.createElement('canvas')
  canvas.width = textWidth + 400
  canvas.height = size * 2
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process the image.')
  ctx.fillStyle = INK
  ctx.textBaseline = 'alphabetic'
  ctx.font = `${size}px ${SIGNATURE_FONT}`
  ctx.setTransform(1, 0, -0.1, 1, size * 0.5, 0)
  ctx.fillText(text, 80, size * 1.3)
  return cropToInk(canvas)
}

/** Uses a picture of a real signature (for example a photo or scan on white paper) as the signature. */
export async function signatureFromFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 800 / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process the image.')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  // Make near-white paper transparent and keep the ink.
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < img.data.length; i += 4) {
    const lum = (img.data[i] + img.data[i + 1] + img.data[i + 2]) / 3
    if (lum > 235) img.data[i + 3] = 0
    else if (lum > 170) img.data[i + 3] = Math.round(((235 - lum) / 65) * img.data[i + 3])
  }
  ctx.putImageData(img, 0, 0)
  return cropToInk(canvas)
}
