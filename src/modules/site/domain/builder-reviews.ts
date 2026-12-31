/** Private staff discussion, deliberately separate from BuilderDoc and transfers. */
export const MAX_REVIEW_NOTES = 80
export const MAX_REVIEW_BODY = 800
export const builderReviewKey = (pageId: string) => `studio.review.v1.${pageId}`

export type BuilderReviewNote = {
  id: string
  layerId: string
  revision: string
  body: string
  authorId: number
  authorName: string
  createdAt: string
  resolvedAt: string | null
  parentId: string | null
}

export type ReviewAlerts = 'all' | 'replies' | 'off'

export type BuilderReviews = {
  version: string
  notes: BuilderReviewNote[]
  viewerId: number
  alerts: ReviewAlerts
}
