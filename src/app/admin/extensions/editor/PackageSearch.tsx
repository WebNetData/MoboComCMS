import { useMemo, useState, type RefObject } from 'react'
import { replaceSourceMatches, sourceMatches } from '@/modules/packages/domain/editor-search'
import { PACKAGE_LIMITS } from '@/modules/packages/domain/format'
import styles from './PackageSearch.module.css'

const countFormat = { fa: new Intl.NumberFormat('fa-IR'), en: new Intl.NumberFormat('en-US') }

export default function PackageSearch({ id, content, fa, focusRef, disabled, onClose, onDraftChange, onReveal }: {
  id: string
  content: string
  fa: boolean
  focusRef: RefObject<HTMLInputElement | null>
  disabled: boolean
  onClose: () => void
  onDraftChange: (content: string) => void
  onReveal: (start: number, end: number) => void
}) {
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [index, setIndex] = useState(0)
  const [sizeError, setSizeError] = useState(false)
  const matches = useMemo(() => sourceMatches(content, query), [content, query])
  const selected = Math.min(index, matches.length - 1)
  const offset = matches[selected]
  const count = countFormat[fa ? 'fa' : 'en']
  const label = (english: string, persian: string) => fa ? persian : english

  function move(change: number) {
    setIndex((selected + change + matches.length) % matches.length)
  }

  function replace(offsets: readonly number[]) {
    const updated = replaceSourceMatches(content, query, replacement, offsets)
    setSizeError(updated === null)
    if (updated !== null) onDraftChange(updated)
  }

  return <section id={id} className={styles.panel} aria-label={label('Find and replace in file', 'جست‌وجو و جایگزینی در فایل')} onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); onClose() }
  }}>
    <div className={styles.fields}>
      <label>{label('Find', 'جست‌وجوی متن')}
        <input ref={focusRef} className="input" dir="auto" value={query} maxLength={PACKAGE_LIMITS.maxTextFileChars} onChange={event => { setIndex(0); setSizeError(false); setQuery(event.target.value) }} onKeyDown={event => {
          if (event.key === 'Enter' && matches.length) { event.preventDefault(); move(event.shiftKey ? -1 : 1) }
        }} disabled={disabled} />
      </label>
      <label>{label('Replace with', 'متن جایگزین')}
        <input className="input" dir="auto" value={replacement} maxLength={PACKAGE_LIMITS.maxTextFileChars} onChange={event => { setSizeError(false); setReplacement(event.target.value) }} disabled={disabled} />
      </label>
    </div>
    {query && <div className={styles.result}>
      <p role="status">{matches.length
        ? label(`Match ${count.format(selected + 1)} of ${count.format(matches.length)}`, `نتیجهٔ ${count.format(selected + 1)} از ${count.format(matches.length)}`)
        : label('No matches in this file.', 'این متن در فایل پیدا نشد.')}</p>
      {matches.length > 0 && <code dir="auto">{content.slice(Math.max(0, offset - 30), offset)}<mark>{query}</mark>{content.slice(offset + query.length, offset + query.length + 30)}</code>}
    </div>}
    <div className={styles.actions}>
      <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || matches.length < 2} onClick={() => move(-1)}>{label('Previous match', 'نتیجهٔ قبل')}</button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || matches.length < 2} onClick={() => move(1)}>{label('Next match', 'نتیجهٔ بعد')}</button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || !matches.length} onClick={() => onReveal(offset, offset + query.length)}>{label('Select in editor', 'انتخاب در ویرایشگر')}</button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || !matches.length} onClick={() => replace([offset])}>{label('Replace match', 'جایگزینی این نتیجه')}</button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || !matches.length} onClick={() => replace(matches)}>{label('Replace all', 'جایگزینی همه')}</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>{label('Close search', 'بستن جست‌وجو')}</button>
    </div>
    {sizeError && <p className={styles.error} role="status">{label('The replacement would make the file too long.', 'جایگزینی از حد مجاز اندازهٔ فایل می‌گذرد.')}</p>}
  </section>
}
