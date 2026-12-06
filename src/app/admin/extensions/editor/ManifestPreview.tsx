import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Icon from '@/components/site/Icon'
import type { ThemeManifest } from '@/modules/site/config/types'
import { sectionThemeTokens } from '@/themes/section-tokens'
import styles from './ManifestPreview.module.css'

type Validation = { content: string; palette: ThemeManifest | null } | { content: string; error: string }
type Appearance = 'light' | 'dark'

export default function ManifestPreview({ id, content, expected, fa }: {
  id: string
  content: string
  expected: string
  fa: boolean
}) {
  const [result, setResult] = useState<Validation | null>(null)
  const [busy, setBusy] = useState(false)
  const [appearance, setAppearance] = useState<Appearance>('light')
  const request = useRef<AbortController | null>(null)
  const control = useRef<HTMLButtonElement>(null)
  const report = useRef<HTMLDivElement>(null)
  const current = result?.content === content ? result : null
  const palette = current && 'palette' in current ? current.palette : null
  const label = (english: string, persian: string) => fa ? persian : english

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => { if (current) report.current?.focus() }, [current])

  async function inspect() {
    const pending = new AbortController()
    request.current?.abort()
    request.current = pending
    setBusy(true)
    setResult(null)
    const failure = label('Could not validate this manifest.', 'بررسی مانیفست انجام نشد.')
    try {
      const response = await fetch(`/api/admin/packages/${id}/manifest-preview`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, expected }), signal: pending.signal,
      })
      if (!response.ok) {
        const error = await response.json().catch(() => null)
        throw new Error(error?.error || failure)
      }
      const { palette } = await response.json()
      if (!pending.signal.aborted) setResult({ content, palette: palette ?? null })
    } catch (error) {
      if (!pending.signal.aborted) setResult({ content, error: error instanceof Error ? error.message : failure })
    } finally {
      if (!pending.signal.aborted) setBusy(false)
    }
  }

  return <section className={styles.panel} aria-label={label('Manifest validation and preview', 'بررسی و پیش‌نمایش مانیفست')} aria-busy={busy}>
    <button ref={control} type="button" className="btn btn-ghost btn-sm" onClick={() => void inspect()} disabled={busy}>
      <Icon name="palette" size={17} />{busy ? label('Checking…', 'در حال بررسی…') : label('Check manifest', 'بررسی مانیفست')}
    </button>
    {current && <div ref={report} className={styles.report} role="region" aria-label={label('Manifest check result', 'نتیجهٔ بررسی مانیفست')} tabIndex={-1}>
      <header className={styles.header}>
        <p role="status">{'error' in current ? current.error : label('Draft manifest is valid.', 'مانیفست پیش‌نویس معتبر است.')}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setResult(null); control.current?.focus() }}>{label('Dismiss report', 'بستن نتیجهٔ بررسی')}</button>
      </header>
      {palette && <>
        <div className={styles.appearances} role="group" aria-label={label('Preview appearance', 'حالت نمایش پیش‌نمایش')}>
          {(['light', 'dark'] as const).map(value => <button key={value} type="button" className="btn btn-ghost btn-sm" aria-pressed={appearance === value} onClick={() => setAppearance(value)}>
            {value === 'light' ? label('Light', 'روشن') : label('Dark', 'تیره')}
          </button>)}
        </div>
        <div className={styles.sample} style={sectionThemeTokens(palette, appearance) as CSSProperties} data-preview-appearance={appearance}>
          <div className={styles.surface}>
            <span className={styles.accent}>{label('Palette sample', 'نمونهٔ پالت')}</span>
            <h2>{palette.name}</h2>
            <p>{label('Text, surface, border and action colors.', 'رنگ متن، زمینه، حاشیه و کنترل‌ها')}</p>
            <span className={styles.action}>{label('Action sample', 'نمونهٔ دکمه')}</span>
          </div>
        </div>
      </>}
    </div>}
  </section>
}
