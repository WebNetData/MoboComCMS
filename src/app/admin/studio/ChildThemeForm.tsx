import { useId, useState } from 'react'
import Icon from '@/components/site/Icon'
import type { ThemeManifest } from '@/modules/site/config/types'
import { validateTheme } from '@/modules/site/config/validation'
import styles from './ChildThemeForm.module.css'

export default function ChildThemeForm({ parent, occupied, onCreate }: {
  parent: ThemeManifest
  occupied: ReadonlySet<string>
  onCreate: (theme: ThemeManifest) => void
}) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [error, setError] = useState('')
  const errorId = useId()

  return <form className={styles.form} aria-label="ساخت قالب فرزند" onSubmit={event => {
    event.preventDefault()
    const id = `custom-${slug.trim()}`
    const theme: ThemeManifest = {
      id,
      name: name.trim(),
      version: '1.0.0',
      description: '',
      extends: parent.id,
      colors: { ...parent.colors },
      ...(parent.lightColors ? { lightColors: { ...parent.lightColors } } : {}),
      radius: parent.radius,
    }
    if (!/^[a-z][a-z0-9-]{0,42}$/.test(slug.trim()) || !validateTheme(theme)) {
      setError('نام قالب و شناسه‌ای با حروف کوچک لاتین، عدد یا خط تیره وارد کنید.')
      return
    }
    if (occupied.has(id)) { setError('این شناسه از قبل در فهرست قالب‌ها وجود دارد.'); return }
    onCreate(theme)
  }}>
    <p className={styles.parent}><Icon name="palette" size={17} />بر پایهٔ قالب «{parent.name}»</p>
    <div className={styles.fields}>
      <label className="studio-field">
        <span>نام قالب فرزند</span>
        <input required className="input" value={name} maxLength={80} onChange={event => { setName(event.target.value); setError('') }} aria-describedby={error ? errorId : undefined} />
      </label>
      <label className="studio-field">
        <span>شناسهٔ لاتین</span>
        <input required className="input" dir="ltr" value={slug} maxLength={43} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={event => { setSlug(event.target.value); setError('') }} aria-describedby={error ? errorId : undefined} />
      </label>
    </div>
    {error && <p className={styles.error} id={errorId} role="status">{error}</p>}
    <button className="btn btn-primary btn-sm" type="submit">افزودن به پیش‌نویس</button>
  </form>
}
