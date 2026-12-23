import type { Prisma } from '@prisma/client'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { hasActiveForumBadge } from '@/modules/forum/server/badge-eligibility'
import { hasPublicCommunityPost } from '@/modules/community/server/member-medal-eligibility'
import { hasPublicPostComment } from '@/modules/journal/server/member-comments'
import { hasPinnedPromptGeneration } from '@/modules/prompts/server/member-workspace'
import { hasPublishedExperiencedReview, hasPublicFavorite } from '@/modules/reviews/server/member-medal-eligibility'
import { hasPublishedBusinessExperience } from '@/modules/reviews/server/business-medal-eligibility'
import { hasPublicFormSubmission } from '@/modules/forms/server/member-medal-eligibility'
import { hasActiveCloudService } from '@/modules/hosting/server/member-medal-eligibility'
import { hasActiveMembershipPeriod } from '@/modules/membership/server/active-period'
import { hasActivePayMerchant } from '@/modules/billing/server/pay/member-medal-eligibility'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import type { ClubMedal, ClubMedalId } from '@/modules/store/domain/club-medals'
import { db } from '@/platform/database/prisma'
import { getLoyaltySettings } from './core'
import { hasEligibleClubPurchase } from './missions'

const medals: Record<ClubMedalId, (reader: Prisma.TransactionClient, userId: number) => Promise<boolean>> = {
  store: hasEligibleClubPurchase,
  journal: hasPublicPostComment,
  cinema: (reader, userId) => hasPublishedExperiencedReview(reader, userId, ['title']),
  music: (reader, userId) => hasPublishedExperiencedReview(reader, userId, ['album', 'track']),
  games: (reader, userId) => hasPublishedExperiencedReview(reader, userId, ['game']),
  software: (reader, userId) => hasPublishedExperiencedReview(reader, userId, ['software']),
  forum: hasActiveForumBadge,
  community: hasPublicCommunityPost,
  businesses: hasPublishedBusinessExperience,
  'prompt-master': hasPinnedPromptGeneration,
  forms: hasPublicFormSubmission,
  hosting: hasActiveCloudService,
  membership: hasActiveMembershipPeriod,
  studios: (reader, userId) => hasPublicFavorite(reader, userId, ['studio']),
  celebrities: (reader, userId) => hasPublicFavorite(reader, userId, ['person', 'artist']),
  'mobocom-pay': hasActivePayMerchant,
}
const reviewMedals: readonly ClubMedalId[] = ['cinema', 'music', 'games', 'software', 'businesses', 'studios', 'celebrities']

export async function readClubMedals(userId: number): Promise<{ enabled: boolean; medals: ClubMedal[] }> {
  const closed = await closedSectionPlugins()
  return db.$transaction(async reader => {
    const settings = await getLoyaltySettings(reader)
    if (!settings.enabled) return { enabled: false, medals: [] }
    const runtime = await getPublicExtensionRuntime(reader)
    if (!runtime.store?.enabled || closed.has('store')) return { enabled: false, medals: [] }

    const open = (id: string) => !!runtime[id]?.enabled && !closed.has(id)
    const enabled = (Object.keys(medals) as ClubMedalId[]).filter(id => {
      if (reviewMedals.includes(id) && !open('reviews')) return false
      if (id === 'studios') return open('games') || open('software')
      if (id === 'celebrities') return !closed.has(id) && (open('cinema') || open('music'))
      return open(id)
    })
    const visible = await Promise.all(enabled.map(async id => ({ id, earned: await medals[id](reader, userId) })))
    return { enabled: true, medals: visible }
  }, { isolationLevel: 'Serializable' })
}
