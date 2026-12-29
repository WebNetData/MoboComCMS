import type { BuilderWidget } from '@/modules/site/domain/builder'
import { resetQueryOverrides, type NamedQuery } from '@/modules/site/domain/builder-queries'

const labels: Record<string, [string, string]> = {
  sort: ['Order', 'ترتیب'], featured: ['Featured items', 'موارد ویژه'],
  skip: ['Skip first', 'رد کردن از ابتدا'], category: ['Category', 'دسته‌بندی'],
  limit: ['Item count', 'تعداد موارد'], kind: ['Product type', 'نوع محصول'],
  filter: ['List filters', 'فیلترهای فهرست'], paging: ['Pagination', 'روش صفحه‌بندی'],
  pageSize: ['Cards per page', 'تعداد کارت در هر صفحه'],
  facetMode: ['Category matching', 'روش تطبیق دسته‌ها'],
  entries: ['Selected items and order', 'انتخاب موارد و ترتیب'],
  relationship: ['Content relationship', 'ارتباط محتوا'],
  tags: ['Tags and matching', 'برچسب‌ها و روش تطبیق'],
  authors: ['Authors and matching', 'نویسندگان و روش تطبیق'],
}

export default function QueryOverrideFields({ widget, query, onApply, L }: {
  widget: BuilderWidget
  query: NamedQuery
  onApply: (props: BuilderWidget['props']) => void
  L: (en: string, fa: string) => string
}) {
  const local = new Set(widget.props.queryOverrides?.split(','))
  const fields = Object.keys(labels).filter(key => local.has(key) && Object.hasOwn(query.values, key))
  if (fields.length < 2) return null
  return <div className="bld-query-actions" role="group" aria-label={L('Reset individual fields', 'بازنشانی جداگانهٔ تنظیمات')}>
    {fields.map(key => <button key={key} type="button" className="btn btn-ghost btn-sm" data-query-reset={key}
      onClick={() => onApply(resetQueryOverrides(widget, query, key))}>
      {L('Reset ', 'بازنشانی ')}{L(...labels[key])}
    </button>)}
  </div>
}
