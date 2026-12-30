'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { KIT_COLOR_IDS, type BuilderKit, type KitColorId } from '@/modules/site/domain/builder-kit'
import {
  appearanceChanges, applyAppearance, exportAppearance, MAX_APPEARANCE_BYTES, parseAppearance, type AppearanceKey,
} from '@/modules/site/domain/builder-kit-transfer'
import { BUTTON_NAMES, FONT_NAMES, RADIUS_NAMES, SCALE_NAMES } from './kit-appearance-labels'
import './kit-transfer.css'

type L = (en: string, fa: string) => string
type SettingKey = Exclude<AppearanceKey, KitColorId>
type Props = { kit: BuilderKit; busy: boolean; onApply: (kit: BuilderKit) => void; L: L }
type ImportState =
  | { kind: 'idle' }
  | { kind: 'reading'; name: string }
  | { kind: 'ready'; name: string; kit: BuilderKit }
  | { kind: 'error'; message: string }

const settingLabels: Record<SettingKey, [string, string]> = {
  intervals: ['Saved viewport intervals', 'بازه‌های عرض ذخیره‌شده'],
  styleBreakpoints: ['Phone / tablet limits', 'حد عرض موبایل و تبلت'],
  headingFont: ['Heading font', 'فونت تیترها'],
  bodyFont: ['Text font', 'فونت متن'],
  headingWeight: ['Heading weight', 'ضخامت تیترها'],
  scale: ['Heading sizes', 'اندازهٔ تیترها'],
  radius: ['Corners', 'گردی گوشه‌ها'],
  buttons: ['Main buttons', 'دکمه‌های اصلی'],
}
const valueLabels: Record<Exclude<SettingKey, 'headingWeight' | 'styleBreakpoints' | 'intervals'>, Record<string, [string, string]>> = {
  headingFont: FONT_NAMES,
  bodyFont: FONT_NAMES,
  scale: SCALE_NAMES,
  radius: RADIUS_NAMES,
  buttons: BUTTON_NAMES,
}

const none: ReadonlySet<AppearanceKey> = new Set()
const formatNumber = (value: number, L: L) => value.toLocaleString(L('en-US', 'fa-IR'))
const isColor = (key: AppearanceKey): key is KitColorId => KIT_COLOR_IDS.includes(key as KitColorId)

function keyLabel(key: AppearanceKey, L: L) {
  if (!isColor(key)) return L(...settingLabels[key])
  if (key === 'c1') return L('Primary colour', 'رنگ اصلی')
  const position = formatNumber(KIT_COLOR_IDS.indexOf(key) + 1, L)
  return L('Colour ' + position, 'رنگ ' + position)
}

function KitValue({ kit, field, incoming, L }: { kit: BuilderKit; field: AppearanceKey; incoming?: boolean; L: L }) {
  if (field === 'intervals') {
    if (!kit.intervals?.length) return L('None', 'خالی')
    return <span>{kit.intervals.map(item => item.name + ' ' + formatNumber(item.min, L) + '–' + formatNumber(item.max, L)).join(L(', ', '، '))}</span>
  }
  if (field === 'styleBreakpoints') {
    const limits = kit.styleBreakpoints
    return limits ? <bdi dir="ltr">{formatNumber(limits.mobile, L)} / {formatNumber(limits.tablet, L)} px</bdi> : L('Default', 'پیش‌فرض')
  }
  if (field === 'headingWeight') {
    return kit.headingWeight ? formatNumber(kit.headingWeight, L) : L(...FONT_NAMES.theme)
  }
  if (!isColor(field)) return L(...valueLabels[field][kit[field]])
  const color = kit.colors.find(item => item.id === field)
  if (!color) return incoming ? L('Remove this slot', 'حذف این جایگاه رنگ') : L('Empty slot', 'جایگاه خالی')
  return <>
    {color.hex && <span aria-hidden="true" className="bld-kit-transfer-swatch" style={{ backgroundColor: color.hex }} />}
    {color.name && <bdi>{color.name}</bdi>}
    {color.hex ? <bdi dir="ltr">{color.hex}</bdi> : <span className="muted">{L('No colour set', 'رنگ تنظیم نشده')}</span>}
  </>
}

function AppearanceRow({ field, kit, incoming, checked, disabled, choose, L }: {
  field: AppearanceKey
  kit: BuilderKit
  incoming: BuilderKit
  checked: boolean
  disabled: boolean
  choose: (checked: boolean) => void
  L: L
}) {
  const description = useId()
  return <li className="bld-kit-transfer-row" data-kit-transfer-row={field}>
    <label className="bld-kit-transfer-choice">
      <input type="checkbox" data-kit-transfer-choice={field} aria-describedby={description} checked={checked}
        disabled={disabled} onChange={event => choose(event.currentTarget.checked)} />
      <span>{keyLabel(field, L)}</span>
    </label>
    <dl className="bld-kit-transfer-values" id={description}>
      <div>
        <dt>{L('Current', 'فعلی')}</dt>
        <dd data-kit-transfer-before=""><KitValue kit={kit} field={field} L={L} /></dd>
      </div>
      <div>
        <dt>{L('From file', 'از فایل')}</dt>
        <dd data-kit-transfer-after=""><KitValue kit={incoming} field={field} incoming L={L} /></dd>
      </div>
    </dl>
  </li>
}

function downloadAppearance(kit: BuilderKit) {
  const file = new Blob([exportAppearance(kit)], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = 'mobocom-appearance.json'
  document.body.append(link)
  try { link.click() } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

function reviewStatus(file: ImportState, count: number, L: L) {
  if (file.kind === 'reading') return L('Reading file…', 'در حال خواندن فایل…')
  if (file.kind !== 'ready') return ''
  return count ? L('Choose the settings to apply to this preview.', 'تنظیماتی را که می‌خواهید در پیش‌نمایش اعمال شود انتخاب کنید.')
    : L('The file matches the current appearance.', 'ظاهر داخل فایل با تنظیمات فعلی یکسان است.')
}

export default function KitTransfer({ kit, busy, onApply, L }: Props) {
  const help = useId()
  const chooseFile = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const [file, setFile] = useState<ImportState>({ kind: 'idle' })
  const [selection, setSelection] = useState<{ base: BuilderKit; keys: ReadonlySet<AppearanceKey> }>({ base: kit, keys: none })
  const [notice, setNotice] = useState('')
  const [downloadError, setDownloadError] = useState('')
  const changes = file.kind === 'ready' ? appearanceChanges(kit, file.kit) : []
  const selected = selection.base === kit ? selection.keys : none
  const toApply = changes.filter(key => selected.has(key))

  useEffect(() => () => { generation.current++ }, [])

  async function read(chosen: File) {
    const id = ++generation.current
    resetChoices()
    setNotice('')
    setDownloadError('')
    if (chosen.size > MAX_APPEARANCE_BYTES) {
      setFile({ kind: 'error', message: L('The file exceeds the size limit.', 'حجم فایل بیشتر از حد مجاز است.') })
      return
    }
    setFile({ kind: 'reading', name: chosen.name })
    try {
      const data = parseAppearance(await chosen.text())
      if (id !== generation.current) return
      setFile(data ? { kind: 'ready', name: chosen.name, kit: data } : {
        kind: 'error',
        message: L('This file is not a supported MoboCom appearance kit.', 'این فایل از قالب پشتیبانی‌شدهٔ کیت ظاهر موبوکام استفاده نمی‌کند.'),
      })
    } catch {
      if (id === generation.current) setFile({
        kind: 'error', message: L('Could not read the file. Try choosing it again.', 'فایل خوانده نشد. دوباره آن را انتخاب کنید.'),
      })
    }
  }

  function choose(key: AppearanceKey, checked: boolean) {
    setSelection(previous => {
      const keys = new Set(previous.base === kit ? previous.keys : none)
      if (checked) keys.add(key)
      else keys.delete(key)
      return { base: kit, keys }
    })
  }

  function resetChoices() {
    setSelection({ base: kit, keys: none })
  }

  function clear(message: string) {
    generation.current++
    setFile({ kind: 'idle' })
    resetChoices()
    setDownloadError('')
    setNotice(message)
    chooseFile.current?.focus()
  }

  function apply() {
    if (busy || file.kind !== 'ready' || !toApply.length) return
    onApply(applyAppearance(kit, file.kit, toApply))
    clear(L('Choices added to the preview. Save the kit to use them across the site.',
      'انتخاب‌ها به پیش‌نمایش اضافه شدند. برای اعمال در سایت، کیت را ذخیره کنید.'))
  }

  function download() {
    setNotice('')
    setDownloadError('')
    try {
      downloadAppearance(kit)
      setNotice(L('Appearance download started.', 'دریافت فایل ظاهر آغاز شد.'))
    } catch {
      setDownloadError(L('Could not download the appearance file.', 'دریافت فایل ظاهر انجام نشد.'))
    }
  }

  const limit = formatNumber(MAX_APPEARANCE_BYTES / 1024, L)
  return <details className="bld-kit-transfer" data-kit-transfer="">
    <summary>{L('Import or export appearance', 'درون‌ریزی و برون‌بری ظاهر کیت')}</summary>
    <div className="bld-kit-transfer-body">
      <p className="muted" id={help}>{L(
        'Transfer colours, fonts and shapes with a JSON file up to ' + limit + ' KB.',
        'رنگ‌ها، قلم‌ها و شکل دکمه‌ها و گوشه‌ها را با فایل JSON تا ' + limit + ' کیلوبایت منتقل کنید.',
      )}</p>
      <div className="bld-kit-transfer-actions">
        <button type="button" className="btn btn-ghost" disabled={busy} data-kit-transfer-export=""
          onClick={download}>{L('Download current appearance', 'دانلود ظاهر فعلی')}</button>
        <button type="button" ref={chooseFile} className="btn btn-ghost" data-kit-transfer-browse=""
          disabled={busy} aria-describedby={help} onClick={() => input.current?.click()}>
          {L('Choose appearance file', 'انتخاب فایل ظاهر')}
        </button>
        <input type="file" hidden ref={input} disabled={busy} data-kit-transfer-file=""
          accept=".json,application/json" onChange={event => {
            const chosen = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (chosen) void read(chosen)
          }} />
      </div>
      {(file.kind === 'reading' || file.kind === 'ready') && <bdi className="bld-kit-transfer-filename">{file.name}</bdi>}
      <p role="status" data-kit-transfer-status="">{notice || reviewStatus(file, changes.length, L)}</p>
      {file.kind === 'error' && <p role="alert" data-kit-transfer-error="">{file.message}</p>}
      {downloadError && <p role="alert" data-kit-transfer-error="">{downloadError}</p>}
      {file.kind === 'ready' && changes.length > 0 && <fieldset className="bld-kit-transfer-review" data-kit-transfer-review="">
        <legend>{L('Review changes', 'بازبینی تغییرات')}</legend>
        <ul className="bld-kit-transfer-rows" role="list">
          {changes.map(field => <AppearanceRow key={field} field={field} kit={kit} incoming={file.kit} checked={selected.has(field)}
            disabled={busy} choose={checked => choose(field, checked)} L={L} />)}
        </ul>
        <div className="bld-kit-transfer-actions">
          <button type="button" className="btn btn-primary" data-kit-transfer-apply="" disabled={busy || !toApply.length}
            onClick={apply}>{L('Apply selected to preview', 'اعمال انتخاب‌ها در پیش‌نمایش')}</button>
          <button type="button" className="btn btn-ghost" data-kit-transfer-reset="" disabled={busy || !toApply.length}
            onClick={resetChoices}>{L('Reset choices', 'پاک کردن انتخاب‌ها')}</button>
        </div>
      </fieldset>}
      {file.kind !== 'idle' && <div className="bld-kit-transfer-actions">
        <button type="button" className="btn btn-ghost" data-kit-transfer-clear="" disabled={busy}
          onClick={() => clear(L('File cleared.', 'فایل پاک شد.'))}>{L('Clear file', 'پاک کردن فایل')}</button>
      </div>}
    </div>
  </details>
}
