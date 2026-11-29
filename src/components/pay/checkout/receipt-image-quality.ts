/** Local advisory only. No image pixels leave the browser for this check. */
export async function receiptImageQuality(file: File): Promise<string> {
  if (file.size > 6 * 1024 * 1024 || typeof createImageBitmap !== 'function') return ''
  const image = await createImageBitmap(file)
  try {
    const { width, height } = image
    if (Math.min(width, height) < 360) return 'وضوح تصویر پایین است. اگر متن خوانا نیست، تصویر بزرگ‌تری انتخاب کنید.'
    if (Math.max(width, height) > Math.min(width, height) * 6) return 'تصویر بسیار باریک است. مطمئن شوید بخش‌های مهم رسید بریده نشده‌اند.'
    const size = 128
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) return ''
    context.fillStyle = '#fff'
    context.fillRect(0, 0, size, size)
    context.drawImage(image, 0, 0, size, size)
    const { data } = context.getImageData(0, 0, size, size)
    const gray = (index: number) => (data[index * 4] * 0.299 + data[index * 4 + 1] * 0.587 + data[index * 4 + 2] * 0.114)
    let energy = 0
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const index = y * size + x
        const edge = 4 * gray(index) - gray(index - 1) - gray(index + 1) - gray(index - size) - gray(index + size)
        energy += edge * edge
      }
    }
    return energy / ((size - 2) ** 2) < 70 ? 'تصویر ممکن است تار یا کم‌کنتراست باشد. جزئیات رسید را پیش از ارسال بررسی کنید.' : ''
  } finally { image.close() }
}
