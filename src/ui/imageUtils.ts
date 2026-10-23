/** Resizes a photo so drafts stay small. Returns a JPEG data URL. */
export async function resizeImageBlob(blob: Blob, maxSide = 480): Promise<string> {
  const bitmap = await createImageBitmap(blob)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process the image.')
  // JPEG has no transparency, so paint a white background first.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}

export async function fileToResizedDataUrl(file: File, maxSide = 480): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.')
  return resizeImageBlob(file, maxSide)
}

/** A small picture (a JPEG data URL, about 6 KB) of a photo kept in a quote, for the panel the extension shows on shop pages. */
export async function thumbnailOf(dataUrl: string, maxSide = 150): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob()
  return resizeImageBlob(blob, maxSide)
}
