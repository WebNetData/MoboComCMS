import { useState } from 'react'
import { duplicatePanelSection, type DuplicateFailure } from '@/modules/site/domain/builder-tab-duplicate'
import {
  addPanelSection, movePanelSection, panelColumn, TAB_SECTION_LIMIT, tabCanvas, withPanelSections,
  type PanelSection,
} from '@/modules/site/domain/builder-tab-canvas'
import { removePanelSection, resizeTabCanvas } from '@/modules/site/domain/builder-tab-blocks'
import { equalWidths, MIN_WIDTH, TOTAL_WIDTH, setTrackWidth } from '@/modules/site/domain/builder-tracks'
import type { TabFieldProps } from './TabCopyFields'

type CanvasProps = TabFieldProps & {
  selected: number; select: (id: number) => void; selectBlock: (id: string) => void; room: number
}

const copyMessages: Record<DuplicateFailure, [string, string]> = {
  rows: ['The entry already has eight rows.', 'این مورد به سقف هشت ردیف رسیده است.'],
  blocks: ['The copy would exceed eight local blocks.', 'با تکثیر، تعداد بلوک‌های اختصاصی از هشت بیشتر می‌شود.'],
  flows: ['The copy would exceed eight custom layouts.', 'با تکثیر، تعداد چیدمان‌های اختصاصی از هشت بیشتر می‌شود.'],
  size: ['Shorten the content before duplicating.', 'برای تکثیر، ابتدا حجم محتوا را کم کنید.'],
  invalid: ['Check the local blocks before duplicating.', 'پیش از تکثیر، بلوک‌های اختصاصی را بررسی کنید.'],
}

function DuplicateRow({ item, select, selectBlock, onChange, room, id, L }: CanvasProps & { id: number }) {
  const [failure, setFailure] = useState<{ item: typeof item; reason: DuplicateFailure }>()
  function duplicate() {
    const result = duplicatePanelSection(item, id, room)
    if (typeof result === 'string') {
      setFailure({ item, reason: result })
      return
    }
    select(result.row)
    if (result.firstBlock) selectBlock(result.firstBlock)
    onChange(result.next, true)
  }
  return <>
    <button type="button" className="btn btn-ghost btn-sm" data-tab-section-copy
      onClick={duplicate}>{L('Duplicate row and content', 'تکثیر ردیف با محتوا')}</button>
    {failure?.item === item && <small role="alert">{L(...copyMessages[failure.reason])}</small>}
  </>
}

function RowAppearance({ row, change, L }: {
  row: PanelSection; change: (value: Partial<PanelSection>) => void; L: TabFieldProps['L']
}) {
  return <details className="bld-tab-appearance">
    <summary>{L('Row background and alignment', 'پس‌زمینه و تراز ردیف')}</summary>
    <label className="bld-field"><span>{L('Surface', 'پس‌زمینه')}</span>
      <select className="select" data-tab-tone value={row.tone} onChange={e => change({ tone: e.target.value as PanelSection['tone'] })}>
        <option value="none">{L('Default', 'پیش‌فرض')}</option>
        <option value="light">{L('Light', 'روشن')}</option>
        <option value="dark">{L('Dark', 'تیره')}</option>
        <option value="accent">{L('Accent', 'رنگی')}</option>
      </select>
    </label>
    <div className="bld-color" dir="ltr">
      <input type="color" data-tab-bg aria-label={L('Row background color', 'رنگ پس‌زمینهٔ ردیف')}
        value={row.bg || '#ffffff'} onChange={event => change({ bg: event.target.value })} />
      <bdi>{row.bg || L('Auto', 'خودکار')}</bdi>
      <button type="button" className="btn btn-ghost btn-sm" disabled={!row.bg}
        onClick={() => change({ bg: '' })}>{L('Clear', 'حذف رنگ')}</button>
    </div>
    <label className="bld-field"><span>{L('Column alignment', 'تراز عمودی ستون‌ها')}</span>
      <select className="select" data-tab-valign value={row.valign} onChange={e => change({ valign: e.target.value as PanelSection['valign'] })}>
        <option value="start">{L('Top', 'بالا')}</option>
        <option value="center">{L('Middle', 'وسط')}</option>
        <option value="end">{L('Bottom', 'پایین')}</option>
        <option value="stretch">{L('Equal height', 'هم‌ارتفاع')}</option>
      </select>
    </label>
  </details>
}

export function TabCanvasFields(props: CanvasProps) {
  const { item, L, onChange, selected, select } = props
  const rows = tabCanvas(item)
  if (!rows) return null
  const active = rows.find(r => r.id === selected) ?? rows[0]
  const { id, columns, widths, gap, mobile, padding } = active
  const index = rows.indexOf(active)
  function add() {
    const next = addPanelSection(item)
    const last = tabCanvas(next)?.at(-1)
    if (last) select(last.id)
    onChange(next, true)
  }
  const change = (patch: Partial<PanelSection>) =>
    onChange(withPanelSections(item, rows.map(r => r.id === id ? { ...r, ...patch } : r)), true)
  const title = L('Columns', 'تعداد ستون‌ها')
  return <div className="bld-tab-canvas">
    <div className="bld-tab-rows">
      <label className="bld-field"><span>{L('Edit row', 'ویرایش ردیف')}</span>
        <select className="select" data-tab-section value={id} onChange={e => select(Number(e.target.value))}>
          {rows.map((row, i) => <option key={row.id} value={row.id}>
            {L(`Row ${i + 1} · ${row.columns} col.`, `ردیف ${(i + 1).toLocaleString('fa-IR')} · ${row.columns.toLocaleString('fa-IR')} ستون`)}
          </option>)}
        </select>
      </label>
      <button type="button" className="btn btn-ghost btn-sm" data-tab-section-add disabled={rows.length >= TAB_SECTION_LIMIT}
        onClick={add}>{L('Add row', 'افزودن ردیف')}</button>
    </div>
    <DuplicateRow key={id} {...props} id={id} />
    {rows.length > 1 && <>
      <div className="bld-tab-row-tools">
        <button type="button" data-tab-section-up className="btn btn-ghost btn-sm" disabled={!index}
          onClick={() => onChange(movePanelSection(item, id, -1), true)}>{L('↑ Up', '↑ بالا')}</button>
        <button type="button" data-tab-section-down className="btn btn-ghost btn-sm" disabled={index === rows.length - 1}
          onClick={() => onChange(movePanelSection(item, id, 1), true)}>{L('↓ Down', '↓ پایین')}</button>
        <button type="button" className="btn btn-ghost btn-sm" data-tab-section-remove
          onClick={() => {
            select((rows[index - 1] ?? rows[1]).id)
            onChange(removePanelSection(item, id), true)
          }}>{L('Remove row', 'حذف ردیف')}</button>
      </div>
      <small>{index ? L('Removing this row moves its blocks to the previous row.', 'با حذف این ردیف، بلوک‌هایش به ردیف قبلی می‌روند.')
        : L('Removing the first row moves its blocks to the next row.', 'با حذف ردیف اول، بلوک‌هایش به ردیف بعد می‌روند.')}</small>
    </>}
    <RowAppearance row={active} change={change} L={L} />
    <label>{L('Vertical padding', 'فاصلهٔ عمودی داخل ردیف')} <bdi dir="ltr">{padding}px</bdi>
      <input type="range" data-tab-padding min={0} max={96} value={padding}
        aria-valuetext={padding + 'px'} onChange={e => change({ padding: e.target.valueAsNumber })} />
    </label>
    <span>{title}</span>
    <div className="bld-tab-count" role="group" aria-label={title}>
      {[1, 2, 3, 4].map(n => <button key={n} type="button" aria-pressed={columns === n}
        data-tab-columns={n} onClick={() => onChange(resizeTabCanvas(item, n, id), true)}>
        <span aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>
        {L(String(n), n.toLocaleString('fa-IR'))}
      </button>)}
    </div>
    {columns > 1 && <>
      {widths.map((width, index) => <label key={panelColumn(index + 1, id)}>
        {L(`Column ${index + 1} width`, `عرض ستون ${(index + 1).toLocaleString('fa-IR')}`)} <bdi dir="ltr">{width / 10}%</bdi>
        <input type="range" data-tab-width={index + 1} min={MIN_WIDTH} max={TOTAL_WIDTH - (columns - 1) * MIN_WIDTH}
          value={width} aria-valuetext={width / 10 + '%'} onChange={event =>
            change({ widths: setTrackWidth(widths, index, event.target.valueAsNumber) })} />
      </label>)}
      <button type="button" className="btn btn-ghost btn-sm" disabled={widths.join() === equalWidths(columns).join()}
        onClick={() => change({ widths: equalWidths(columns) })}>{L('Equal widths', 'عرض برابر')}</button>
      <label className="bld-field"><span>{L('Column gap', 'فاصلهٔ ستون‌ها')}</span>
        <select className="select" data-tab-gap value={gap} onChange={e => change({ gap: e.target.value as PanelSection['gap'] })}>
          <option value="none">{L('None', 'بدون فاصله')}</option>
          <option value="sm">{L('Small', 'کم')}</option>
          <option value="md">{L('Medium', 'متوسط')}</option>
          <option value="lg">{L('Large', 'زیاد')}</option>
          <option value="xl">{L('Extra large', 'خیلی زیاد')}</option>
        </select>
      </label>
      <label className="bld-field"><span>{L('On mobile', 'نمای موبایل')}</span>
        <select className="select" data-tab-mobile value={mobile} onChange={e => change({ mobile: e.target.value as PanelSection['mobile'] })}>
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
