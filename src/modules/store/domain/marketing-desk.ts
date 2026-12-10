import { latinDigits } from '@/shared/text/digits'

export function deskId(value: unknown) {
  const digits = latinDigits(value).trim().replace(/^#/, '')
  const id = Number(digits)
  return /^\d+$/.test(digits) && id > 0 && id <= 2_147_483_647 ? id : 0
}

export function deskWindow(value: unknown, now = new Date()) {
  if (value !== '7' && value !== '30' && value !== '90') return undefined
  return new Date(now.getTime() - Number(value) * 86_400_000)
}

export function deskPage(value: unknown) {
  const page = Number(value)
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100_000) : 1
}

export function deskSearch(query: string, id: number, labels: string[]) {
  const fold = (value: string) => latinDigits(value).trim().toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک')
  const q = fold(query)
  if (!q) return true
  if (/^#?\d+$/.test(q)) return deskId(q) === id
  return labels.some(label => fold(label).includes(q))
}
