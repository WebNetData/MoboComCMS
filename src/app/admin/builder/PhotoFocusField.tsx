import { PHOTO_FOCUS } from '@/modules/site/domain/builder-artwork'

type L = (en: string, fa: string) => string
const focusLabels: Record<typeof PHOTO_FOCUS[number], [string, string]> = {
  'left top': ['Top left', 'بالا چپ'], top: ['Top', 'بالا'], 'right top': ['Top right', 'بالا راست'],
  left: ['Left', 'چپ'], right: ['Right', 'راست'],
  'left bottom': ['Bottom left', 'پایین چپ'], bottom: ['Bottom', 'پایین'], 'right bottom': ['Bottom right', 'پایین راست'],
}

export default function PhotoFocusField({ value, onChange, L, disabled, className }: {
  value: string; onChange: (value: string) => void; L: L; disabled?: boolean; className?: string
}) {
  return <label className={className}>
    <span>{L('Keep in frame', 'تمرکز کادر')}</span>
    <select className="select" data-photo-focus="" value={value} disabled={disabled}
      onChange={event => onChange(event.currentTarget.value)}>
      <option value="">{L('Centre', 'مرکز')}</option>
      {PHOTO_FOCUS.map(point => <option key={point} value={point}>{L(...focusLabels[point])}</option>)}
    </select>
  </label>
}
