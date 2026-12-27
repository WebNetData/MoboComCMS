import type { AdvancedStyle } from '@/modules/site/domain/builder-style'

type Props = {
  adv: AdvancedStyle
  tablet: boolean
  container: boolean
  patch: (change: Partial<AdvancedStyle>, history?: boolean) => void
  L: (en: string, fa: string) => string
}

export default function ResponsiveLayout({ adv, tablet, container, patch, L }: Props) {
  function range(key: keyof AdvancedStyle, title: string, min: number, max: number, unit: string) {
    const value = adv[key] as number | undefined
    return <label className="bld-field">
      <span>{title} · {value === undefined ? L('Inherit','ارث‌بری') : <bdi>{value}{unit}</bdi>}</span>
      <input type="range" min={min} max={max} value={value ?? (key.startsWith('order') ? 0 : min)}
        onChange={event => patch({ [key]: Number(event.target.value) })} />
      {value !== undefined && <button className="btn btn-ghost btn-sm" type="button" onClick={() => patch({ [key]: undefined }, true)}>{L('Reset','بازنشانی')} {title}</button>}
    </label>
  }
  return <>
    {tablet && <label className="bld-switch"><input type="checkbox" checked={!!adv.hiddenT} onChange={event => patch({ hiddenT: event.target.checked }, true)} />{L('Hide on tablets','پنهان در تبلت')}</label>}
    {range(tablet ? 'widthT' : 'widthM', L('Maximum width','حداکثر عرض'), 10, 100, '%')}
    {range(tablet ? 'minHeightT' : 'minHeightM', L('Minimum height','حداقل ارتفاع'), 1, 1600, 'px')}
    {range(tablet ? 'orderT' : 'orderM', L('Order in flex layouts','ترتیب در چیدمان منعطف'), -12, 12, '')}
    {container && range(tablet ? 'gapT' : 'gapM', L('Gap','فاصلهٔ عناصر'), 0, 160, 'px')}
  </>
}
