import { useId, useState } from 'react'
import { validSpecKey } from '@/modules/site/domain/builder-surfaces'

type Props = {
  target: string
  value: string
  onChange: (value: string) => void
  L: (en: string, fa: string) => string
  condition?: boolean
}

export default function ProductSpecField({ target, value, onChange, L, condition }: Props) {
  const [invalid, setInvalid] = useState(false)
  const hint = useId()
  const error = useId()
  return <div className="bld-field">
    <label className="bld-field">
      <span>{L('Public attribute key', 'کلید ویژگی عمومی محصول')}</span>
      <input type="text" className="input mono" dir="ltr" autoCapitalize="none" autoComplete="off" spellCheck={false}
        data-product-spec-key={target} list="bld-product-specs" maxLength={40} value={value}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? hint + ' ' + error : hint}
        onChange={event => {
          const next = event.currentTarget.value.toLowerCase()
          const valid = !next || validSpecKey(next)
          setInvalid(!valid)
          if (valid) onChange(next)
        }} />
    </label>
    <small className="muted text-sm" id={hint}>{condition
      ? L('Choose a public product attribute. A blank key matches neither condition.', 'ویژگی عمومی محصول را انتخاب کنید. کلید خالی هیچ‌یک از دو شرط را برقرار نمی‌کند.')
      : L('Choose a public product attribute. If it is unavailable, the fallback value is used.', 'ویژگی عمومی محصول را انتخاب کنید. اگر در دسترس نباشد، مقدار جایگزین نمایش داده می‌شود.')}</small>
    {invalid && <small role="alert" id={error}>{L(
      'Start with a Latin letter. Use lowercase letters, digits and underscores only.',
      'با حرف انگلیسی شروع کنید. فقط حروف کوچک انگلیسی، عدد و زیرخط مجاز است.',
    )}</small>}
  </div>
}
