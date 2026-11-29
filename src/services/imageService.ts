import type { ImageInput } from './aiService'

/**
 * Prepares a photo for Gemini Nano: decodes it, downsizes it to at most 768 px and re-encodes it as JPEG.
 * Re-encoding through a canvas drops EXIF metadata such as GPS location and camera details.
 * Runs entirely in the browser. The original file is never stored.
 */
export async function preparePhoto(file: Blob, maxSide = 768): Promise<{ image: ImageInput; previewUrl: string }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not read this picture.')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
  return { image: { mimeType: 'image/jpeg', data: dataUrl.slice(dataUrl.indexOf(',') + 1) }, previewUrl: dataUrl }
}
