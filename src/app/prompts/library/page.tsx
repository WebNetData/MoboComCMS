import type { Metadata } from 'next'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import { pageMeta } from '@/modules/site/server/seo'
import ManageBar from '@/components/admin/ManageBar'
import { authorPermissionOf } from '@/modules/identity/domain/sections'
import TemplateCard from '@/components/prompts/TemplateCard'
import s from '@/components/prompts/PromptMaster.module.css'
import g from '@/components/prompts/PromptGallery.module.css'
import { studioState, templateDirectory, templateFacets } from '@/modules/prompts/server/prompts'
import { PROMPT_KINDS, KIND_LABEL, KIND_ICON } from '@/modules/prompts/domain/prompts'
export const dynamic = 'force-dynamic'
const title = 'کتابخانهٔ پرامپت با نمونهٔ تصویر، ویدئو، متن و وب'
const description = 'نمونهٔ خروجی را ببینید، پرامپتش را بردارید و برای ایدهٔ خودتان شخصی‌سازی کنید؛ گالری پرامپت تصویر، ویدئو، متن، وب و کد.'

export async function generateMetadata(): Promise<Metadata> {
  return pageMeta({ title, description, path: '/prompts/library', locale: 'fa' })
}
export default async function PromptLibraryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams, view = query.view === 'all' ? 'all' : 'samples'
  const [data, policy, facets] = await Promise.all([templateDirectory({...query,samples:view==='samples'?'true':''}), studioState(), templateFacets(view==='samples')])
  const href = (changes: Record<string,string>) => '/prompts/library?' + new URLSearchParams({ q:data.q,kind:data.kind,category:data.category,sort:data.sort,author:data.author,view,...changes })
  const counts = new Map(facets.map(entry=>[entry.kind,entry._count._all])),totalKinds=facets.reduce((sum,entry)=>sum+entry._count._all,0)
  const [titleLead,...titleRest]=policy.libraryTitle.split('؛')
  const shortKind = { TEXT:'متن', IMAGE:'تصویر', VIDEO:'ویدئو', CODE:'کد', WEB:'وب' }
  return <main className={`${s.page} ${g.gallery}`} data-testid="prompt-gallery">
    <CollectionPageMarkup path="/prompts/library" name={title} description={description} />
    <ManageBar title="تحریریهٔ پرامپت مستر" anyOf={['prompts.manage',authorPermissionOf('prompts.manage')!]} links={[{href:'/admin/prompts',label:'رفتن به کارگاه نویسندگی'}]}/><header className={g.galleryHeader}><div><span className={g.eyebrow}><Icon name="sparkles" size={17}/>کتابخانهٔ پرامپت مستر <span aria-hidden="true">/</span> الهام، در جزئیات</span><h1>{titleLead}{!!titleRest.length&&<>؛ <em>{titleRest.join('؛')}</em></>}</h1><p>{policy.libraryDescription}</p></div><div className={g.headerSide}><div className={g.miniCovers} aria-hidden="true"><img src="/images/prompts/perfume.webp" alt="" width={48} height={58}/><img src="/images/prompts/character.webp" alt="" width={48} height={58}/><img src="/images/prompts/blueprint.webp" alt="" width={48} height={58}/></div><Link href="/prompts"><Icon name="sparkles" size={17}/>ساخت پرامپت خودم<Icon name="arrow" size={16}/></Link></div></header>
    <section className={g.filterPanel} aria-label="جست‌وجو و فیلتر کتابخانه"><nav className={g.kindTabs} aria-label="نوع پرامپت"><Link href={href({kind:'',page:'1'})} aria-current={!data.kind?'page':undefined}><Icon name="grid" size={16}/>همه<b>{totalKinds.toLocaleString('fa-IR')}</b></Link>{PROMPT_KINDS.map(kind=><Link key={kind} href={href({kind,page:'1'})} aria-current={data.kind===kind?'page':undefined} aria-label={KIND_LABEL[kind]+'، '+(counts.get(kind)||0).toLocaleString('fa-IR')+' نمونه'}><Icon name={KIND_ICON[kind]} size={16}/><span className={g.fullKind}>{KIND_LABEL[kind]}</span><span className={g.shortKind} aria-hidden="true">{shortKind[kind]}</span><b>{(counts.get(kind)||0).toLocaleString('fa-IR')}</b></Link>)}</nav>
      <form className={g.searchForm} action="/prompts/library" method="get"><input type="hidden" name="view" value={view}/><input type="hidden" name="author" value={data.author}/><input type="hidden" name="kind" value={data.kind}/><label>جست‌وجوی پرامپت<input name="q" type="search" defaultValue={data.q} placeholder="مثلاً عکاسی محصول، شخصیت، داشبورد…" maxLength={100}/></label><label>دسته<select name="category" defaultValue={data.category}><option value="">همهٔ دسته‌ها</option>{policy.categories.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></label><label>مرتب‌سازی<select name="sort" defaultValue={data.sort}><option value="curated">انتخاب سردبیر</option><option value="newest">جدیدترین</option></select></label><button className={s.primary} type="submit"><Icon name="search" size={17}/>جست‌وجو</button></form></section>
    {data.author&&<div className={g.authorFilter}><Icon name="user" size={17}/><span>آثار این نویسنده</span><Link href={href({author:'',page:'1'})}>نمایش همهٔ نویسندگان</Link></div>}<div className={g.catalogBar}><p>{data.total.toLocaleString('fa-IR')} {view==='samples'?'پرامپت همراه نمونه':'الگوی قابل شخصی‌سازی'}{data.q||data.kind||data.category||data.author?' با فیلتر فعلی':''}</p><nav className={g.viewTabs} aria-label="نمای کتابخانه"><Link href={href({view:'samples',page:'1'})} aria-current={view==='samples'?'page':undefined}><Icon name="image" size={14}/>نمونه‌ها و پرامپت‌ها</Link><Link href={href({view:'all',page:'1'})} aria-current={view==='all'?'page':undefined}><Icon name="layers" size={14}/>همهٔ الگوها</Link></nav></div>
    <div className={g.masonry}>{data.templates.map(entry=><TemplateCard key={entry.id} template={entry} category={policy.categories.find(c=>c.code===entry.category)?.name}/>)}</div>
    {!data.templates.length&&<div className={s.empty}><Icon name="search" size={32}/><h2>پرامپتی با این فیلترها پیدا نشد</h2><p>عبارت کوتاه‌تری بنویس، نوع را تغییر بده یا همهٔ الگوها را ببین.</p><Link href="/prompts/library" className={s.secondary}>پاک‌کردن فیلترها</Link><Link href="/prompts/library?view=all" className={s.secondary}>همهٔ الگوها</Link></div>}
    {data.pages>1&&<nav className={s.pagination} aria-label="صفحه‌بندی الگوها">{data.page>1&&<Link className={s.secondary} href={href({page:String(data.page-1)})}>صفحهٔ قبل</Link>}<span>صفحهٔ {data.page.toLocaleString('fa-IR')} از {data.pages.toLocaleString('fa-IR')}</span>{data.page<data.pages&&<Link className={s.secondary} href={href({page:String(data.page+1)})}>صفحهٔ بعد</Link>}</nav>}
  </main>
}
