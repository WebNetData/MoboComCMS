'use client'

import { useState } from 'react'
import {
  conditionsScore,
  pickTemplate,
  THEME_TYPE_LABELS,
  type RenderContext,
  type ThemeTemplateMeta,
  type ThemeTemplateType,
} from '@/modules/site/domain/theme-templates'
import s from '@/components/Growth.module.css'

type Category = { id: number; name: string; parentId: number | null }
type Props = {
  templates: ThemeTemplateMeta[]
  postCategories: Category[]
  productCategories: Category[]
  fa: boolean
}
const routes = {
  home: ['خانه', 'Home'],
  blog: ['مجله', 'Journal'],
  shop: ['فروشگاه', 'Store'],
  post: ['مقاله', 'Article'],
  product: ['کالا', 'Product'],
  search: ['جست‌وجو', 'Search'],
  'not-found': ['یافت نشد', 'Not found'],
}
const bodies: Partial<Record<RenderContext['route'], ThemeTemplateType>> = {
  post: 'single-post',
  product: 'single-product',
  search: 'search',
  'not-found': 'not-found',
}

export default function TemplateProbe({ templates, postCategories, productCategories, fa }: Props) {
  const [route, setRoute] = useState<keyof typeof routes>('home')
  const [category, setCategory] = useState('')
  const [entry, setEntry] = useState('')
  const [productKind, setProductKind] = useState('')
  const labels = (persian: string, english: string) => (fa ? persian : english)
  const cats = route === 'post' ? postCategories : route === 'product' ? productCategories : []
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
    ...(route === 'post'
      ? { postId: Number(entry) || undefined, postCategoryIds: [...ancestors] }
      : route === 'product'
        ? { productId: Number(entry) || undefined, productKind, productCategoryIds: [...ancestors] }
        : {}),
  }
  const types: ThemeTemplateType[] = ['header', 'footer']
  const body = bodies[route]
  if (body) types.splice(1, 0, body)
  return (
    <details className={s.desk} data-hue="iris">
      <summary>{labels('استودیوی قالب · آزمون قواعد نمایش', 'Studio · test display rules')}</summary>
      <p>
        {labels(
          'بر اساس نمونهٔ انتخابی و قواعد منتشرشده. فقط ویژگی‌های واردشده بررسی می‌شوند.',
          'Uses published rules and only the supplied context.',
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
            }}
          >
            {Object.entries(routes).map(([id, names]) => (
              <option key={id} value={id}>
                {names[fa ? 0 : 1]}
              </option>
            ))}
          </select>
        </label>
        {(route === 'product' || route === 'post') && (
          <>
            <label>
              {labels('شناسه', 'ID')}
              <input type="number" min={1} value={entry} onChange={(e) => setEntry(e.target.value)} />
            </label>
            {route === 'product' && (
              <label>
                {labels('نوع کالا', 'Product kind')}
                <select value={productKind} onChange={(e) => setProductKind(e.target.value)}>
                  <option value="">{labels('نامشخص', 'Unspecified')}</option>
                  {[
                    ...new Set(
                      templates.flatMap((meta) =>
                        meta.conditions
                          .filter((condition) => condition.target.startsWith('product-kind:'))
                          .map((condition) => condition.target.slice(13)),
                      ),
                    ),
                  ].map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {labels('دسته', 'Category')}
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{labels('بدون دسته', 'No category')}</option>
                {cats.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      <div className={s.grid} aria-live="polite">
        {types.map((type) => {
          const chosen = pickTemplate(templates, type, ctx)
          const others = templates.filter(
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
      </div>
    </details>
  )
}
