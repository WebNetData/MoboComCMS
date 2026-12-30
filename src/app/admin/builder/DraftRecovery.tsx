'use client'

import { useId, useMemo, useState } from 'react'
import { WIDGET_LABELS, type BuilderDoc, type BuilderSection } from '@/modules/site/domain/builder'
import { draftMergeOptions, mergeBuilderDraft, draftLayoutOptions, isItemKey, type DraftLayoutField, type DraftChoice } from '@/modules/site/domain/builder-merge'
import './draft-recovery.css'

type Props = {
  local: BuilderDoc
  remote: BuilderDoc
  onUseRemote: () => void
  onKeepLocal: () => void
  onMerge: (doc: BuilderDoc) => void
  layoutName: (key: DraftLayoutField, value?: string) => string | null
  savedPreview: string
  L: (en: string, fa: string) => string
  busy: boolean
}

function countBlocks(section: BuilderSection) {
  return section.columns.reduce((total, column) => total + column.widgets.length, 0)
}

type CompareProps = Pick<Props, 'local' | 'remote' | 'L' | 'busy' | 'onMerge' | 'layoutName'>
type Difference = ReturnType<typeof draftMergeOptions>[number]
type Field = Difference['fields'][number]
type Setting = NonNullable<Difference['settings']>[number]
type L = Props['L']
const noChoices: DraftChoice[] = []
const fieldLabels: Record<string, [string, string]> = {
  text: ['Text', 'متن'], title: ['Title', 'عنوان'], eyebrow: ['Eyebrow', 'روتیتر'],
  level: ['Heading level', 'سطح عنوان'], src: ['Image', 'تصویر'], alt: ['Image description', 'توضیح جایگزین تصویر'],
  label: ['Label', 'برچسب'], href: ['Link address', 'نشانی پیوند'],
  secondaryLabel: ['Secondary button label', 'متن دکمهٔ دوم'], secondaryHref: ['Secondary link address', 'نشانی پیوند دوم'],
  variant: ['Variant', 'گونهٔ نمایش'], items: ['Items', 'موارد'], html: ['Rich text', 'متن غنی'],
  style: ['Base appearance', 'ظاهر پایه'], adv: ['Advanced appearance', 'ظاهر پیشرفته'], display: ['Visibility rules', 'شرط‌های نمایش'],
  field: ['Dynamic field and specification key', 'فیلد پویا و کلید مشخصه'], as: ['Text element', 'عنصر متن'],
  layerName: ['Layer name', 'نام لایه'], moreMode: ['Media list link', 'پیوند فهرست رسانه'],
  menuSource: ['Menu settings', 'تنظیمات منو'],
  fallback: ['Fallback text', 'متن جایگزین'],
}

const settingLabels: Record<string, [string, string]> = {
  background: ['Background', 'پس‌زمینه'],
  layers: ['Background layers', 'لایه‌های پس‌زمینه'],
  topEdge: ['Top divider', 'جداکنندهٔ بالا'],
  bottomEdge: ['Bottom divider', 'جداکنندهٔ پایین'],
  spacing: ['Spacing and alignment', 'فاصله‌گذاری و ترازبندی'],
  width: ['Width', 'عرض'],
  mobile: ['Stacking on mobile', 'ترتیب ستون‌ها در موبایل'],
  hideOn: ['Device visibility', 'نمایش در دستگاه‌ها'],
  adv: ['Advanced appearance', 'ظاهر پیشرفته'],
  display: ['Visibility rules', 'شرط‌های نمایش'],
  layerName: ['Layer name', 'نام لایه'],
  anchor: ['Section anchor', 'لنگر بخش'],
  layout: ['Block layout', 'چیدمان بلوک‌ها'],
  name: ['Name', 'نام'],
  span: ['Grid position and span', 'جایگاه و اندازه در شبکه'],
  tone: ['Surface', 'پس‌زمینه و حاشیه'],
  radius: ['Corner radius', 'گردی گوشه‌ها'],
  inset: ['Inner padding', 'فاصلهٔ داخلی'],
}

function isChoice(left: DraftChoice, right: DraftChoice) {
  return left.sectionId === right.sectionId && left.widgetId === right.widgetId &&
    left.scope === right.scope && left.columnId === right.columnId && left.containerId === right.containerId && left.key === right.key
}

function fieldLabel({ widgetType, position, key, photo, row }: Field, L: L) {
  const widget = WIDGET_LABELS[widgetType]
  const match = photo ?? row
  if (match) {
    const number = match.position.toLocaleString(L('en-US', 'fa-IR'))
    const item = photo ? L(`Photo ${number}`, `عکس ${number}`) : L(`Row ${number}`, `ردیف ${number}`)
    return [L(widget.en, widget.fa) + ' ' + position.toLocaleString(L('en-US', 'fa-IR')), item, match.name].filter(Boolean).join(' · ')
  }
  const field = Object.hasOwn(fieldLabels, key) ? L(...fieldLabels[key]) : key
  const reference = L(widget.en, widget.fa)
  return `${reference} ${position.toLocaleString(L('en-US', 'fa-IR'))} · ${field}`
}

function settingLabel(item: Setting, L: L) {
  const { scope, position, key } = item
  const label = scope === 'column' && key === 'width' ? L('Relative width', 'عرض نسبی')
    : Object.hasOwn(settingLabels, key) ? L(...settingLabels[key]) : key
  const format = (number: number) => number.toLocaleString(L('en-US', 'fa-IR'))
  if (scope === 'container') return {
    target: `${L('Column', 'ستون')} ${format(item.columnPosition)} · ${L('Container', 'کانتینر')} ${format(position)}`,
    name: item.name.trim(),
    label,
  }
  const target = scope === 'section' ? L('Section', 'بخش') : `${L('Column', 'ستون')} ${format(position)}`
  return { target, name: '', label }
}

function SectionChoices({ change, choices, choose, disabled, L }: {
  change: Difference
  choices: DraftChoice[]
  choose: (choice: DraftChoice, checked: boolean) => void
  disabled: boolean
  L: L
}) {
  const { section, state, position, fields, settings } = change
  const fieldCount = fields.length + (settings?.length ?? 0)
  const labels = {
    local: L('Only in my draft', 'فقط در پیش‌نویس من'),
    remote: L('Only in the saved version', 'فقط در نسخهٔ ذخیره‌شده'),
    changed: L('Content, styling or layout differs', 'محتوا، استایل یا چیدمان متفاوت است'),
    moved: L('Different order', 'ترتیب متفاوت است'),
  }
  const format = (n: number) => n.toLocaleString(L('en-US', 'fa-IR'))
  const whole = { sectionId: section.id }
  const sectionChosen = choices.some(choice => isChoice(choice, whole))
  const action = state === 'local' ? L('Remove this section from my draft', 'حذف این بخش از پیش‌نویس من')
    : state === 'remote' ? L('Insert this saved section', 'افزودن این بخش ذخیره‌شده')
    : L('Replace with the saved section', 'جایگزینی با بخش ذخیره‌شده')
  const title = L('Section', 'بخش') + ' ' + format(position)
  return <li className="bld-draft-section">
    <div className="bld-draft-section-meta">
      <strong>{title}</strong>
      {section.anchor && <bdi dir="ltr">#{section.anchor}</bdi>}
      <span>{labels[state]}</span>
      <small>{L('Blocks', 'بلوک‌ها')} {format(countBlocks(section))}</small>
    </div>
    {state === 'moved' ? <p>{L('The draft order will be kept.', 'ترتیب پیش‌نویس حفظ می‌شود.')}</p> : <label className="bld-draft-choice">
      <input type="checkbox" data-draft-merge="section" data-draft-section={section.id} disabled={disabled}
        checked={sectionChosen} aria-label={`${title} · ${action}`}
        onChange={event => choose(whole, event.currentTarget.checked)} />
      <span>{action}</span>
    </label>}
    {state === 'changed' && fieldCount > 0 && <details className="bld-draft-fields">
      <summary data-draft-merge="fields">{L('Choose individual fields', 'انتخاب فیلدهای جداگانه')} · {format(fieldCount)}</summary>
      <div>
        {settings?.map(item => {
          const containerId = item.scope === 'container' ? item.containerId : undefined
          const choice = { sectionId: section.id, scope: item.scope, columnId: item.columnId, containerId, key: item.key }
          const { target, name, label } = settingLabel(item, L)
          const description = [title, target, name, label].filter(Boolean).join(' · ')
          return <label key={`setting:${item.scope}:${item.columnId ?? ''}:${containerId ?? ''}:${item.key}`} className="bld-draft-choice">
            <input type="checkbox" data-draft-merge="setting" data-draft-section={section.id}
              data-draft-scope={item.scope} data-draft-column={item.columnId} data-draft-key={item.key}
              data-draft-container={containerId}
              checked={choices.some(picked => isChoice(picked, choice))} disabled={disabled || sectionChosen}
              aria-label={description}
              onChange={event => choose(choice, event.currentTarget.checked)} />
            <span>{target}{name && <> · <bdi>{name}</bdi></>} · {label}</span>
          </label>
        })}
        {fields.some(item => item.photo) && <p>{L(
          'Restore a photo and its settings in place, or choose Items to replace the entire list. Only photos with a unique matching source appear here.',
          'هر عکس با تنظیماتش در جای فعلی برمی‌گردد. برای جایگزینی کل فهرست «موارد» را انتخاب کنید. فقط عکس‌هایی که در هر دو نسخه یک نشانی یکسان و یکتا دارند جداگانه نمایش داده می‌شوند.',
        )}</p>}
        {fields.some(item => item.row) && <p>{L(
          'Choose individual rows to keep the current order. Only unique matches appear. Items replaces the entire list.',
          'برای حفظ ترتیب فعلی، ردیف‌ها را جداگانه انتخاب کنید. فقط ردیف‌های با تطبیق یکتا نمایش داده می‌شوند. «موارد» کل فهرست را جایگزین می‌کند.',
        )}</p>}
        {fields.map(item => {
          const choice = { sectionId: section.id, widgetId: item.widgetId, key: item.key }
          const label = fieldLabel(item, L)
          const listChosen = isItemKey(item.key) && choices.some(picked => isChoice(picked, { ...choice, key: 'items' }))
          return <label key={`${item.widgetId}:${item.key}`} className="bld-draft-choice">
            <input type="checkbox" data-draft-merge="field" data-draft-section={section.id}
              data-draft-widget={item.widgetId} data-draft-key={item.photo ? 'photo' : item.row ? 'row' : item.key}
              data-draft-row={item.row?.position}
              data-draft-photo={item.photo?.position}
              checked={choices.some(picked => isChoice(picked, choice))} disabled={disabled || sectionChosen || listChosen}
              aria-label={`${title} · ${label}`} onChange={event => choose(choice, event.currentTarget.checked)} />
            <span>{label}</span>
          </label>
        })}
      </div>
    </details>}
  </li>
}

const noLayout: DraftLayoutField[] = []
function useDraftChoices(local: BuilderDoc, remote: BuilderDoc) {
  const empty = { local, remote, choices: noChoices, layout: noLayout }
  const [picked, setPicked] = useState(empty)
  const sameDocuments = picked.local === local && picked.remote === remote
  if (!sameDocuments) setPicked(empty)
  const { choices, layout } = sameDocuments ? picked : empty
  const changes = useMemo(() => draftMergeOptions(local, remote), [local, remote])
  const canMerge = local.mode === 'builder' && remote.mode === 'builder'
  const merged = useMemo(() => canMerge && (choices.length || layout.length)
    ? mergeBuilderDraft(local, remote, choices, layout) : null, [canMerge, local, remote, choices, layout])
  const choose = (choice: DraftChoice, checked: boolean) => {
    const whole = isChoice(choice, { sectionId: choice.sectionId })
    const remaining = choices.filter(picked => !isChoice(picked, choice) &&
      !(checked && choice.key === 'items' && picked.sectionId === choice.sectionId &&
        picked.widgetId === choice.widgetId && isItemKey(picked.key)) &&
      !(checked && whole && picked.sectionId === choice.sectionId))
    setPicked({ local, remote, layout, choices: checked ? [...remaining, choice] : remaining })
  }
  const chooseLayout = (key: DraftLayoutField, checked: boolean) => {
    setPicked({ local, remote, choices, layout: checked ? [...layout, key] : layout.filter(id => id !== key) })
  }
  return { changes, choices, layout, choose, chooseLayout, merged, canMerge, clear: () => setPicked(empty) }
}

function DraftComparison({ local, remote, L, busy, onMerge, layoutName }: CompareProps) {
  const { changes, choices, layout, choose, chooseLayout, merged, canMerge, clear } = useDraftChoices(local, remote)
  const fields = draftLayoutOptions(local, remote).filter(key => layoutName(key, remote.layout?.[key]) !== null)
  const labels = { header: L('Header', 'هدر'), footer: L('Footer', 'فوتر'), postStyle: L('Article style', 'استایل مقاله') }
  const total = choices.length + layout.length
  const count = total.toLocaleString(L('en-US', 'fa-IR'))
  const codeChanged = local.code.html !== remote.code.html || local.code.css !== remote.code.css ||
    local.code.js !== remote.code.js || local.code.advanced !== remote.code.advanced
  return <details className="bld-draft-compare">
    <summary data-draft-merge="toggle">{L('Compare versions', 'مقایسهٔ نسخه‌ها')}</summary>
    {local.mode !== remote.mode && <p>{L('The editing mode differs.', 'حالت ویرایش متفاوت است.')}</p>}
    {fields.length > 0 && <fieldset className="bld-draft-layout">
      <legend>{L('Use saved page settings', 'استفاده از تنظیمات ذخیره‌شدهٔ صفحه')}</legend>
      {fields.map(key => <label key={key} className="bld-draft-choice">
        <input type="checkbox" data-draft-layout={key} checked={layout.includes(key)} disabled={busy}
          onChange={event => chooseLayout(key, event.currentTarget.checked)} />
        <span><strong>{labels[key]}</strong>
          <small>{L('My draft', 'پیش‌نویس من')} · <bdi>{layoutName(key, local.layout?.[key])}</bdi></small>
          <small>{L('Saved', 'ذخیره‌شده')} · <bdi>{layoutName(key, remote.layout?.[key])}</bdi></small>
        </span>
      </label>)}
    </fieldset>}
    {!fields.length && JSON.stringify(local.layout) !== JSON.stringify(remote.layout) && <p>{L('Page layout settings differ.', 'تنظیمات چیدمان صفحه متفاوت است.')}</p>}
    {codeChanged && <p>{L('Page code or its execution settings differ.', 'کد صفحه یا تنظیمات اجرای آن متفاوت است.')}</p>}
    {canMerge && (fields.length > 0 || changes.some(change => change.state !== 'moved')) && <div className="bld-draft-merge-help">
      <p>{L(
        'Apply selected changes to your draft. Page code, section order and unselected settings stay in place. Undo restores the previous draft.',
        'تغییرات انتخابی فقط روی پیش‌نویس شما اعمال می‌شوند. کد صفحه، ترتیب بخش‌ها و تنظیماتی که انتخاب نکرده‌اید حفظ می‌شوند. با «بازگردانی» به پیش‌نویس قبلی برمی‌گردید.',
      )}</p>
      <div className="bld-draft-actions">
        <span role="status">{L(`${count} selected`, `${count} انتخاب`)}</span>
        <button type="button" className="btn btn-primary btn-sm" data-draft-merge="apply" disabled={busy || !merged}
          onClick={() => { if (merged && !busy) onMerge(merged) }}>{L('Apply to draft', 'اعمال در پیش‌نویس')}</button>
        <button type="button" className="btn btn-ghost btn-sm" data-draft-merge="clear" disabled={busy || !total}
          onClick={clear}>{L('Clear choices', 'پاک‌کردن انتخاب‌ها')}</button>
      </div>
      {total > 0 && !merged && <p role="alert">{L(
        'These choices cannot be combined. Change the selection or clear it.',
        'این انتخاب‌ها با هم قابل اعمال نیستند. انتخاب را تغییر دهید یا پاک کنید.',
      )}</p>}
    </div>}
    {!canMerge && <p>{L('Selective merge is available when both versions use the visual builder.', 'ترکیب انتخابی زمانی در دسترس است که هر دو نسخه از صفحه‌ساز بصری استفاده کنند.')}</p>}
    {changes.length > 0 && <ul className="bld-draft-sections">
      {changes.map(change => <SectionChoices key={change.section.id} change={change}
        choices={choices} choose={choose} disabled={busy || !canMerge} L={L} />)}
    </ul>}
    {!changes.length && <p>{L('Both versions have the same sections.', 'بخش‌های هر دو نسخه یکسان است.')}</p>}
  </details>
}

/** The owner decides how to rebase the draft. This panel only displays safe metadata. */
export default function DraftRecovery({ local, remote, onUseRemote, onKeepLocal, onMerge, savedPreview, layoutName, L, busy }: Props) {
  const heading = useId()
  const instructions = useId()
  const sectionCount = (count: number) => L(`${count.toLocaleString('en-US')} ${count === 1 ? 'section' : 'sections'}`, `${count.toLocaleString('fa-IR')} بخش`)
  return <section className="bld-draft-recovery" aria-labelledby={heading} aria-busy={busy}>
    <div className="bld-draft-summary" role="status">
      <h2 id={heading}>{L('Review differences before saving', 'پیش از ذخیره، تفاوت نسخه‌ها را بررسی کنید')}</h2>
      <p>{L('My draft', 'پیش‌نویس من')} <b>{sectionCount(local.sections.length)}</b>
        <span aria-hidden="true"> · </span>
        {L('Latest saved', 'آخرین نسخهٔ ذخیره‌شده')} <b>{sectionCount(remote.sections.length)}</b>
      </p>
    </div>
    <div className="bld-draft-actions" role="group" aria-describedby={instructions} aria-labelledby={heading}>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={onKeepLocal}>
        {L('Keep my draft', 'ادامه با پیش‌نویس من')}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onUseRemote}>
        {L('Use latest saved version', 'استفاده از آخرین نسخهٔ ذخیره‌شده')}
      </button>
      <a href={savedPreview} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm" data-draft-merge="preview">
        {L('Preview latest saved in new tab ↗', 'نمایش آخرین نسخهٔ ذخیره‌شده در زبانهٔ جدید ↗')}
      </a>
    </div>
    <p id={instructions}>
      {L('Your draft stays unpublished until you explicitly save. If you open the saved version, Undo brings back your edits.',
        'می‌توانید ویرایش پیش‌نویس را ادامه دهید. تا زمانی که خودتان ذخیره نکنید، تغییرات منتشر نمی‌شود. اگر نسخهٔ ذخیره‌شده را باز کنید، با «بازگردانی» به ویرایش‌های خود برمی‌گردید.')}
    </p>
    <DraftComparison layoutName={layoutName} local={local} remote={remote} L={L} busy={busy} onMerge={onMerge} />
  </section>
}
