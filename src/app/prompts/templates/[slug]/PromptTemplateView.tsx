import { notFound } from 'next/navigation'
import Link from '@/components/AppLink'
import ManageBar from '@/components/admin/ManageBar'
import DesignSurface from '@/components/content/builder/DesignSurface'
import PdfDownload from '@/components/content/PdfDownload'
import ItemActions from '@/components/engage/ItemActions'
import MemberLibrarySync from '@/components/engage/MemberLibrarySync'
import BuyContent from '@/components/paywall/BuyContent'
import PromptAuthor from '@/components/prompts/PromptAuthor'
import PromptCopy from '@/components/prompts/PromptCopy'
import RelatedPrompts from '@/components/prompts/RelatedPrompts'
import ShowcasePreview from '@/components/prompts/ShowcasePreview'
import Icon from '@/components/site/Icon'
import JsonLd from '@/components/site/JsonLd'
import SectionName from '@/components/site/SectionName'
import s from '@/components/prompts/PromptMaster.module.css'
import g from '@/components/prompts/PromptGallery.module.css'
import { getServerLocale } from '@/i18n/server'
import { itemPath } from '@/modules/content/domain/items'
import { authorPermissionOf } from '@/modules/identity/domain/sections'
import { getViewer } from '@/modules/membership/server/membership'
import { KIND_LABEL, KIND_ICON, isKind, DEFAULT_INPUT, normalizeInput, assemblePrompt, readShowcase, hasShowcase } from '@/modules/prompts/domain/prompts'
import { publicPromptPreview, templatePageBySlug, templateDirectory, type templateBySlug } from '@/modules/prompts/server/prompts'
import { favoriteOf } from '@/modules/reviews/server/reviews'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'

type Template = NonNullable<Awaited<ReturnType<typeof templateBySlug>>>
type LiveTemplate = {
  userId: number | null
  favorite: Awaited<ReturnType<typeof favoriteOf>>
  related: Awaited<ReturnType<typeof templateDirectory>>['templates']
}

export async function PromptTemplateView({ slug }: { slug: string }) {
  const [result, viewer] = await Promise.all([templatePageBySlug(slug), getViewer()])
  if (!result) notFound()
  const { publicAudience, ...template } = result
  const [favorite, relatedData] = await Promise.all([
    viewer.userId ? favoriteOf(viewer.userId, { type: 'prompt', id: template.id }) : null,
    templateDirectory({ kind: template.kind, samples: 'true' }),
  ])
  const related = relatedData.templates.filter(entry => entry.id !== template.id).slice(0, 4)
  const content = <TemplateDetail template={template} live={{ userId: viewer.userId, favorite, related }} />
  return publicAudience ? renderDesign(template, content) : content
}

export async function PromptTemplatePreview({ slug, templateId, preview }: {
  slug: string
  templateId: number
  preview: BuilderPreview
}) {
  const template = await publicPromptPreview(slug, templateId)
  if (!template) return null
  return renderDesign(template, <TemplateDetail template={template} live={null} />, preview)
}

async function renderDesign(template: Template, content: React.ReactNode, preview?: BuilderPreview) {
  const values = {
    title: template.title,
    url: itemPath('prompt', template),
    category: template.category,
    excerpt: template.summary,
  }
  return <DesignSurface locale={await getServerLocale()}
    design={{ surface: 'prompt-template', entryId: template.id, values, preview }}
  >{content}</DesignSurface>
}

function promptText(template: Template, kind: keyof typeof KIND_LABEL, ready: boolean) {
  if (ready && template.example) return template.example
  let defaults = {}
  try { defaults = JSON.parse(template.defaults) } catch { /* legacy empty defaults */ }
  return assemblePrompt(normalizeInput({
    ...DEFAULT_INPUT, ...defaults, kind, idea: template.example || 'ایدهٔ خودتان را با جزئیات توضیح دهید.',
  }), template)
}

function TemplateDetail({ template, live }: { template: Template; live: LiveTemplate | null }) {
  const sample = readShowcase(template.showcase)
  const ready = hasShowcase(sample)
  const kind = isKind(template.kind) ? template.kind : 'TEXT'
  const locked = !!template.paywall && !template.paywall.open
  const tags = template.tags.split(/[,،]/).map(tag => tag.trim()).filter(Boolean).slice(0, 12)
  const url = itemPath('prompt', template)
  const prefetch = live ? undefined : false

  return <main className={`${s.page} ${g.gallery}`} data-testid="prompt-detail" inert={live ? undefined : true}>
    {live && <>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'CreativeWork',
        name: template.title, description: template.summary,
        datePublished: template.publishedAt?.toISOString(), image: sample.cover || undefined,
      }} />
      {live.userId && <MemberLibrarySync />}
      <ManageBar title="مدیریت الگو"
        anyOf={['prompts.manage', ...(template.createdById === live.userId ? [authorPermissionOf('prompts.manage')!] : [])]}
        links={[{ href: `/admin/prompts?edit=${template.id}`, label: 'ویرایش الگو' }]} />
    </>}
    <nav className={g.breadcrumbs} aria-label="مسیر صفحه">
      <Link href="/prompts" prefetch={prefetch}><SectionName id="prompt-master">پرامپت مستر</SectionName></Link>
      <Icon name="chevron-left" size={13} />
      <Link href="/prompts/library" prefetch={prefetch}>کتابخانه</Link>
      <Icon name="chevron-left" size={13} />
      <span>{KIND_LABEL[kind]}</span>
    </nav>
    <div className={g.detailGrid}>
      <section className={g.samplePanel} aria-label="نمونهٔ خروجی">
        <header className={g.sampleHeader}>
          <span><Icon name={KIND_ICON[kind]} size={17} />{ready ? 'نمونهٔ خروجی' : 'الگوی شخصی‌سازی'}</span>
          <small>{sample.video ? (live ? 'برای پخش کلیک کنید' : 'ویدئوی نمونه') : sample.cover ? 'تصویر همراه با پرامپت دقیق' : 'ایده را به کار خودت نزدیک کن'}</small>
        </header>
        <div className={g.sampleStage}><ShowcasePreview sample={sample} kind={kind} title={template.title} compact={!live} /></div>
        <div className={g.sampleNotes}>
          {sample.caption && <p>{sample.caption}</p>}
          {sample.credit && <small>{sample.credit}</small>}
          {!ready && <p>این الگو نمونهٔ بصری ثبت‌شده ندارد؛ در استودیو جزئیات خودت را وارد کن.</p>}
          {sample.webLayout !== 'none' && sample.result && <details>
            <summary>ساختار نمونهٔ وب</summary>
            <pre id="prompt-source" className={g.exactPrompt} dir="ltr" tabIndex={0} aria-label="ساختار نمونهٔ وب">{sample.result}</pre>
          </details>}
        </div>
      </section>
      <section className={g.promptPanel} aria-labelledby="sample-prompt-title">
        <span className={g.detailType}><Icon name={KIND_ICON[kind]} size={15} />{KIND_LABEL[kind]}</span>
        <h1 id="sample-prompt-title">{template.title}</h1>
        <p className={g.promptSummary}>{template.summary}</p>
        {live && <PromptAuthor author={template.createdBy} />}
        {template.publishedAt && <time className={g.publishedAt} dateTime={template.publishedAt.toISOString()}>انتشار {template.publishedAt.toLocaleDateString('fa-IR')}</time>}
        {locked && template.paywall
          ? live
            ? <BuyContent view={template.paywall} loggedIn={!!live.userId} next={`${url}#buy`} noun="پرامپت" />
            : <p className={g.promptSummary}>متن این پرامپت دسترسی اختصاصی دارد.</p>
          : <PromptSource text={promptText(template, kind, ready)} template={template} ready={ready} live={!!live} />}
        {live && <ItemActions pdf={<PdfDownload item={`prompt:${template.id}`} />} item={`prompt:${template.id}`}
          title={template.title} image={sample.cover} loggedIn={!!live.userId} favorite={live.favorite}
          favoriteLabels={{ off: 'ذخیرهٔ الگو در علاقه‌مندی‌ها', on: 'الگوی ذخیره‌شده' }} />}
        {!!tags.length && <div className={g.detailTags}>{tags.map(tag =>
          <Link key={tag} href={'/prompts/library?' + new URLSearchParams({ q: tag, view: 'all' })} prefetch={prefetch}>#{tag}</Link>
        )}</div>}
      </section>
    </div>
    {live && <RelatedPrompts templates={live.related} kind={kind} />}
  </main>
}

function PromptSource({ text, template, ready, live }: { text: string; template: Template; ready: boolean; live: boolean }) {
  return <>
    {live && template.paywall?.open && <p className="pw-owned">
      {template.paywall.reason === 'purchased' ? 'این پرامپت را خریده‌اید' : 'دسترسی این پرامپت برای حساب شما فعال است'}
    </p>}
    <div className={g.promptLabel}><span>{ready ? 'پرامپت این نمونه' : 'پرامپت آمادهٔ استفاده'}</span><small>{Array.from(text).length.toLocaleString('fa-IR')} نویسه</small></div>
    <pre className={g.exactPrompt} dir="auto" tabIndex={0} aria-label="متن دقیق پرامپت نمونه">{text}</pre>
    {live && <>
      <PromptCopy text={text} title={template.title} />
      <Link className={g.useTemplate} href={`/prompts?template=${template.slug}`}><Icon name="sparkles" size={17} />شخصی‌سازی در استودیو<Icon name="arrow" size={16} /></Link>
    </>}
  </>
}
