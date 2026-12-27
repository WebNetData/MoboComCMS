import type { BundledTemplate } from './builder-templates'
import { center, col, doc, fx, sec, w } from './builder-template-kit'

const journal = () => w('posts', { title: 'پرخواننده‌ها', titleEn: 'Most read', limit: '12', sort: 'popular', filter: 'both', pageSize: '4' })
const store = () => w('products', { title: 'جدیدترین محصولات', titleEn: 'New arrivals', limit: '12', sort: 'newest', filter: 'both', pageSize: '4' })
const heading = (text: string, textEn: string) => fx(w('heading', { level: 'h1', text, textEn }, center), {
  fontSize: 56, fontSizeT: 44, fontSizeM: 32, fontWeight: 800, motion: 'up',
})
const actions = () => sec([
  col([w('share-tools', {}, center)]), col([w('back-top', {}, center)]),
], { paddingY: 28, gap: 'sm' })

const field = (name: string, as = 'p') => w('dynamic-value', { field: name, as })
const title = () => fx(field('title', 'h3'), { fontSize: 21, fontSizeM: 18, fontWeight: 800 })
const caption = (name: string) => fx(field(name), { fontSize: 14, fontWeight: 500 })

export const INTERACTIVE_SECTIONS: BundledTemplate[] = [
  {
    id: 'loop-feature', fa: 'کارت تصویری', en: 'Feature card',
    descFa: 'تصویر، دسته، عنوان و تاریخ یا قیمت', descEn: 'Cover, category, headline and date or price',
    doc: doc([sec([col([field('cover'), caption('category'), title(), caption('date'), caption('price')])], { paddingY: 0, width: 'full' })]),
  },
  {
    id: 'loop-brief', fa: 'کارت متنی', en: 'Editorial brief',
    descFa: 'عنوان، چکیده و قیمت یا تاریخ بدون تصویر', descEn: 'Lead with the title, summary and price or date',
    doc: doc([sec([col([title(), caption('excerpt'), w('divider', {}), caption('date'), caption('price')])], { paddingY: 0, width: 'full' })]),
  },
  {
    id: 'editorial-index', fa: 'فهرست زندهٔ مجله', en: 'Live journal index',
    descFa: 'جست‌وجو و دسته‌بندی میان مطالب پرخواننده', descEn: 'Search and filter popular articles',
    doc: doc([sec([col([journal()])], { paddingY: 32 })]),
  },
  {
    id: 'store-index', fa: 'ویترین قابل جست‌وجو', en: 'Searchable storefront',
    descFa: 'تازه‌ترین محصولات با فیلتر دسته و ورق زدن', descEn: 'New products with category filters and pagination',
    doc: doc([sec([col([store()])], { paddingY: 32 })]),
  },
  {
    id: 'reader-controls', fa: 'ابزارهای مطالعه', en: 'Reading tools',
    descFa: 'فهرست خودکار و نوار پیشرفت مطالعه', descEn: 'Heading index and reading progress',
    doc: doc([sec([col([w('reading-progress', { edge: 'top' }), w('toc', { depth: '3' })])], { paddingY: 20 })]),
  },
]

export const INTERACTIVE_PAGES: BundledTemplate[] = [
  {
    id: 'explore-journal', fa: 'مرور مجله', en: 'Explore the journal',
    descFa: 'تیتر متناسب با دستگاه، فهرست جست‌وجوپذیر و ابزارهای اشتراک‌گذاری', descEn: 'Responsive heading, filtered index and sharing',
    doc: doc([
      fx(sec([col([heading('گشت‌وگذار در مجله', 'Explore the journal')])], { paddingY: 80 }), { surface: 'dots' }),
      sec([col([journal()])], { paddingY: 40 }),
      actions(),
    ]),
  },
  {
    id: 'explore-catalog', fa: 'کشف محصولات', en: 'Explore the store',
    descFa: 'ویترین با پنل راهنما و کارت‌های قابل فیلتر', descEn: 'Product grid with an off-canvas journal guide',
    doc: doc([
      fx(sec([col([heading('کشف محصولات', 'Explore the store'),
        w('panel', { templateId: 'editorial-index', label: 'مرور مجله', labelEn: 'Browse articles', position: 'end', size: 'medium' }, center),
      ])], { paddingY: 72 }), { surface: 'grid' }),
      sec([col([store()])], { paddingY: 36 }),
      actions(),
    ]),
  },
]
