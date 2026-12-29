'use client'

import { useState } from 'react'
import type { BuilderDoc, BuilderWidget } from '@/modules/site/domain/builder'
import { resolveQuery, type NamedQuery } from '@/modules/site/domain/builder-queries'
import { applyFeedPreset, feedPresets, sameFeedQuery, type FeedPreset } from './feed-presets'
import { templateListing, type TemplateListing } from './template-listing'
import './feed-presets.css'

type Props = {
  queries?: NamedQuery[]
  pageId: string
  doc: BuilderDoc
  widget: BuilderWidget
  L: (en: string, fa: string) => string
  onApply: (props: BuilderWidget['props']) => void
}

type Listing = { status: 'idle' | 'loading' | 'failed' } |
  { status: 'ready'; templates: NonNullable<TemplateListing['mine']> }
type Group = { id: string; label: string; presets: FeedPreset[] }

const sortLabels: Record<string, [string, string]> = {
  latest: ['Latest', 'تازه‌ترین'], oldest: ['Oldest', 'قدیمی‌ترین'],
  popular: ['Most viewed', 'پربازدیدترین'], title: ['Title', 'عنوان'],
  default: ['Store order', 'ترتیب فروشگاه'], newest: ['Newest', 'جدیدترین'],
}
const filterLabels: Record<string, [string, string]> = {
  none: ['No filter', 'بدون فیلتر'], category: ['Category', 'دسته‌بندی'],
  search: ['Search', 'جست‌وجو'], both: ['Category and search', 'دسته‌بندی و جست‌وجو'],
}

function navigationRows(props: FeedPreset['props'], L: Props['L'], count: (value: string) => string) {
  const rows: [string, string][] = []
  rows.push([L('Pagination', 'صفحه‌بندی'), props.paging === 'server' ? L('Server', 'سمت سرور')
    : props.pageSize === '0' ? L('None', 'بدون صفحه‌بندی') : L('Local', 'محلی')])
  if (props.paging !== 'server' && props.pageSize !== '0') rows.push([L('Cards per page', 'تعداد کارت در هر صفحه'), count(props.pageSize)])
  rows.push([L('List filters', 'فیلترهای فهرست'), L(...filterLabels[props.filter])])
  if (props.facetMode && ['category', 'both'].includes(props.filter)) {
    const modes: Record<string, [string, string]> = {
      primary: ['Primary only', 'فقط دستهٔ اصلی'], assigned: ['One assigned category', 'یک دستهٔ اصلی یا فرعی'],
      any: ['Any selected category', 'حداقل یکی از دسته‌های انتخابی'], all: ['All selected categories', 'همهٔ دسته‌های انتخابی'],
    }
    rows.push([L('Category matching', 'روش تطبیق دسته‌ها'), L(...modes[props.facetMode])])
  }
  return rows
}

function journalRows(props: FeedPreset['props'], L: Props['L'], count: (value: string) => string) {
  const rows: [string, string][] = []
  if (props.tags) {
    const label = props.tagMode === 'exclude' ? L('Excluded tags', 'برچسب‌های مستثنا')
      : props.tagMode === 'all' ? L('All of these tags', 'همهٔ این برچسب‌ها') : L('Any of these tags', 'حداقل یکی از این برچسب‌ها')
    rows.push([label, props.tags === '@current' ? L('Current article tags', 'برچسب‌های مقالهٔ جاری')
      : props.tags === '@missing' ? L('Unavailable', 'در دسترس نیست')
      : props.tags.split(',').map(id => '#' + count(id)).join(L(', ', '، '))])
  }
  const selected = props.authors === '@current' ? L('Current article author', 'نویسندهٔ مطلب جاری')
    : props.authors === '@missing' ? L('Unavailable', 'در دسترس نیست')
    : props.authors ? props.authors.split(',').map(id => '#' + count(id)).join(L(', ', '، ')) : L('All authors', 'همهٔ نویسندگان')
  rows.push([props.authors && props.authorMode === 'exclude' ? L('Excluded authors', 'نویسندگان مستثنا') : L('Authors', 'نویسندگان'), selected])
  return rows
}

const relationshipLabels: Record<string, [string, string]> = {
  product: ['Mentioning this product', 'دارای پیوند به این محصول'],
  shared: ['Linked items in common', 'پیوند مشترک با این مقاله'],
  article: ['Linked from this article', 'محصولات پیوندشده در این مقاله'],
}

function selectionRows(props: FeedPreset['props'], L: Props['L'], count: (value: string) => string) {
  const rows: [string, string][] = []
  if (props.entries) {
    const label = props.entryMode === 'exclude' ? L('Excluded items', 'موارد مستثنا') : L('Selected items', 'موارد انتخابی')
    rows.push([label, props.entries === '@missing' ? L('Unavailable', 'در دسترس نیست')
      : props.entries.split(',').map(id => '#' + count(id)).join(L(', ', '، '))])
  }
  if (Object.hasOwn(relationshipLabels, props.relationship)) {
    rows.push([L('Relationship', 'ارتباط محتوا'), L(...relationshipLabels[props.relationship])])
  }
  return rows
}

export function Summary({ preset, source, includeNavigation, server, L }: {
  preset: FeedPreset; source: string; includeNavigation: boolean; server: boolean; L: Props['L']
}) {
  const props = preset.props
  const count = (value: string) => Number(value).toLocaleString(L('en-US', 'fa-IR'))
  const rows: [string, string][] = [
    [L('Source', 'منبع'), source],
    [L('Order', 'ترتیب'), props.entries && props.entryMode === 'manual' ? L('Manual order', 'ترتیب دستی') : L(...sortLabels[props.sort])],
    [L('Category', 'دسته‌بندی'), props.category === '@section'
      ? L('Current section', 'همین بخش')
      : props.category || L('All categories', 'همهٔ دسته‌ها')],
    [L('Selection', 'انتخاب محتوا'), props.featured === 'only' ? L('Featured only', 'فقط ویژه‌ها') : L('All', 'همه')],
  ]
  rows.push(...selectionRows(props, L, count))
  if (preset.type === 'posts') rows.push(...journalRows(props, L, count))
  if (preset.type === 'products') rows.push([L('Product type', 'نوع محصول'), props.kind === 'VIRTUAL'
    ? L('Digital only', 'فقط مجازی')
    : props.kind === 'PHYSICAL' ? L('Physical only', 'فقط فیزیکی') : L('All', 'همه')])
  if (props.skip !== '0') rows.push([L('Skip first', 'رد کردن از ابتدا'), count(props.skip)])
  if (includeNavigation) {
    rows.push(...navigationRows(props, L, count))
  }
  rows.push([server ? L('Cards per page', 'تعداد کارت در هر صفحه')
    : L('Maximum items', 'حداکثر موارد'), count(props.limit)])
  return <dl className="bld-feed-summary" aria-label={L('Preset settings', 'تنظیمات الگو')}>
    {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>)}
  </dl>
}

function presetGroups(doc: BuilderDoc, widget: BuilderWidget, listing: Listing, L: Props['L'], queries?: NamedQuery[]) {
  if (listing.status === 'idle') return []
  const groups: Group[] = [
    { id: 'current', label: L('This page', 'همین صفحه'), presets: feedPresets(doc, widget, queries, true) },
  ]
  if (listing.status === 'ready') for (const template of listing.templates) {
    if (!template.doc || template.kind === 'post') continue
    const presets = feedPresets(template.doc, widget, queries)
    if (presets.length) groups.push({ id: 'saved:' + template.id, label: L(template.nameEn || template.name, template.name), presets })
  }
  return groups.filter(group => group.presets.length)
}

const keyOf = (group: Group, preset: FeedPreset) => JSON.stringify([group.id, preset.id])

function PresetPicker({ available, value, L, onSelect }: {
  available: Group[]; value: string; L: Props['L']; onSelect: (value: string) => void
}) {
  if (!available.length) return null
  return <label className="bld-field">
    <span>{L('Query preset', 'الگوی انتخاب')}</span>
    <select className="select" data-feed-presets="select" value={value}
      onChange={event => onSelect(event.currentTarget.value)}>
      <option value="">{L('Select a preset', 'انتخاب الگو')}</option>
      {available.map(group => <optgroup key={group.id} label={group.label}>
        {group.presets.map((item, index) => {
          const label = L(item.titleEn || item.title, item.title || item.titleEn)
          const number = (index + 1).toLocaleString(L('en-US', 'fa-IR'))
          return <option key={item.id} value={keyOf(group, item)}>
            {group.presets.length === 1 && label ? label : L(`Block ${number}`, `بلوک ${number}`) + (label ? ' · ' + label : '')}
          </option>
        })}
      </optgroup>)}
    </select>
  </label>
}

function FeedPresetPanel({ pageId, doc, widget, L, onApply, queries }: Props) {
  const [listing, setListing] = useState<Listing>({ status: 'idle' })
  const [selected, setSelected] = useState('')
  const [includeNavigation, setIncludeNavigation] = useState(false)

  const load = async () => {
    setListing({ status: 'loading' })
    try {
      const result = await templateListing(pageId)
      if (!result || !Array.isArray(result.mine)) throw new Error('Templates unavailable')
      setListing({ status: 'ready', templates: result.mine })
    } catch {
      setListing({ status: 'failed' })
    }
  }
  const available = presetGroups(doc, widget, listing, L, queries)
  const group = available.find(group => group.presets.some(item => keyOf(group, item) === selected))
  const preset = group?.presets.find(item => keyOf(group, item) === selected)
  const effective = resolveQuery(widget, queries?.find(query => query.id === widget.props.queryId))
  const matches = preset ? sameFeedQuery(effective, preset, includeNavigation) : false
  const server = (includeNavigation ? preset?.props.paging : effective.props.paging) === 'server'
  const name = widget.type === 'posts' ? L('Post query presets', 'الگوی انتخاب مطالب') : L('Product query presets', 'الگوی انتخاب محصولات')
  return <details className="bld-style bld-feed-presets"
    onToggle={event => { if (event.currentTarget.open && listing.status === 'idle') void load() }}>
    <summary data-feed-presets="toggle">{name}</summary>
    <div className="bld-feed-preset-body">
      <PresetPicker available={available} value={preset ? selected : ''} L={L}
        onSelect={value => { setSelected(value); setIncludeNavigation(false) }} />
      {listing.status === 'loading' && <p role="status">{L('Loading saved templates…', 'در حال بارگیری قالب‌های ذخیره‌شده…')}</p>}
      {listing.status === 'failed' && <p role="alert">{L('Saved templates could not be loaded.', 'قالب‌های ذخیره‌شده بارگیری نشدند.')}</p>}
      {listing.status === 'ready' && !available.length && <p role="status">
        {L('No compatible query was found on this page or in saved page templates.', 'الگوی سازگار در این صفحه یا قالب‌های ذخیره‌شده پیدا نشد.')}
      </p>}
      {group && preset && <>
        {widget.props.queryId && <p>{L('Copied fields override the shared query on this block.', 'فیلدهای کپی‌شده فقط در این بلوک جایگزین مقادیر الگوی مشترک می‌شوند.')}</p>}
        <label className="bld-feed-navigation">
          <input type="checkbox" data-feed-presets="navigation" checked={includeNavigation} onChange={event => setIncludeNavigation(event.currentTarget.checked)} />
          <span>{L('Copy pagination and filters too', 'کپی صفحه‌بندی و فیلترها')}</span>
        </label>
        <Summary preset={preset} source={group.label} includeNavigation={includeNavigation} server={server} L={L} />
        {matches && <p role="status">{L('These settings already match this block.', 'تنظیمات این بلوک همین حالا با الگو یکسان است.')}</p>}
      </>}
      <div className="bld-feed-preset-actions">
        {preset && <button type="button" className="btn btn-primary btn-sm" data-feed-presets="apply" disabled={matches}
          onClick={() => onApply(applyFeedPreset(widget, preset, includeNavigation, effective))}>{L('Apply preset', 'اعمال الگو')}</button>}
        <button type="button" className="btn btn-ghost btn-sm" data-feed-presets="reload" disabled={listing.status === 'loading'}
          onClick={() => void load()}>{listing.status === 'failed' ? L('Retry templates', 'تلاش دوبارهٔ بارگیری قالب‌ها') : L('Refresh templates', 'تازه‌کردن قالب‌ها')}</button>
      </div>
      <p className="muted">{L(
        'Applying a query keeps this block’s title, card design and styles. To reuse a query later, save its page in Templates → Save the current page as a template.',
        'اعمال الگو عنوان، طراحی کارت و استایل‌های این بلوک را حفظ می‌کند. برای استفادهٔ دوباره از تنظیمات انتخاب، صفحه را از «قالب‌ها ← ذخیرهٔ صفحهٔ فعلی به‌عنوان قالب» ذخیره کنید.',
      )}</p>
    </div>
  </details>
}

export default function FeedPresets(props: Props) {
  if (props.widget.type !== 'posts' && props.widget.type !== 'products') return null
  return <FeedPresetPanel key={`${props.pageId}:${props.widget.id}`} {...props} />
}
