'use client'

import { useId, useMemo } from 'react'
import type { BuilderDoc, BuilderSection } from '@/modules/site/domain/builder'
import './draft-recovery.css'

type Props = {
  local: BuilderDoc
  remote: BuilderDoc
  onUseRemote: () => void
  onKeepLocal: () => void
  L: (en: string, fa: string) => string
  busy: boolean
}

type Difference = { state: 'local' | 'remote' | 'changed' | 'moved'; section: BuilderSection; position: number }

function compareSections(local: BuilderSection[], remote: BuilderSection[]) {
  const localIds = new Set(local.map(section => section.id))
  const remoteById = new Map(remote.map(section => [section.id, section]))
  // Inserting a section should not flag every later section as having moved.
  const shared = remote.filter(section => localIds.has(section.id))
  const changes: Difference[] = []
  let commonIndex = 0
  local.forEach((section, index) => {
    const saved = remoteById.get(section.id)
    if (!saved) {
      changes.push({ state: 'local', section, position: index + 1 })
      return
    }
    const reordered = shared[commonIndex++]?.id !== section.id
    if (JSON.stringify(section) !== JSON.stringify(saved)) changes.push({ state: 'changed', section, position: index + 1 })
    else if (reordered) changes.push({ state: 'moved', section, position: index + 1 })
  })
  remote.forEach((section, index) => {
    if (!localIds.has(section.id)) changes.push({ state: 'remote', section, position: index + 1 })
  })
  return changes
}

function countBlocks(section: BuilderSection) {
  return section.columns.reduce((total, column) => total + column.widgets.length, 0)
}

function DraftComparison({ local, remote, L }: Pick<Props, 'local' | 'remote' | 'L'>) {
  const changes = useMemo(() => compareSections(local.sections, remote.sections), [local.sections, remote.sections])
  const labels = {
    local: L('Only in my draft', 'فقط در پیش‌نویس من'),
    remote: L('Only in the saved version', 'فقط در نسخهٔ ذخیره‌شده'),
    changed: L('Content, styling or layout differs', 'محتوا، استایل یا چیدمان متفاوت است'),
    moved: L('Different order', 'ترتیب متفاوت است'),
  }
  const format = (n: number) => n.toLocaleString(L('en-US', 'fa-IR'))
  const codeChanged = local.code.html !== remote.code.html || local.code.css !== remote.code.css ||
    local.code.js !== remote.code.js || local.code.advanced !== remote.code.advanced
  return <details className="bld-draft-compare">
    <summary>{L('Compare versions', 'مقایسهٔ نسخه‌ها')}</summary>
    {local.mode !== remote.mode && <p>{L('The editing mode differs.', 'حالت ویرایش متفاوت است.')}</p>}
    {JSON.stringify(local.layout) !== JSON.stringify(remote.layout) && <p>{L('Page layout settings differ.', 'تنظیمات چیدمان صفحه متفاوت است.')}</p>}
    {codeChanged && <p>{L('Page code or its execution settings differ.', 'کد صفحه یا تنظیمات اجرای آن متفاوت است.')}</p>}
    {changes.length > 0 && <ul>
      {changes.map(({ section, state, position }) => <li key={section.id}>
        <strong>{L('Section', 'بخش')} {format(position)}</strong>
        {section.anchor && <bdi dir="ltr">#{section.anchor}</bdi>}
        <span>{labels[state]}</span>
        <small>{L('Blocks', 'بلوک‌ها')} {format(countBlocks(section))}</small>
      </li>)}
    </ul>}
    {!changes.length && <p>{L('Both versions have the same sections.', 'بخش‌های هر دو نسخه یکسان است.')}</p>}
  </details>
}

/** The owner decides how to rebase the draft. This panel only displays safe metadata. */
export default function DraftRecovery({ local, remote, onUseRemote, onKeepLocal, L, busy }: Props) {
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
    </div>
    <p id={instructions}>
      {L('Your draft stays unpublished until you explicitly save. If you open the saved version, Undo brings back your edits.',
        'می‌توانید ویرایش پیش‌نویس را ادامه دهید. تا زمانی که خودتان ذخیره نکنید، تغییرات منتشر نمی‌شود. اگر نسخهٔ ذخیره‌شده را باز کنید، با «بازگردانی» به ویرایش‌های خود برمی‌گردید.')}
    </p>
    <DraftComparison local={local} remote={remote} L={L} />
  </section>
}
