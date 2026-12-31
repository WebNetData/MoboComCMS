'use client'

import type { EntryDesignChoice, EntryProbe } from '@/modules/site/domain/entry-probe'
import { conditionsScore, describeTarget, targetScore, THEME_TYPE_LABELS, type ThemeTemplateMeta } from '@/modules/site/domain/theme-templates'
import { useBuilderOptions } from '../builder/useBuilderOptions'
import s from '@/components/Growth.module.css'

type Props = {
  type: 'single-post' | 'single-product'
  id: number
  templates: ThemeTemplateMeta[]
  categories: { id: number; name: string }[]
  productPresets: { id: string; fa: string; en: string }[]
  fa: boolean
}

const sources = {
  default: ['طرح پیش‌فرض سایت', 'Site default'],
  direct: ['طراحی اختصاصی این صفحه', 'Designed on this page'],
  manual: ['انتخاب مستقیم', 'Assigned directly'],
  hidden: ['نمایش داده نمی‌شود', 'Hidden'],
  rule: ['شرط نمایش', 'Display rule'],
} as const

function itemSummary(ctx: EntryProbe['ctx'], categories: Props['categories'], fa: boolean) {
  const names = new Map(categories.map(category => [category.id, category.name]))
  const ids = ctx.postCategoryIds ?? ctx.productCategoryIds ?? []
  const labels = ids.map(id => names.get(id) ?? String(id))
  if (!labels.length) labels.push(fa ? 'بدون دسته' : 'Uncategorized')
  if (ctx.productKind === 'VIRTUAL') labels.unshift(fa ? 'مجازی' : 'Virtual')
  if (ctx.productKind === 'PHYSICAL') labels.unshift(fa ? 'فیزیکی' : 'Physical')
  return labels.join(' · ')
}

function matchedRule(meta: ThemeTemplateMeta | undefined, ctx: EntryProbe['ctx'], categories: Props['categories'], fa: boolean) {
  if (!meta) return
  const score = conditionsScore(meta.conditions, ctx)
  if (!score) return
  const names = new Map(categories.map(item => [item.id, item.name]))
  const matched = meta.conditions.filter(rule => rule.mode === 'include' && targetScore(rule.target, ctx) === score)
  return matched.map(rule => describeTarget(rule.target, fa, { post: names, product: names })).join(fa ? '، ' : ', ')
}

export default function EntryProbeResult({ type, id, templates, categories, productPresets, fa }: Props) {
  const params = new URLSearchParams({ entryProbe: type, selected: String(id) })
  const { rows, retry } = useBuilderOptions<EntryProbe>('/api/admin/theme-templates?' + params)
  const result = rows?.[0]
  const L = (persian: string, english: string) => fa ? persian : english
  const name = (meta: ThemeTemplateMeta) => L(meta.name, meta.nameEn || meta.name)

  function title(choice: EntryDesignChoice) {
    if (!choice.id) return sources[choice.source][fa ? 0 : 1]
    const meta = templates.find(item => item.id === choice.id)
    if (meta) return name(meta)
    const preset = productPresets.find(item => item.id === choice.id)
    return preset ? L(preset.fa, preset.en) : choice.id
  }

  return <div data-entry-probe={type} aria-live="polite" aria-busy={rows === undefined}>
    <div className={s.row}>
      <div>
        {result ? <>
          <strong>{L('طرح فعلی', 'Current design')}</strong>
          <small data-probe-context="">{itemSummary(result.ctx, categories, fa)}</small>
        </> : <p>{rows === undefined ? L('در حال بررسی طرح…', 'Checking design…')
          : rows === null ? L('بررسی طرح ممکن نشد.', 'Design check failed.')
          : L('این مورد عمومی یا در دسترس نیست. نمونهٔ دیگری انتخاب کنید یا از شبیه‌سازی دستی استفاده کنید.',
            'This item is unavailable. Choose another public item or simulate manually.')}</p>}
      </div>
      <button type="button" onClick={retry} disabled={rows === undefined}>{L('بررسی دوباره', 'Check again')}</button>
    </div>
    {result && <div className={s.grid} data-probe-slots="">
      {(['layout', 'header', 'footer'] as const).map(slot => {
        const kind = slot === 'layout' ? type : slot
        const choice = result[slot]
        const rule = choice.source === 'rule'
          ? matchedRule(templates.find(item => item.id === choice.id), result.ctx, categories, fa) : undefined
        const others = templates.filter(item => item.type === kind && item.status === 'published'
          && item.id !== choice.id && conditionsScore(item.conditions, result.ctx) > 0)
        return <div className={s.metric} key={slot} data-probe-slot={slot} data-source={choice.source}>
          <small>{THEME_TYPE_LABELS[kind][fa ? 'fa' : 'en']}</small>
          <strong dir="auto">{title(choice)}</strong>
          {choice.id && <small>{sources[choice.source][fa ? 0 : 1]}{rule && ' · ' + rule}</small>}
          {others.length > 0 && <small>{L('سایر تطبیق‌ها', 'Other matches')} · {others.map(name).join(fa ? '، ' : ', ')}</small>}
        </div>
      })}
    </div>}
  </div>
}
