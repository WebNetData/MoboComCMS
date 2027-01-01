import {
  hasSurfaceSamples, isSampleScope, SURFACE_LABELS,
  type BuilderSurface, type RecordSurface, type SampleScope,
} from '@/modules/site/domain/builder-surfaces'

const records = {
  'single-post': ['Article', 'مقاله'],
  'single-product': ['Product', 'محصول'],
  movie: ['Movie', 'فیلم'],
  series: ['Series', 'سریال'],
  track: ['Track', 'تک‌آهنگ'],
  album: ['Album', 'آلبوم'],
  game: ['Game', 'بازی'],
  software: ['Software', 'نرم‌افزار'],
  'content-page': ['Content page', 'برگهٔ محتوایی'],
}

export function recordLabel(surface: Exclude<RecordSurface, SampleScope> | 'single-post' | 'single-product', fa: boolean) {
  return records[surface][fa ? 1 : 0]
}

export function englishSurfaceName(surface: BuilderSurface, fallback: string) {
  if (hasSurfaceSamples(surface) && !isSampleScope(surface)) return recordLabel(surface, false)
  if (surface === 'browse-software-release') return 'Individual software release page'
  if (surface === 'browse-forum-game') return 'Game questions and discussions'
  if (surface === 'browse-forum-software') return 'Software questions and discussions'
  if (surface === 'browse-forum-studio') return 'Studio questions and discussions'
  if (surface === 'celebrity') return 'Celebrity profile'
  if (surface === 'member-profile') return 'Public member profile'
  if (surface === 'community-post') return 'Public Community post'
  if (surface === 'prompt-template') return 'Public prompt template'
  if (surface === 'business-profile') return 'Public business profile'
  if (surface === 'music-history') return 'Listening history'
  if (surface === 'cinema-history') return 'Watch history'
  if (surface === 'business-activity') return 'My business activity'
  if (surface === 'studio') return 'Studio profile'
  if (surface === 'studio-reviews') return 'Studio product reviews'
  return fallback
}

export function surfaceName(surface: BuilderSurface, L: (en: string, fa: string) => string) {
  return L(englishSurfaceName(surface, SURFACE_LABELS[surface]), SURFACE_LABELS[surface])
}
