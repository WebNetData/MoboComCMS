export const followingLabels = {
  author: { fa: 'نویسندگان', en: 'Authors', targetFa: 'نویسنده', targetEn: 'author' },
  artist: { fa: 'هنرمندان', en: 'Artists', targetFa: 'هنرمند', targetEn: 'artist' },
  business: { fa: 'کسب‌وکارها', en: 'Businesses', targetFa: 'کسب‌وکار', targetEn: 'business' },
} as const

export type FollowingKind = keyof typeof followingLabels
export const followingKinds = Object.keys(followingLabels) as FollowingKind[]
export const isFollowingKind = (value: unknown): value is FollowingKind =>
  typeof value === 'string' && Object.hasOwn(followingLabels, value)

export const followingId = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647 ? value : 0

export type FollowingCard = { id: number; title: string; titleEn?: string; url: string | null }
