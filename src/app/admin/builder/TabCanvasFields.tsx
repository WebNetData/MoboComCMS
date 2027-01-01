import { normalizeTabCanvas, panelColumn, tabCanvas } from '@/modules/site/domain/builder-tab-canvas'
import { resizeTabCanvas } from '@/modules/site/domain/builder-tab-blocks'
import { MIN_WIDTH, TOTAL_WIDTH, setTrackWidth } from '@/modules/site/domain/builder-tracks'
import type { TabFieldProps } from './TabCopyFields'

export function TabCanvasFields({ item, L, onChange }: TabFieldProps) {
  const canvas = tabCanvas(item)
  if (!canvas) return null
  const { columns, widths, gap, mobile } = canvas
  const change = (key: string, value: string) => onChange(normalizeTabCanvas({ ...item, [key]: value }), true)
  const title = L('Columns', 'تعداد ستون‌ها')
  return <div className="bld-tab-canvas">
    <span>{title}</span>
    <div className="bld-tab-count" role="group" aria-label={title}>
      {[1, 2, 3, 4].map(n => <button key={n} type="button" aria-pressed={columns === n}
        data-tab-columns={n} onClick={() => onChange(resizeTabCanvas(item, n), true)}>
        <span aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>
        {L(String(n), n.toLocaleString('fa-IR'))}
      </button>)}
    </div>
    {columns > 1 && <>
      {widths.map((width, index) => <label key={panelColumn(index + 1)}>
        {L(`Column ${index + 1} width`, `عرض ستون ${(index + 1).toLocaleString('fa-IR')}`)} <bdi dir="ltr">{width / 10}%</bdi>
        <input type="range" data-tab-width={index + 1} min={MIN_WIDTH} max={TOTAL_WIDTH - (columns - 1) * MIN_WIDTH}
          value={width} aria-valuetext={width / 10 + '%'} onChange={event =>
            change('tabWidths', setTrackWidth(widths, index, event.target.valueAsNumber).join())} />
      </label>)}
      <button type="button" className="btn btn-ghost btn-sm" disabled={!item.tabWidths}
        onClick={() => change('tabWidths', '')}>{L('Equal widths', 'عرض برابر')}</button>
      <label className="bld-field"><span>{L('Column gap', 'فاصلهٔ ستون‌ها')}</span>
        <select className="select" data-tab-gap value={gap} onChange={e => change('tabGap', e.target.value)}>
          <option value="none">{L('None', 'بدون فاصله')}</option>
          <option value="sm">{L('Small', 'کم')}</option>
          <option value="md">{L('Medium', 'متوسط')}</option>
          <option value="lg">{L('Large', 'زیاد')}</option>
          <option value="xl">{L('Extra large', 'خیلی زیاد')}</option>
        </select>
      </label>
      <label className="bld-field"><span>{L('On mobile', 'نمای موبایل')}</span>
        <select className="select" data-tab-mobile value={mobile} onChange={e => change('tabMobile', e.target.value)}>
          <option value="stack">{L('Stack', 'زیر هم')}</option>
          <option value="reverse">{L('Reverse stack', 'زیر هم با ترتیب معکوس')}</option>
          <option value="keep">{L('Side by side', 'کنار هم')}</option>
        </select>
      </label>
      <small>{L('Changing the count resets widths. Blocks in removed columns move to the last column.',
        'با تغییر تعداد، عرض‌ها برابر می‌شوند. بلوک‌های ستون‌های حذف‌شده به آخرین ستون منتقل می‌شوند.')}</small>
    </>}
  </div>
}
