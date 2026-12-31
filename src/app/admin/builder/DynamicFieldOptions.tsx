import { DYNAMIC_LABELS, MEDIA_DYNAMIC_FIELDS, PROFILE_DYNAMIC_FIELDS, type DynamicField } from '@/modules/site/domain/builder-surfaces'

type L = (en: string, fa: string) => string

const sourceNames: Record<DynamicField, string> = {
  title: 'Entry title', excerpt: 'Short description', cover: 'Featured image', url: 'Entry address',
  author: 'Author or creator', date: 'Date', price: 'Public price', kind: 'Content type', category: 'Category',
  categoryPath: 'Category path', categoryUrl: 'Category link',
  searchQuery: 'Search query', searchCount: 'Filtered result count',
  genre: 'Genre', duration: 'Duration', year: 'Year', originalTitle: 'Original title',
  director: 'Director', producer: 'Producer', country: 'Country', language: 'Language',
  artist: 'Artist', album: 'Album', trackCount: 'Number of tracks', developer: 'Developer',
  publisher: 'Publisher', platforms: 'Platforms', version: 'Version',
  profileTitles: 'Film and series count', profileAlbums: 'Album count', profileSongs: 'Song count',
  gamesDeveloped: 'Games developed', gamesPublished: 'Games published',
  softwareDeveloped: 'Software developed', softwarePublished: 'Software published',
  studioReviews: 'Approved product review count',
  tags: 'Article tags', readingTime: 'Reading time', brand: 'Brand', productSpec: 'Product specification',
}

const fieldGroups: { title: [string, string]; fields: readonly DynamicField[] }[] = [
  { title: ['Search', 'جست‌وجو'], fields: ['searchQuery', 'searchCount'] },
  { title: ['Journal and store', 'مجله و فروشگاه'], fields: ['categoryPath', 'categoryUrl'] },
  { title: ['Journal', 'مجله'], fields: ['tags', 'readingTime'] },
  { title: ['Store', 'فروشگاه'], fields: ['brand', 'productSpec'] },
  { title: ['Media', 'رسانه'], fields: ['genre', 'duration', 'year', 'language'] },
  { title: ['Cinema', 'سینما'], fields: ['originalTitle', 'director', 'producer', 'country'] },
  { title: ['Music', 'موسیقی'], fields: ['artist', 'album', 'trackCount'] },
  { title: ['Games and software', 'بازی و نرم‌افزار'], fields: ['developer', 'publisher', 'platforms', 'version'] },
  { title: ['Profiles and reviews', 'پروفایل‌ها و دیدگاه‌ها'], fields: PROFILE_DYNAMIC_FIELDS },
]
const groupedFields = new Set(fieldGroups.flatMap(group => group.fields))
const mediaFields = new Set<string>(MEDIA_DYNAMIC_FIELDS)
const profileFields = new Set<string>(PROFILE_DYNAMIC_FIELDS)

export function DynamicMediaHint({ source, manual, L }: { source: string; manual?: boolean; L: L }) {
  if (source === 'searchQuery' || source === 'searchCount') return <small className="muted text-sm">
    {L('Available in search templates. A plus means the result count is a lower bound.',
      'در قالب جست‌وجو استفاده می‌شود. علامت مثبت کنار تعداد یعنی دست‌کم این تعداد نتیجه پیدا شده است.')}
  </small>
  if (source === 'categoryPath' || source === 'categoryUrl') return <small className="muted text-sm" data-dynamic-category-hint="">
    {L('Uses the current journal or shop category on an entry or archive. Set a fallback for pages without a category.',
      'در مجله و فروشگاه از دستهٔ مقاله، محصول یا بایگانی فعلی استفاده می‌شود. برای صفحه‌های بدون دسته مقدار جایگزین تعیین کنید.')}
  </small>
  if (profileFields.has(source)) return <small className="muted text-sm" data-dynamic-profile-hint="">
    {L('Use the matching public profile or review archive. Zero is a value. Unavailable sections use the fallback.',
      'پروفایل یا بایگانی دیدگاه‌های مربوط را انتخاب کنید. صفر یک مقدار است. برای بخش غیرفعال متن جایگزین نمایش داده می‌شود.')}
  </small>
  if (!mediaFields.has(source)) return null
  return <small className="muted text-sm" data-dynamic-media-hint="">
    {manual ? L(
      'Media fields depend on the content being shown. If this value is missing, the manual value is used.',
      'فیلدهای رسانه به محتوای در حال نمایش بستگی دارند. اگر این داده موجود نباشد، مقدار دستی به کار می‌رود.',
    ) : L(
      'Media fields depend on the content being shown. Set fallback text for entries without this value.',
      'فیلدهای رسانه به محتوای در حال نمایش بستگی دارند. برای محتوای بدون این داده، متن جایگزین تعیین کنید.',
    )}
  </small>
}

export default function DynamicFieldOptions({ choices, L }: { choices: readonly DynamicField[]; L: L }) {
  const render = (field: DynamicField) => <option value={field} key={field}>{L(sourceNames[field], DYNAMIC_LABELS[field])}</option>
  if (!choices.some(field => groupedFields.has(field))) return <>{choices.map(render)}</>
  const allowed = new Set(choices)
  const basic = choices.filter(field => !groupedFields.has(field))
  return <>
    {basic.length > 0 && <optgroup label={L('General', 'عمومی')}>{basic.map(render)}</optgroup>}
    {fieldGroups.map(group => {
      const available = group.fields.filter(field => allowed.has(field))
      return available.length > 0
        ? <optgroup key={group.title[0]} label={L(...group.title)}>{available.map(render)}</optgroup>
        : null
    })}
  </>
}
