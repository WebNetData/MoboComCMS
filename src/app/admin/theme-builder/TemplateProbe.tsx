'use client'

import ForumScopePicker from './ForumScopePicker'
import { inTemplateWindow, nextTemplateChange } from '@/modules/site/domain/template-window'
import EntryProbeResult from './EntryProbeResult'
import { englishSurfaceName } from './surface-labels'
import { BUILDER_SURFACES, hasSurfaceSamples, surfaceCondition, SURFACE_LABELS, type BuilderSurface } from '@/modules/site/domain/builder-surfaces'
import { useEffect, useState } from 'react'
import {
  conditionsScore,
  SEARCH_STATES, SEARCH_STATE_LABELS, type SearchState,
  pickTemplate,
  THEME_TYPE_LABELS,
  type RenderContext,
  type ThemeTemplateMeta,
  type ThemeTemplateType,
} from '@/modules/site/domain/theme-templates'
import s from '@/components/Growth.module.css'

type Category = { id: number; name: string; parentId: number | null }
type Props = {
  editableTypes: ThemeTemplateType[]
  productPresets: { id: string; fa: string; en: string }[]
  templates: ThemeTemplateMeta[]
  postCategories: Category[]
  productCategories: Category[]
  fa: boolean
}
const routes = {
  page:['برگهٔ محتوایی','Page'],
  section:['بخش اختصاصی','Section'],
  surface:['حساب و رسانه','Account and media'],
  archive:['آرشیو','Archive'],
  other:['مسیرهای دیگر','Other'],
  home: ['خانه', 'Home'],
  blog: ['مجله', 'Journal'],
  shop: ['فروشگاه', 'Store'],
  post: ['مقاله', 'Article'],
  product: ['کالا', 'Product'],
  search: ['جست‌وجو', 'Search'],
  'not-found': ['یافت نشد', 'Not found'],
}
const bodies: Partial<Record<RenderContext['route'], ThemeTemplateType>> = {
  archive:'archive',surface:'surface',home:'page',blog:'page',shop:'page',section:'page',
  post: 'single-post',
  product: 'single-product',
  search: 'search',
  'not-found': 'not-found',
}

export default function TemplateProbe({ templates, editableTypes, productPresets, postCategories, productCategories, fa }: Props) {
  const [route, setRoute] = useState<keyof typeof routes>('home')
  const [searchState, setSearchState] = useState<SearchState>('search-start')
  const [category, setCategory] = useState('')
  const [entry, setEntry] = useState('')
  const [productKind, setProductKind] = useState('')
  const [simulate, setSimulate] = useState(false)
  const [sampleTime, setSampleTime] = useState('')
  const [now, setNow] = useState(Date.now)
  const deadline = nextTemplateChange(templates, now)
  useEffect(() => {
    if (!deadline) return
    const timer = setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(1, deadline - Date.now())))
    return () => clearTimeout(timer)
  }, [deadline, now])
  const labels = (persian: string, english: string) => (fa ? persian : english)
  const [surface,setSurface]=useState<BuilderSurface>('dashboard')
  const surfaceHasEntry = hasSurfaceSamples(surface)
  const single = route === 'post' ? 'single-post' : route === 'product' ? 'single-product' : null
  const entryId = surfaceCondition('entry:' + entry) ? Number(entry) : undefined
  const canInspect = single && editableTypes.includes(single) && entryId
  const inspecting = !!canInspect && !simulate
  const [archiveOf,setArchive]=useState<'posts'|'products'>('posts')
  const [slug,setSlug]=useState('')
  const cats=route==='archive' ? archiveOf==='posts'?postCategories:productCategories : route==='post'?postCategories:productCategories
  const sections=templates.filter(item => item.status === 'published' && item.type === 'page' && item.placement?.kind === 'section')
  const sectionSlug=slug.trim().toLowerCase()
  const ancestors = new Set<number>()
  const byId = new Map(cats.map(item=>[item.id,item]))
  let current = byId.get(Number(category))
  while (current && !ancestors.has(current.id)) {
    ancestors.add(current.id)
    const parent = current.parentId
    current = parent === null ? undefined : byId.get(parent)
  }
  const ctx: RenderContext = {
    route,
    ...(route === 'search' ? { searchState } : {}),
    ...(route==="archive"?{archiveOf,archiveCategoryIds:[...ancestors]}:route==="section"?{sectionSlug}:route==="surface"?{surface,entryId:surfaceHasEntry ? entryId : undefined}:{}),
    ...(route === 'post'
      ? { postId: entryId, postCategoryIds: [...ancestors] }
      : route === 'product'
        ? { productId: entryId, productKind, productCategoryIds: [...ancestors] }
        : {}),
  }
  const types: ThemeTemplateType[] = ['header', 'footer']
  const at = !inspecting && sampleTime ? new Date(sampleTime).valueOf() : now
  const eligible = templates.filter(item => inTemplateWindow(item, at))
  const body = bodies[route]
  if (body) types.splice(1, 0, body)
  return (
    <details className={s.desk} data-hue="iris">
      <summary>{labels('استودیوی قالب · آزمون قواعد نمایش', 'Studio · test display rules')}</summary>
      <p>
        {labels(
          'برای مقاله و محصول، یک نمونه را انتخاب کنید تا طرح فعلی را ببینید. در شبیه‌سازی، فقط شرط‌های واردشده بررسی می‌شوند.',
          'Choose an article or product to see its current design. Simulation uses only the values you supply.',
        )}
      </p>
      <div className={s.tools}>
        <label>
          {labels('صفحه', 'Page')}
          <select
            value={route}
            onChange={(e) => {
              setRoute(e.target.value as keyof typeof routes)
              setCategory('')
              setEntry('')
              setProductKind('')
              setSimulate(false)
            }}
          >
            {Object.entries(routes).map(([id, names]) => (
              <option key={id} value={id}>
                {names[fa ? 0 : 1]}
              </option>
            ))}
          </select>
        </label>
        {!inspecting && templates.some(item => item.window) && <div>
          <label>{labels('شبیه‌سازی در زمان محلی', 'Simulate at local time')}
            <input type="datetime-local" name="probeTime" dir="ltr" value={sampleTime}
              onChange={event => setSampleTime(event.target.value)} />
          </label>
          {sampleTime && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setSampleTime(''); setNow(Date.now()) }}>
            {labels('بازگشت به اکنون', 'Use current time')}
          </button>}
        </div>}
        {route==='section' && <label>{labels('نامک بخش','Section slug')}
          <input list="studio-slugs" dir="ltr" maxLength={80} value={slug} onChange={e=>setSlug(e.target.value)}/>
          <datalist id="studio-slugs">{sections.map(item=><option key={item.id} value={item.placement.slug||''}/>)}</datalist>
        </label>}
        {route==='surface' && <label>{labels('محل نمایش','Surface')}
          <select value={surface} onChange={e=>{setSurface(e.target.value as BuilderSurface);setEntry('')}}>
            {BUILDER_SURFACES.map(id=><option key={id} value={id}>{fa ? SURFACE_LABELS[id] : englishSurfaceName(id, id)}</option>)}
          </select>
        </label>}
        {route === 'search' && <label>{labels('وضعیت جست‌وجو', 'Search state')}
          <select data-search-probe="" value={searchState} onChange={e => setSearchState(e.target.value as SearchState)}>
            {SEARCH_STATES.map(state => <option key={state} value={state}>{SEARCH_STATE_LABELS[state][fa ? 1 : 0]}</option>)}
          </select>
        </label>}
        {route==='archive' && <label>{labels('نوع آرشیو','Archive type')}
          <select value={archiveOf} onChange={e=>{setArchive(e.target.value==='products'?'products':'posts');setCategory('')}}>
            <option value="posts">{labels('مجله','Journal')}</option><option value="products">{labels('فروشگاه','Store')}</option>
          </select>
        </label>}
        {(route === 'product' || route === 'post' || route==='archive' || (route==='surface' && surfaceHasEntry)) && (
          <>
            {route === 'surface' && surfaceHasEntry ?
              <ForumScopePicker key={surface} surface={surface} fa={fa} value={entry} onChange={setEntry} optional />
              : single && editableTypes.includes(single) ?
                <ForumScopePicker key={single} surface={single} value={entry} onChange={id => {
                  setEntry(id)
                  setSimulate(false)
                }} fa={fa} optional />
              : route!=='archive' && <label>
              {labels('شناسه', 'ID')}
              <input type="number" min={1} value={entry} onChange={(e) => setEntry(e.target.value)} />
            </label>}
            {!!canInspect && <button type="button" data-probe-toggle="" aria-pressed={simulate}
              onClick={() => setSimulate(value => !value)}>
              {simulate ? labels('بازگشت به طرح فعلی', 'Show current design') : labels('شبیه‌سازی دستی', 'Simulate manually')}
            </button>}
            {route === 'product' && !inspecting && (
              <label>
                {labels('نوع کالا', 'Product kind')}
                <select value={productKind} onChange={(e) => setProductKind(e.target.value)}>
                  <option value="">{labels('نامشخص', 'Unspecified')}</option>
                  <option value="PHYSICAL">{labels('فیزیکی', 'Physical')}</option>
                  <option value="VIRTUAL">{labels('مجازی', 'Virtual')}</option>
                </select>
              </label>
            )}
            {route!=='surface' && !inspecting && <label>
              {labels('دسته', 'Category')}
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{labels('بدون دسته', 'No category')}</option>
                {cats.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>}
          </>
        )}
      </div>
      {inspecting && single && entryId ? <EntryProbeResult
        key={[single, entryId, ...templates.map(item => item.updatedAt)].join('/')}
        type={single} id={entryId} templates={templates} categories={cats} productPresets={productPresets} fa={fa} />
      : <div className={s.grid} data-probe-simulation="" aria-live="polite">
        {types.map((type) => {
          const candidates=type==='surface'?eligible.filter(item=>item.surface===surface):eligible
          const chosen=type==='page'?candidates.find(item=>item.type==='page' && item.status==='published' &&
            item.placement?.kind===route && (route!=='section'||item.placement.slug===sectionSlug)):pickTemplate(candidates,type,ctx,at)
          const others = type==='page'?[]:candidates.filter(
            (item) =>
              item.status === 'published' &&
              item.type === type &&
              item.id !== chosen?.id &&
              conditionsScore(item.conditions, ctx) > 0,
          )
          return (
            <div key={type} className={s.metric}>
              <small>{THEME_TYPE_LABELS[type][fa ? 'fa' : 'en']}</small>
              <strong>
                {chosen ? labels(chosen.name, chosen.nameEn || chosen.name) : labels('پیش‌فرض', 'Default')}
              </strong>
              {!!others.length && (
                <small>
                  {labels('اولویت پایین‌تر', 'Also matched')} · {others.map((item) => item.name).join('، ')}
                </small>
              )}
            </div>
          )
        })}
      </div>}
    </details>
  )
}
