export const publicationSections = [
  { id: 'magazine', title: 'مجله' },
  { id: 'movies', title: 'فیلم' },
  { id: 'series', title: 'سریال' },
  { id: 'games', title: 'بازی' },
  { id: 'software', title: 'نرم‌افزار' },
  { id: 'store', title: 'فروشگاه' },
] as const

export type PublicationSection = typeof publicationSections[number]['id']
export type PublicationStatus = 'waiting' | 'published'
export type PublicationIssue = { key: string; label: string; href: string; required: boolean }
export type PublicationQualityRow = {
  id: number
  title: string
  state: string
  issues: PublicationIssue[]
  editHref: string
}
export type PublicationQualityView = {
  section: PublicationSection
  allowed: PublicationSection[]
  checked: number
  nextBefore: number | null
  items: PublicationQualityRow[]
}
