import { DEFAULT_LAYOUT } from './builder-layout'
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

// Bundled card styles must have the same selectors across server workers and navigations.
function loopCard(id: string, widgets: ReturnType<typeof w>[]) {
  const column = col(widgets.map((widget, index) => ({ ...widget, id: 'w-' + id + '-' + index })))
  const section = sec([{ ...column, id: 'c-' + id }], { paddingY: 0, width: 'full' })
  return doc([{ ...section, id: 's-' + id }])
}

function editorialGrid() {
  const section = sec([col([
    { ...fx(w('heading', { level: 'h2', text: 'از تحریریه', textEn: 'From the editors' }),
      { fontSize: 36, fontSizeM: 26, fontWeight: 800 }), containerId: 'lead' },
    { ...w('text', { html: '<p>گزارش‌ها و راهنماهای تازه را در مجله بخوانید.</p>', htmlEn: '<p>Explore recent features and guides in the journal.</p>' }), containerId: 'lead' },
    { ...w('button', { label: 'رفتن به مجله', labelEn: 'Read the journal', href: '/blog' }), containerId: 'links' },
    { ...w('share-tools', { label: 'اشتراک‌گذاری', labelEn: 'Share' }), containerId: 'links' },
    w('posts', { limit: '2', columnsD: '1', columnsT: '1', columnsM: '1', cardId: 'loop-brief', sort: 'latest' }),
  ])], { paddingY: 36 })
  const column = section.columns[0]
  column.layout = { ...DEFAULT_LAYOUT, dir: 'grid', tracks: { desktop: 5, tablet: 2, mobile: 1 } }
  column.containers = [
    { id: 'lead', name: 'معرفی مجله', layout: { ...DEFAULT_LAYOUT, justify: 'center' }, tone: 'accent', inset: 24, radius: 24,
      span: { desktop: 3, tablet: 1, mobile: 1, rows: 1 } },
    { id: 'links', parentId: 'lead', name: 'پیوندها', layout: { ...DEFAULT_LAYOUT, dir: 'row', wrap: true, gap: 'sm', align: 'center' }, tone: 'none', inset: 0, radius: 0 },
  ]
  column.widgets[4].span = { desktop: 2, tablet: 1, mobile: 1, rows: 1 }
  return doc([section])
}

export const INTERACTIVE_SECTIONS: BundledTemplate[] = [
  {
    id: 'editorial-grid', module: 'journal', fa: 'ویترین شبکه‌ای مجله', en: 'Editorial grid',
    descFa: 'معرفی، پیوندها و آخرین مطالب با چیدمان متناسب با دستگاه',
    descEn: 'An introduction, nested actions and recent stories with responsive tracks.',
    doc: editorialGrid(),
  },
  {
    id: 'loop-feature', fa: 'کارت تصویری', en: 'Feature card',
    descFa: 'تصویر، دسته، عنوان و تاریخ یا قیمت', descEn: 'Cover, category, headline and date or price',
    doc: loopCard('loop-feature', [field('cover'), caption('category'), title(), caption('date'), caption('price')]),
  },
  {
    id: 'loop-brief', fa: 'کارت متنی', en: 'Editorial brief',
    descFa: 'عنوان، چکیده و قیمت یا تاریخ بدون تصویر', descEn: 'Lead with the title, summary and price or date',
    doc: loopCard('loop-brief', [title(), caption('excerpt'), w('divider', {}), caption('date'), caption('price')]),
  },
  {
    id: 'loop-sound', fa: 'کارت آهنگ و آلبوم', en: 'Track and album card',
    descFa: 'جلد، هنرمند، عنوان، زمان پخش و سال انتشار', descEn: 'Cover, artist, title, duration and release year',
    doc: loopCard('loop-sound', [field('cover'), caption('artist'), title(), caption('duration'), caption('year')]),
  },
  {
    id: 'loop-screen', fa: 'کارت فیلم و سریال', en: 'Movie and series card',
    descFa: 'پوستر، نوع اثر، عنوان، ژانر و سال', descEn: 'Poster, format, title, genre and year',
    doc: loopCard('loop-screen', [field('cover'), caption('kind'), title(), caption('genre'), caption('year')]),
  },
  {
    id: 'loop-release', fa: 'کارت بازی و نرم‌افزار', en: 'Game and software card',
    descFa: 'تصویر، سازنده، عنوان، پلتفرم و نسخه', descEn: 'Artwork, developer, title, platforms and version',
    doc: loopCard('loop-release', [field('cover'), caption('developer'), title(), caption('platforms'), caption('version')]),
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
