import { useId } from 'react'
import { footerCopy, footerCopyKey, getFooterCopy, type FooterCopySlot } from '@/modules/site/config/footer-copy'
import type { SiteConfig } from '@/modules/site/config/types'
import styles from './FooterCopyEditor.module.css'

const slots = Object.keys(footerCopy) as FooterCopySlot[]

export default function FooterCopyEditor({ copy, search, onChange }: {
  copy: SiteConfig['copy']
  search: string
  onChange: (copy: SiteConfig['copy']) => void
}) {
  const title = useId()
  const query = search.trim().toLowerCase()
  const shown = slots.filter(slot => {
    const text = getFooterCopy(copy, slot)
    return [footerCopy[slot].label, text.fa, text.en].some(value => value.toLowerCase().includes(query))
  })
  if (!shown.length) return null
  const preview = (slot: FooterCopySlot) => getFooterCopy(copy, slot).fa

  function reset(slot: FooterCopySlot) {
    const key = footerCopyKey(slot)
    const next = { ...copy }
    delete next[key]
    onChange(Object.keys(next).length ? next : undefined)
  }

  return <section className={styles.panel} aria-labelledby={title}>
    <h3 id={title}>متن پایین صفحه</h3>
    <details className={styles.preview}>
      <summary>پیش‌نمایش متنِ پیش‌نویس</summary>
      <div className={styles.samples}>
        <div><small>{preview('eyebrow')}</small><strong>{preview('headline')} <span>{preview('headlineDetail')}</span></strong><span>{preview('discovery')}</span></div>
        <div><strong>{preview('supportTitle')}</strong><p>{preview('supportBody')}</p><span>{preview('supportAction')}</span></div>
      </div>
    </details>
    <div className={styles.fields}>
      {shown.map(slot => {
        const key = footerCopyKey(slot)
        const stored = copy?.[key]
        const text = getFooterCopy(copy, slot)
        const control = {
          className: 'input',
          dir: 'auto',
          value: stored?.fa ?? text.fa,
          maxLength: slot === 'supportBody' ? 240 : 100,
          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            onChange({ ...copy, [key]: { ...text, fa: event.target.value } })
          },
        }
        return <div key={slot} className={styles.field}>
          <label className="studio-field">
            <span>{footerCopy[slot].label}</span>
            {slot === 'supportBody' ? <textarea {...control} rows={3}/> : <input {...control} type="text"/>}
          </label>
          {stored && <button className="btn btn-ghost btn-sm" type="button" onClick={() => reset(slot)} aria-label={`بازنشانی ${footerCopy[slot].label}`}>بازنشانی</button>}
        </div>
      })}
    </div>
  </section>
}
