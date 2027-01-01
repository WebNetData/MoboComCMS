'use client'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { discoveryTerms, matchesDiscovery } from '../builder/discovery-search'
import { atDestination, DESIGN_DESTINATIONS, hasDestinationSamples, isDestinationDefault, matchesDestinationType, type PageDestination } from '@/modules/site/domain/page-destinations'
import PublicSamples from './PublicSamples'
import BrowseCopy from './BrowseCopy'
import { WindowSummary } from '../theme-builder/TemplateWindow'
import EntryStarterPicker from './EntryStarterPicker'
import type { EntryStarter } from '@/modules/site/domain/entry-probe'
import { COLLECTION_PATHS, isPersonalSurface, FORUM_SCOPE_PATHS, isCollectionScope, isBrowseSurface, isForumBrowse, isForumScope, isMediaTerm, MEDIA_TERM_TAXONOMIES } from '@/modules/site/domain/builder-surfaces'
import { TAXONOMY_INFO } from '@/modules/taxonomy/domain/taxonomy'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import type { ThemeTemplateMeta } from '@/modules/site/domain/theme-templates'
import styles from './homepage.module.css'

type Preset = { id: string; name: string; description: string; module: string; sections: number }
type DestinationAccess = { id: string; enabled: boolean; selectedId?: string | null; conflict?: boolean; exceptions?: number; starters?: EntryStarter[] }
type State = { destinations: DestinationAccess[]; revision: string; templates: ThemeTemplateMeta[]; selectedId: string | null; presets: Preset[]; modules: Record<string, boolean>; createdId?: string }
const endpoint = '/api/admin/homepage'
const framePresets = { 'single-post': 'post-classic', 'single-product': 'product-classic', archive: 'archive-newsletter', search: 'search-help', 'not-found': 'not-found-latest' } as const
const icons: Record<string, string> = { hosting: 'server', journal: 'book', store: 'bag', music: 'music', cinema: 'film', software: 'download', games: 'gamepad' }

function memberDestination(target: PageDestination) {
  return isPersonalSurface(target.surface)
}

function singleEntry(target: PageDestination) {
  return target.ownerFrame === 'single-post' || target.ownerFrame === 'single-product'
}

const destinationGroups = [
  { label: 'تمام صفحه', matches: (target: PageDestination) => !target.surface && !target.ownerFrame && !target.frame },
  { label: 'چیدمان با محتوای اصلی', matches: (target: PageDestination) => !target.surface && !target.ownerFrame && !!target.frame },
  { label: 'پیشخوان و حساب کاربری', matches: memberDestination },
  { label: 'صفحه‌های سفارشی', matches: (target: PageDestination) => target.surface === 'content-page' },
  { label: 'صفحه‌های مرور رسانه', matches: (target: PageDestination) => isBrowseSurface(target.surface) && !isForumBrowse(target.surface) },
  { label: 'صفحه‌های انجمن', matches: (target: PageDestination) => isForumBrowse(target.surface) },
  { label: 'صفحات جزئیات محتوا', matches: (target: PageDestination) => singleEntry(target) || (!!target.surface && target.surface !== 'content-page' && !memberDestination(target) && !isBrowseSurface(target.surface)) },
  { label: 'بایگانی مجله و فروشگاه', matches: (target: PageDestination) => target.ownerFrame === 'archive' },
  { label: 'جست‌وجو و صفحهٔ پیدا نشد', matches: (target: PageDestination) => target.ownerFrame === 'search' || target.ownerFrame === 'not-found' },
]

function destinationDescription(target: PageDestination) {
  if (target.ownerFrame === 'single-post') return 'قالب پیش‌فرض مقاله‌های مجله را با تیتر، تصویر و متن واقعی طراحی کنید. طرح‌های اختصاصی مقاله و شرط‌های دسته‌بندی همچنان اولویت دارند.'
  if (target.ownerFrame === 'single-product') return 'گالری، مشخصات، بخش خرید و تب‌های محصول را در قالب پیش‌فرض بچینید. طرح‌های اختصاصی محصول و شرط‌های دسته‌بندی و نوع کالا همچنان اولویت دارند.'
  if (target.archiveTarget === 'blog') return 'طرح مخصوص بایگانی مجله را انتخاب کنید. بلوک «محتوای اصلی همین بخش» جای فهرست نوشته‌ها و فیلترهای مجله را مشخص می‌کند.'
  if (target.archiveTarget === 'shop') return 'طرح مخصوص بایگانی فروشگاه را انتخاب کنید. بلوک «محتوای اصلی همین بخش» جای فهرست کالاها و فیلترهای فروشگاه را مشخص می‌کند.'
  if (target.ownerFrame === 'archive') return 'طرح مشترک بایگانی مجله و فروشگاه را تعیین کنید. این طرح وقتی به کار می‌رود که برای دسته یا بخش، طرح دیگری وجود نداشته باشد.'
  if (target.ownerFrame === 'search') return 'چیدمان صفحهٔ جست‌وجو را طراحی کنید. کادر جست‌وجو، نتایج و فیلترها در بلوک «محتوای اصلی همین بخش» قرار می‌گیرند.'
  if (target.ownerFrame === 'not-found') return 'چیدمان صفحهٔ خطای ۴۰۴ را طراحی کنید. بلوک «محتوای اصلی همین بخش» پیام اصلی و راه‌های ادامه را نمایش می‌دهد.'
  if (target.surface === 'dashboard') return 'چیدمان و ظاهر پیشخوان را با بلوک‌های واقعی هر کاربر تنظیم کنید. هر کاربر اطلاعات و ابزارهای حساب خودش را می‌بیند.'
  if (target.surface === 'account') return 'ظاهر صفحات حساب را طراحی کنید و بلوک «محتوای اصلی همین بخش» را برای جای‌گذاری ابزارهای حساب به کار ببرید.'
  if (target.surface === 'content-page') return 'قاب پیش‌فرض صفحه‌های سفارشی را طراحی کنید. بلوک «محتوای اصلی همین بخش» عنوان و بدنهٔ هر صفحه را در جای دلخواه نمایش می‌دهد. قالبی که برای یک صفحهٔ مشخص تعیین شده باشد اولویت دارد.'
  if (target.surface === 'studio') return 'چیدمان پروفایل سازندگان را مشخص کنید. معرفی و آثار هر سازنده در بلوک «محتوای اصلی همین بخش» نمایش داده می‌شوند. برای دیدگاه‌های محصولات، قالب جداگانه انتخاب کنید.'
  if (target.surface === 'studio-reviews') return 'طرح صفحهٔ دیدگاه‌های محصولات سازندگان را مشخص کنید. فهرست دیدگاه‌ها و ابزارهای آن در بلوک «محتوای اصلی همین بخش» قرار دارند. در قالب‌ساز می‌توانید برای یک سازنده طرح جداگانه بسازید.'
  if (target.surface === 'celebrity') return 'طرح صفحهٔ هر چهره را مشخص کنید. معرفی و آثار او در بلوک «محتوای اصلی همین بخش» نمایش داده می‌شوند. در قالب‌ساز می‌توانید برای یک چهرهٔ عمومی طرح جداگانه تعیین کنید.'
  if (target.surface === 'member-profile') return 'طرح پیش‌فرض پروفایل‌های عمومی را تعیین کنید. معرفی، تب‌ها و ابزارهای پروفایل در بلوک «محتوای اصلی همین بخش» قرار دارند. در قالب‌ساز می‌توانید برای یک کاربر طرح اختصاصی بسازید.'
  if (target.surface === 'community-post') return 'طرح صفحهٔ پست‌های عمومی را تعیین کنید. متن پست و دیدگاه‌ها در بلوک «محتوای اصلی همین بخش» قرار دارند. برای طراحی یک پست، آن را در شرط‌های قالب‌ساز انتخاب کنید.'
  if (target.surface === 'prompt-template') return 'طرح صفحهٔ الگوهای عمومی پرامپت را تعیین کنید. معرفی، نمونه‌ها و ابزارهای الگو در بلوک «محتوای اصلی همین بخش» جای می‌گیرند.'
  if (target.surface === 'business-profile') return 'طرح پیش‌فرض صفحه‌های عمومی کسب‌وکار را تعیین کنید. معرفی و تجربه‌های کاربران در بلوک «محتوای اصلی همین بخش» قرار دارند. در قالب‌ساز می‌توانید برای هر کسب‌وکار طرح اختصاصی بسازید.'
  if (target.surface === 'music-history') return 'جای آهنگ‌های اخیر و ادامهٔ پخش را با بلوک «محتوای اصلی همین بخش» تعیین کنید. پیش‌نمایش فهرست خالی است و هر کاربر فقط سابقهٔ خودش را می‌بیند.'
  if (target.surface === 'cinema-history') return 'جای فیلم‌ها و قسمت‌ها و پیشرفت تماشا را با بلوک «محتوای اصلی همین بخش» تعیین کنید. پیش‌نمایش فهرست خالی است و هر کاربر فقط سابقهٔ خودش را می‌بیند.'
  if (target.surface === 'business-activity') return 'چیدمان صفحهٔ «فعالیت‌های من» را برای همهٔ حساب‌ها تعیین کنید. درخواست‌ها و ابزارهای پیگیری در بلوک «محتوای اصلی همین بخش» قرار دارند و پیش‌نمایش، حالت مهمان را نشان می‌دهد.'
  if (target.surface === 'browse-games-franchise') return 'چیدمان معرفی مجموعه و فهرست بازی‌های آن را طراحی کنید. برای هر مجموعه با دست‌کم یک بازی عمومی می‌توانید طرح جداگانه بسازید.'
  if (target.surface === 'browse-software-release') return 'برای نسخه‌های عمومی نرم‌افزار طرح مشترک بسازید یا نسخه‌ای را با نام نرم‌افزار، شمارهٔ نسخه یا شناسهٔ انتشار انتخاب کنید. بلوک «محتوای اصلی همین بخش» مشخصات نسخه و فایل‌ها را با دسترسی اصلی نشان می‌دهد. خرید و دانلود در پیش‌نمایش غیرفعال است.'
  if (target.surface === 'browse-music-playlist') return 'طرح صفحهٔ پلی‌لیست‌های عمومی را تعیین کنید. فهرست آهنگ‌ها و کنترل‌های پخش در بلوک «محتوای اصلی همین بخش» قرار دارند. پلی‌لیست‌های شخصی و ویژهٔ اعضا تغییر نمی‌کنند.'
  if (target.surface === 'browse-music-languages') return 'صفحهٔ فهرست زبان‌ها و گویش‌ها را طراحی کنید. جای فهرست و پیوندهای آن را با بلوک «محتوای اصلی همین بخش» تعیین کنید.'
  if (target.surface === 'browse-music-language') return 'برای فهرست آهنگ‌های هر زبان و گویش یک طرح پیش‌فرض بسازید. در قالب‌ساز می‌توانید برای یک زبان یا گویش طرح جداگانه تعیین کنید.'
  if (isMediaTerm(target.surface)) return 'برای همهٔ دسته‌های این بخش طرح پیش‌فرض بسازید. در قالب‌ساز می‌توانید برای هر دسته یا زیردسته طرح جدا انتخاب کنید. بلوک «محتوای اصلی همین بخش» مسیر دسته، فهرست و صفحه‌بندی را حفظ می‌کند.'
  if (target.surface === 'browse-forum-category') return 'این طرح برای فهرست موضوع‌های هر دسته و زیرانجمن است. با انتخاب یک دستهٔ عمومی در پیش‌نمایش، جای عنوان، زیرانجمن‌ها و فهرست را در بلوک «محتوای اصلی همین بخش» ببینید.'
  if (target.surface === 'browse-forum-tag') return 'این طرح برای صفحهٔ هر برچسب انجمن است. در پیش‌نمایش یک برچسب عمومی انتخاب کنید. فهرست موضوع‌ها و فیلترهای آن در بلوک «محتوای اصلی همین بخش» قرار می‌گیرند.'
  if (target.surface === 'browse-forum-badge') return 'برای همهٔ نشان‌های فعال یک طرح بسازید یا نشان خاصی را انتخاب کنید. بلوک «محتوای اصلی همین بخش» توضیحات نشان و فهرست دریافت‌کنندگان را نمایش می‌دهد.'
  if (target.surface === 'browse-forum-group') return 'برای گروه‌های عمومی انجمن طرح پیش‌فرض بگذارید یا یک گروه را انتخاب کنید. فهرست اعضا و ابزارهای هر گروه مطابق دسترسی بازدیدکننده نمایش داده می‌شوند. این طرح شامل باشگاه‌ها و گروه‌های خصوصی نمی‌شود.'
  if (target.surface === 'browse-forum-topic') return 'برای موضوع‌های عمومیِ قابل نمایش در فهرست انجمن طرح پیش‌فرض بسازید یا یک موضوع را انتخاب کنید. بلوک «محتوای اصلی همین بخش» نوشته‌ها، پاسخ‌ها و ابزار پاسخ‌گویی انجمن را مطابق دسترسی بازدیدکننده نمایش می‌دهد.'
  if (target.surface === 'browse-forum-game' || target.surface === 'browse-forum-software' || target.surface === 'browse-forum-studio')
    return 'برای آرشیو پرسش‌ها و گفت‌وگوها طرح پیش‌فرض بسازید یا یک مورد عمومی را انتخاب کنید. تب‌ها، پیوند موضوع تازه و صفحه‌بندی در بلوک «محتوای اصلی همین بخش» باقی می‌مانند.'
  if (isForumBrowse(target.surface)) return 'با بلوک «محتوای اصلی همین بخش» جای فهرست و ابزارهای آن را در صفحه تعیین کنید. هر بازدیدکننده فقط محتوایی را می‌بیند که به آن دسترسی دارد.'
  if (isBrowseSurface(target.surface)) return 'چیدمان این صفحهٔ مرور را مستقل از سایر صفحه‌های رسانه طراحی کنید. بلوک «محتوای اصلی همین بخش» جای نتایج، فیلترها و صفحه‌بندی همین فهرست را مشخص می‌کند.'
  if (target.surface) return 'ظاهر صفحات جزئیات این بخش را طراحی کنید. از داده‌های پویا و بلوک «محتوای اصلی همین بخش» برای نمایش اطلاعات و ابزارهای همان مورد استفاده کنید.'
  if (target.frame) return 'بلوک «محتوای اصلی همین بخش» را یک‌بار در جای دلخواه بگذارید. بدون این بلوک، ابزار اصلی پس از طرح شما نمایش داده می‌شود. صفحه‌های فیلترشده تغییر نمی‌کنند.'
  return 'برای هر بخش یک طرح مستقل انتخاب کنید. تا وقتی آن را منتشر نکنید، بازدیدکننده همان طرح قبلی را می‌بیند.'
}

const forumDirectoryLabels = {
  'browse-forum-category': 'فهرست دسته‌های انجمن',
  'browse-forum-tag': 'آخرین موضوع‌های انجمن',
  'browse-forum-badge': 'فهرست نشان‌های انجمن',
  'browse-forum-group': 'فهرست گروه‌های انجمن',
  'browse-forum-topic': 'آخرین موضوع‌های انجمن',
  'browse-forum-game': 'آخرین موضوع‌های انجمن',
  'browse-forum-software': 'آخرین موضوع‌های انجمن',
  'browse-forum-studio': 'آخرین موضوع‌های انجمن',
}

function discoveryPath({ surface, href }: PageDestination) {
  if (surface === 'studio') return '/studios/'
  if (surface === 'studio-reviews') return '/studios/{id}/reviews /studios/reviews'
  if (surface === 'celebrity') return '/celebrities/'
  if (surface === 'member-profile') return '/u/ /people'
  if (surface === 'community-post') return '/feed/p/'
  if (surface === 'prompt-template') return '/prompts/templates/'
  if (surface === 'business-profile') return '/businesses/{slug}'
  if (surface === 'business-activity') return '/businesses/activity'
  if (isForumScope(surface)) return FORUM_SCOPE_PATHS[surface]
  if (surface === 'browse-software-release') return '/software/{slug}/releases/{id}'
  if (isCollectionScope(surface)) return COLLECTION_PATHS[surface]
  return isMediaTerm(surface) ? TAXONOMY_INFO[MEDIA_TERM_TAXONOMIES[surface]].base + '/' : href
}

function DestinationPicker({ id, destinations, disabled, onSelect }: {
  id: string
  destinations: DestinationAccess[]
  disabled: boolean
  onSelect: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const terms = discoveryTerms(query)
  const allowed = new Set(destinations.map(entry => entry.id))
  const groups = destinationGroups.map(group => ({
    label: group.label,
    items: DESIGN_DESTINATIONS.filter(target => allowed.has(target.id) && group.matches(target)
      && matchesDiscovery(terms, target.name, discoveryPath(target), group.label)),
  })).filter(group => group.items.length)
  const results = groups.flatMap(group => group.items)
  const current = DESIGN_DESTINATIONS.find(target => target.id === id)
  const selected = results.some(target => target.id === id)
  const choose = (value: string) => {
    if (!disabled && allowed.has(value)) {
      setQuery('')
      onSelect(value)
    }
  }
  return <div className={styles.destinations} data-destination-controls>
    <label className={styles.field}>جست‌وجوی مقصد
      <input type="search" className="input" value={query} disabled={disabled} dir="auto"
        placeholder="نام یا نشانی صفحه" aria-describedby="hp-match-count"
        onChange={event => setQuery(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') setQuery('')
          if (event.key === 'Enter' && results.length === 1) {
            event.preventDefault()
            choose(results[0].id)
          }
        }} />
    </label>
    <label className={styles.field}>مقصد طراحی
      <select className="input" data-design-destination-picker disabled={disabled || !results.length}
        value={selected ? id : ''} onChange={event => choose(event.target.value)}>
        {!selected && <option value="" disabled>{!results.length ? 'بدون نتیجه' : terms.length ? 'انتخاب از نتیجه‌ها' : current?.name}</option>}
        {groups.map(group => <optgroup key={group.label} label={group.label}>
          {group.items.map(target => <option key={target.id} value={target.id}>
            {target.surface || target.ownerFrame ? target.name : `${target.name} · ${'\u2066' + target.href + '\u2069'}`}
          </option>)}
        </optgroup>)}
      </select>
    </label>
    <span className={styles.matches} id="hp-match-count" role="status">
      {results.length ? `${results.length.toLocaleString('fa-IR')} مقصد` : 'مقصدی پیدا نشد'}
    </span>
  </div>
}

export default function HomepageSettings() {
  return <Suspense fallback={<p role="status">در حال دریافت طرح‌ها…</p>}><DestinationPage /></Suspense>
}

function DestinationPage() {
  const id = useSearchParams().get('destination') ?? 'home'
  const destination = DESIGN_DESTINATIONS.find(d => d.id === id)
  return destination ? <DefaultDesign key={id} target={destination} /> : <Link href="/admin/homepage">مقصد نامعتبر است. بازگشت به طرح صفحهٔ اول</Link>
}

async function request(url: string, method: string, body?: object, signal?: AbortSignal) {
  const response = await fetch(url, { method, signal, cache: 'no-store', headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}) })
  const value = await response.json()
  if (!response.ok) throw new Error(value.error || 'درخواست انجام نشد')
  return value
}

function archiveConfirmation(templateName: string | undefined, targetName: string, scoped: boolean) {
  if (templateName) return scoped
    ? `«${templateName}» پیش‌فرض «${targetName}» شود؟ طرح‌های مخصوص دسته‌ها اولویت دارند و پیش‌فرض بخش دیگر محفوظ می‌ماند.`
    : `«${templateName}» پیش‌فرض مشترک بایگانی شود؟ طرح‌های مخصوص دسته‌ها و پیش‌فرض‌های مجله و فروشگاه اولویت دارند.`
  return scoped
    ? `پیش‌فرض «${targetName}» برداشته شود؟ طرح مشترکِ قابل نمایش جای آن را می‌گیرد و در صورت نبود آن، طرح اصلی نمایش داده می‌شود. طرح‌های مخصوص دسته‌ها و پیش‌فرض بخش دیگر باقی می‌مانند.`
    : 'پیش‌فرض مشترک بایگانی برداشته شود؟ طرح‌های دسته‌ها و بخش‌ها باقی می‌مانند. برای بایگانی‌های بدون طرح دیگر، طرح اصلی نمایش داده می‌شود.'
}

function DefaultDesign({ target }: { target: PageDestination }) {
  const [data, setData] = useState<State | null>(null), [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(''), [failed, setFailed] = useState(false)
  const [name, setName] = useState(''), [filter, setFilter] = useState('')
  const [starterId, setStarterId] = useState('')
  const running = useRef(false), owned = useRef<HTMLElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    void request(endpoint, 'GET', undefined, controller.signal).then(setData).catch(e => {
      if (!controller.signal.aborted) { setFailed(true); setNotice(e.message) }
    })
    return () => controller.abort()
  }, [])
  async function action(key: string, method: 'GET' | 'PUT' | 'POST', body?: object) {
    if (running.current) return
    running.current = true
    setBusy(key)
    setFailed(false)
    setNotice('')
    try {
      const custom = key === 'blank' || key === 'template-draft' || key.startsWith('copy-')
      const result = await request(custom ? '/api/admin/theme-templates' : endpoint, method, body)
      const value: State = custom ? { ...await request(endpoint, 'GET'), createdId: result.template.id } : result
      setData(value)
      if (method === 'POST') {
        setFilter('')
        setName('')
        setNotice(key === 'entry-draft' || key === 'entry-copy'
          ? 'پیش‌نویس اختصاصی ساخته شد. پس از ویرایش و پیش‌نمایش، از «مدیریت شرط‌های نمایش» آن را برای همین مورد منتشر کنید. طرح پیش‌فرض تغییر نکرد.'
          : 'پیش‌نویس ساخته شد. آن را ویرایش و ذخیره کنید و پیش از انتشار، پیش‌نمایش را ببینید.')
      } else if (key === 'campaign') setNotice('نمایش موقت ثبت شد. طرح پیش‌فرض حفظ شد.')
      else if (key === 'cancel-campaign') setNotice('نمایش موقت لغو شد. طرح در پیش‌نویس‌ها باقی ماند.')
      else setNotice(method === 'PUT' ? `طرح پیش‌فرض «${target.name}» تغییر کرد. نسخهٔ قبلی محفوظ است.` : 'فهرست تازه شد')
      if (method !== 'GET') requestAnimationFrame(() => owned.current?.focus())
    } catch (e) {
      setFailed(true)
      setNotice(e instanceof Error ? e.message : 'عملیات انجام نشد')
      requestAnimationFrame(() => owned.current?.focus())
    } finally { running.current = false; setBusy('') }
  }
  const access = data?.destinations.find(d => d.id === target.id)
  const starters = access?.starters ?? []
  const starter = starters.find(item => item.id === starterId) ?? starters[0]
  const isArchive = target.ownerFrame === 'archive'
  const scopedArchive = !!target.archiveTarget
  const resetLabel = scopedArchive ? 'استفاده از طرح مشترک یا اصلی' : 'بازگشت به طرح اصلی'
  const isThemeDefault = !!(target.surface || target.ownerFrame)
  const hasConflict = isThemeDefault && !!access?.conflict
  const exceptions = access?.exceptions ?? 0
  const choices = data?.templates.filter(template => matchesDestinationType(template, target)) ?? []
  function publish(template: ThemeTemplateMeta | null) {
    if (!data || hasConflict) return
    const confirmation = isArchive
      ? archiveConfirmation(template?.name, target.name, scopedArchive)
      : `«${template?.name || 'طرح اصلی'}» برای بازدیدکنندگان «${target.name}» نمایش داده شود؟`
    if (!window.confirm(confirmation)) return
    void action(template?.id || 'default', 'PUT', { destination: target.id, revision: data.revision, templateId: template?.id ?? null })
  }
  const selected = isThemeDefault ? choices.find(t => t.id === access?.selectedId)
    : choices.find(t => !t.campaign && t.status === 'published' && atDestination(t, target) && (!target.frame || t.placement.frame))
  const campaigns = choices.filter(t => t.campaign && atDestination(t, target))
    .sort((a, b) => (a.window?.startsAt ?? '').localeCompare(b.window?.startsAt ?? ''))
  function campaign(template: ThemeTemplateMeta) {
    const key = template.campaign ? 'cancel-campaign' : 'campaign'
    if (!data || !window.confirm(template.campaign ? `نمایش موقت «${template.name}» لغو و طرح به پیش‌نویس برگردد؟`
      : `«${template.name}» فقط در بازهٔ تعیین‌شده روی «${target.name}» منتشر شود؟ پیش‌فرض فعلی حفظ می‌شود.`)) return
    void action(key, 'PUT', { action: key, destination: target.id, revision: data.revision, templateId: template.id })
  }
  const fallback = !!selected?.solution && data?.modules[selected.solution] === false
  const presets = isThemeDefault ? [] : [...(data?.presets || [])].sort((a,b) => Number(target.modules.includes(b.module)) - Number(target.modules.includes(a.module)))
  const designs = choices.filter(t => t.name.toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a,b) => Number(b.id === data?.createdId) - Number(a.id === data?.createdId) || b.updatedAt.localeCompare(a.updatedAt))
  const native = scopedArchive ? resetLabel : target.id === 'home' ? 'صفحه‌ساز خانه / طرح اصلی سایت' : 'طرح اصلی ' + target.name
  return <div className={`xm-page ${styles.page}`} dir="rtl" data-design-destination={target.id} data-design-surface={target.surface}
    data-design-owner-frame={target.ownerFrame} data-design-archive-target={isArchive ? target.archiveTarget ?? 'shared' : undefined}>
    <header className="tb-hero">
      <div><Link href="/admin/design-studio" className="tb-eyebrow">استودیوی طراحی</Link>
        <h1>طرح {target.name}</h1>
        <p>{destinationDescription(target)}</p>
      </div>
      <div className={styles.actions}>
        {isArchive ? <>
          {target.archiveTarget !== 'shop' && <Link className="btn btn-ghost" href="/blog?page=1" target="_blank" rel="noreferrer"
            data-design-archive-preview="blog">مشاهدهٔ بایگانی مجله</Link>}
          {target.archiveTarget !== 'blog' && <Link className="btn btn-ghost" href="/products?sort=cheap" target="_blank" rel="noreferrer"
            data-design-archive-preview="shop">مشاهدهٔ فهرست فروشگاه</Link>}
        </> : target.href && <Link className="btn btn-ghost" href={target.href} target="_blank" rel="noreferrer">{isForumScope(target.surface)
          ? forumDirectoryLabels[target.surface]
          : target.surface === 'studio' || target.surface === 'studio-reviews' ? 'مشاهدهٔ فهرست سازندگان'
          : target.surface === 'celebrity' ? 'مشاهدهٔ فهرست چهره‌ها'
          : target.surface === 'member-profile' ? 'مشاهدهٔ فهرست کاربران'
          : target.surface === 'community-post' ? 'مشاهدهٔ تازه‌های جامعه'
          : target.surface === 'prompt-template' ? 'مشاهدهٔ کتابخانهٔ پرامپت'
          : target.surface === 'business-profile' ? 'مشاهدهٔ فهرست کسب‌وکارها'
          : target.surface === 'business-activity' ? 'مشاهدهٔ صفحهٔ فعالیت‌های من'
          : target.surface === 'browse-games-franchise' ? 'مشاهدهٔ مجموعه‌های بازی'
          : target.surface === 'browse-software-release' ? 'مشاهدهٔ فهرست نسخه‌های نرم‌افزار'
          : target.surface === 'browse-music-playlist' ? 'مشاهدهٔ فهرست پلی‌لیست‌ها'
          : target.surface === 'browse-music-language' ? 'مشاهدهٔ فهرست زبان‌ها'
          : isMediaTerm(target.surface) ? 'مرور بخش' : (singleEntry(target) || (target.surface && !memberDestination(target) && !isBrowseSurface(target.surface))) ? 'مشاهدهٔ بخش' : `مشاهدهٔ ${target.name}`}</Link>}
        {target.surface === 'content-page' && <Link className="btn btn-ghost" href="/admin/pages">مدیریت صفحه‌ها</Link>}
        <Link className="btn btn-ghost" href="/admin/theme-builder">قالب‌ها و شرط‌های نمایش</Link></div>
    </header>
    {!data && !notice && <p role="status">در حال دریافت طرح‌ها…</p>}
    {!data && notice && <p role="alert">{notice}</p>}
    {data && <DestinationPicker id={target.id} destinations={data.destinations} disabled={!!busy}
      onSelect={id => {
        const url = new URL(window.location.href)
        url.searchParams.set('destination', id)
        window.history.pushState(null, '', url.href)
      }} />}
    {data && !access && <p role="alert">برای انتخاب طرح این مقصد، دسترسی مدیریت آن بخش لازم است.</p>}
    {data && access && <>
      <section className={`card ${styles.current}`} aria-labelledby="hp-current" data-default-conflict={hasConflict || undefined}>
        <div><span className="badge">پیش‌فرض {target.name}</span><h2 id="hp-current">{hasConflict ? 'قواعد نمایش نیازمند بررسی است' : selected?.name || native}</h2>
          <WindowSummary fa value={selected?.window} />
          {campaigns.length > 0 && <div className={styles.campaigns} data-campaigns="">
            <strong>طرح‌های موقت این صفحه</strong>
            <p>بیرون بازه‌های زیر، پیش‌فرض همین صفحه اعمال می‌شود. تغییر پیش‌فرض، زمان‌بندی را لغو نمی‌کند.</p>
            {campaigns.map(item => <div key={item.id}>
              <span>{item.name}</span>
              <WindowSummary fa value={item.window} />
              <button className="btn btn-ghost btn-sm" type="button" disabled={!!busy}
                aria-label={`لغو نمایش موقت ${item.name}`} onClick={() => campaign(item)}>لغو نمایش موقت</button>
            </div>)}
          </div>}
          {hasConflict && <p className={styles.conflict} role="alert">این مقصد چند قالب عمومی یا یک قالب با قواعد ترکیبی نمایش و استثنا دارد. برای انتخاب یا بازنشانی پیش‌فرض، ابتدا قواعد را در سازندهٔ قالب‌ها بررسی کنید.</p>}
          {!access.enabled ? <p role="status">این بخش غیرفعال یا در حال نگهداری است. می‌توانید پیش‌نویس آماده کنید.</p>
            : fallback ? <p role="status">{scopedArchive
              ? 'ماژول این قالب در دسترس نیست. برای این بخش از طرح مشترکِ قابل نمایش یا طرح اصلی استفاده می‌شود.'
              : 'ماژول این قالب در دسترس نیست. فعلاً طرح اصلی نمایش داده می‌شود.'}</p>
              : !hasConflict && !isArchive && <p>برای امتحان کردن تغییرات، روی یک نسخهٔ جدا کار کنید. بازگشت به طرح اصلی هیچ نسخه‌ای را حذف نمی‌کند.</p>}
          {isArchive && <p className={styles.archivePriority} data-design-archive-fallback>
            <strong>ترتیب نمایش بایگانی</strong> ابتدا طرح دسته، سپس طرح مخصوص بخش، بعد طرح مشترک و در پایان طرح اصلی نمایش داده می‌شود.
            {scopedArchive && ' برداشتن پیش‌فرض این بخش، طرح‌های دسته‌ها و پیش‌فرض بخش دیگر را نگه می‌دارد.'}
          </p>}
          {isThemeDefault && exceptions > 0 && <p className={styles.exceptions} data-design-exceptions={exceptions}>
            {exceptions.toLocaleString('fa-IR')} قالب با شرط اختصاصی منتشر شده است. این قالب‌ها با تغییر پیش‌فرض باقی می‌مانند.
          </p>}
        </div>
        <div className={styles.actions}>
          {selected ? <button className="btn btn-primary" type="button" disabled={!!busy} onClick={() => void action('copy-' + selected.id, 'POST', { action: 'duplicate', id: selected.id })}>ساخت کپی برای ویرایش</button>
            : target.id === 'home' && <Link className="btn btn-ghost" href="/admin/builder/home">ویرایش صفحه‌ساز خانه</Link>}
          {(selected || hasConflict) && <button className="btn btn-ghost" type="button" data-design-reset
            disabled={!!busy || hasConflict} onClick={() => publish(null)}>{resetLabel}</button>}
          {hasConflict && <Link className="btn btn-ghost" href="/admin/theme-builder">بررسی قواعد نمایش</Link>}
        </div>
      </section>
      {starter && <EntryStarterPicker starters={starters} selected={starter} onChange={setStarterId} disabled={!!busy} />}
      {access.enabled && hasDestinationSamples(target) &&
        <PublicSamples revision={data.revision} target={target} busy={busy}
          create={(sample, copyRevision) => void action(copyRevision ? 'entry-copy' : 'entry-draft', 'POST',
            { action: 'entry-draft', destination: target.id, sample, copyRevision,
              starter: target.ownerFrame && !copyRevision ? starter?.id : undefined })} />}
      <form className={styles.start} onSubmit={event => {
        event.preventDefault()
        const draftName = name.trim() || 'طرح جدید ' + target.name
        if (target.ownerFrame) {
          void action('template-draft', 'POST', { type: target.ownerFrame, name: draftName, preset: starter?.id ?? framePresets[target.ownerFrame],
            archiveTarget: target.archiveTarget })
        } else if (target.surface) {
          void action('template-draft', 'POST', { type: 'surface', surface: target.surface, name: draftName, preset: starter?.id })
        }
        else void action('blank', 'POST', { type: 'page', name: draftName })
      }}>
        <label className={styles.field}>نام طرح جدید<input className="input" placeholder={'طرح جدید ' + target.name} value={name} onChange={event => setName(event.target.value)} maxLength={80}/></label>
        <button className="btn btn-primary" type="submit" data-design-create disabled={!!busy}>{isThemeDefault ? 'ساخت پیش‌نویس' : 'ساخت صفحهٔ خالی'}</button>
        {!isThemeDefault && <a className="btn btn-ghost" href="#hp-library">شروع با طرح آماده</a>}
      </form>
      {access.enabled && isBrowseSurface(target.surface) &&
        <BrowseCopy target={target} templates={data.templates} destinations={data.destinations} busy={busy} revision={data.revision}
          copy={(sourceId, copyRevision) => void action('browse-copy', 'POST', { action: 'browse-copy', destination: target.id, sourceId, revision: data.revision, copyRevision })} />}
      <section ref={owned} tabIndex={-1} aria-labelledby="hp-owned" className={styles.owned}>
        <h2 id="hp-owned">نسخه‌های شما</h2>
        {notice && <p className={`xm-notice${failed ? ' is-error' : ''}`} role={failed ? 'alert' : 'status'}>{notice}</p>}
        <div className={styles.actions}>
          <input type="search" aria-label="جست‌وجوی طرح‌ها" className="input" placeholder="جست‌وجوی طرح‌ها" value={filter} onChange={e => setFilter(e.target.value)}/>
          <button className="btn btn-ghost" type="button" disabled={!!busy} onClick={() => void action('refresh', 'GET')}>تازه‌کردن فهرست</button>
        </div>
        <div className={styles.grid}>{designs.map(template => {
          const active = template.id === selected?.id
          const elsewhere = !isThemeDefault && template.placement.kind !== 'none' && !atDestination(template, target)
          const conditional = isThemeDefault && !isDestinationDefault(template, target)
          return <article className={`card ${styles.card}`} key={template.id} data-created={data.createdId === template.id || undefined}
            data-design-template={template.id} data-design-conditional={conditional || undefined}>
            <div><span className="badge">{active ? 'پیش‌فرض فعلی' : conditional ? (template.conditions.length ? 'دارای شرط اختصاصی' : 'بدون شرط نمایش') : elsewhere ? 'دارای جایگاه دیگر' : template.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}</span>
              <h3>{template.name}</h3><WindowSummary fa value={template.window} /><small>{new Date(template.updatedAt).toLocaleDateString('fa-IR')}</small></div>
            <div className={styles.actions}>
              {!elsewhere && <Link className="btn btn-ghost" href={`/admin/builder/${template.id}`} target="_blank" rel="noreferrer">{active ? 'ویرایش مستقیم طرح فعال' : 'ویرایش'}</Link>}
              <Link className="btn btn-ghost" href={`/admin/builder/preview/${template.id}`} target="_blank" rel="noreferrer">پیش‌نمایش</Link>
            </div>
            {template.campaign && !elsewhere ? <Link className="btn btn-ghost" href="/admin/theme-builder">ویرایش زمان نمایش موقت</Link>
              : conditional ? <Link className="btn btn-ghost" href="/admin/theme-builder">مدیریت شرط‌های نمایش</Link>
              : elsewhere ? <button className="btn btn-ghost" type="button" disabled={!!busy} onClick={() => void action('copy-' + template.id, 'POST', { action: 'duplicate', id: template.id })}>کپی برای {target.name}</button>
              : !active && <button className="btn btn-primary" type="button" data-design-publish disabled={!!busy || !access.enabled || hasConflict || (!!template.solution && !data.modules[template.solution])} onClick={() => publish(template)}>انتشار و انتخاب برای {target.name}</button>}
            {!isThemeDefault && !target.frame && template.placement.kind === 'none' && template.window?.startsAt && template.window.endsAt &&
              <button className="btn btn-ghost" type="button" data-design-campaign
                disabled={!!busy || !access.enabled || (!!template.solution && !data.modules[template.solution])}
                onClick={() => campaign(template)}>نمایش موقت با حفظ پیش‌فرض</button>}
          </article>
        })}</div>
        {!designs.length && <p className="muted">{filter ? 'طرح موردنظر پیدا نشد.' : isThemeDefault ? 'برای این مقصد هنوز قالبی ندارید. یک پیش‌نویس بسازید و آن را در صفحه‌ساز ویرایش کنید.' : 'هنوز طرحی نساخته‌اید. با صفحهٔ خالی یا یکی از طرح‌های زیر شروع کنید.'}</p>}
      </section>
      {!isThemeDefault && <section aria-labelledby="hp-library"><h2 id="hp-library">طرح‌های تخصصی</h2><p className="muted">ابتدا یک نسخهٔ پیش‌نویس بسازید؛ متن، ترتیب، رنگ و افکت‌ها را ویرایش کنید و پس از پیش‌نمایش، آن را برای مقصد دلخواه انتخاب کنید.</p><div className={styles.grid}>{presets.map(p => <article className={`card ${styles.card}`} key={p.id}>
        <div className={styles.preview} data-kind={p.module} aria-hidden="true"><Icon name={icons[p.module]} size={36} /><div className={styles.lines}><i /><i /><i /></div><div className={styles.tiles}><i /><i /><i /><i /></div></div><div><span className="badge">{p.sections.toLocaleString('fa-IR')} بخش قابل ویرایش</span><h3>{p.name}</h3><p>{p.description}</p></div>{!data.modules[p.module] && <p className="muted">ماژول این بخش خاموش است؛ می‌توانید طرح بسازید، اما برای نمایش باید بخش را از مدیریت افزونه‌ها فعال کنید.</p>}<button className="btn btn-primary" type="button" disabled={!!busy} onClick={() => void action(p.id, 'POST', { presetId: p.id })}>{busy === p.id ? 'در حال ساخت…' : `ساخت نسخهٔ ${p.name}`}</button>
      </article>)}</div></section>}
    </>}
    <div className={styles.actions}><Link href="/admin/branding">هویت سایت</Link><Link href="/admin/studio">تنظیم منو و ظاهر</Link></div>
  </div>
}
