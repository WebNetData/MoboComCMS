'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useExtensions } from '@/extensions/client/ExtensionProvider'
import type { ThemeManifest, ThemeSectionTarget } from '@/modules/site/config/types'
import { sectionThemeLabels } from '@/themes/section-status'
import styles from './section-themes.module.css'
import SectionChildThemeForm from './SectionChildThemeForm'
import { applySectionThemePreview } from '@/components/site/section-theme-preview-dom'

const surfaces: Record<ThemeSectionTarget, {
  field: string
  description: string
  path: string
  previewName: string
  unavailable?: string
  readOnlyPreview?: boolean
  module?: { id: string; name: string }
}> = {
  businesses: {
    field: 'قالب بخش کسب‌وکارها',
    description: 'این انتخاب روی محتوای بخش کسب‌وکارها اعمال می‌شود.',
    path: '/businesses',
    previewName: 'بخش',
    module: { id: 'businesses', name: 'کسب‌وکارها' },
  },
  account: {
    field: 'قالب داشبورد حساب',
    description: 'قالب منو و صفحات حساب کاربری را انتخاب کنید.',
    path: '/dashboard',
    previewName: 'داشبورد حساب',
  },
  cloud: {
    field: 'قالب پنل ابر',
    description: 'قالب منو و صفحات خدمات پنل ابر را انتخاب کنید.',
    path: '/cloud/dashboard',
    previewName: 'پنل ابر',
    module: { id: 'hosting', name: 'ابر' },
  },
  'pay-merchant': {
    field: 'قالب پنل پذیرندگان پی',
    description: 'برای مشاهدهٔ پیش‌نمایش قالب، با حساب پذیرندهٔ فعال وارد شوید.',
    path: '/pay/merchant',
    previewName: 'پنل پذیرندگان پی',
    unavailable: 'پیش‌نمایش پنل در دسترس نیست. پذیرندگی فعال و دسترسی حساب را بررسی کنید.',
    readOnlyPreview: true,
    module: { id: 'mobocom-pay', name: 'موبوکام‌پی' },
  },
  admin: {
    field: 'قالب پنل مدیریت',
    description: 'قالب منو، صفحه‌ها و ابزارهای مدیریت را در استودیو پیش‌نمایش کنید.',
    path: '/admin',
    previewName: 'پنل مدیریت',
    readOnlyPreview: true,
  },
  journal: {
    field: 'قالب مجله',
    description: 'قالب فهرست، آرشیو و مقاله‌های مجله را انتخاب کنید.',
    path: '/blog',
    previewName: 'مجله',
    module: { id: 'journal', name: 'مجله' },
  },
  music: {
    field: 'قالب موزیک',
    description: 'قالب صفحهٔ اصلی موزیک، فهرست‌ها، آهنگ‌ها و آلبوم‌ها را انتخاب کنید.',
    path: '/music',
    previewName: 'موزیک',
    module: { id: 'music', name: 'موزیک' },
  },
  cinema: {
    field: 'قالب فیلم و سریال',
    description: 'قالب خانهٔ سینما، فهرست آثار و صفحات فیلم و سریال را انتخاب کنید.',
    path: '/cinema',
    previewName: 'فیلم و سریال',
    module: { id: 'cinema', name: 'فیلم و سریال' },
  },
  games: {
    field: 'قالب بازی',
    description: 'قالب خانهٔ بازی، فهرست، مجموعه‌ها و صفحهٔ جزئیات بازی را انتخاب کنید.',
    path: '/games',
    previewName: 'بازی',
    module: { id: 'games', name: 'بازی' },
  },
  software: {
    field: 'قالب نرم‌افزار',
    description: 'قالب فهرست نرم‌افزارها، صفحهٔ جزئیات و نسخه‌ها را انتخاب کنید.',
    path: '/software',
    previewName: 'نرم‌افزار',
    module: { id: 'software', name: 'نرم‌افزار' },
  },
  forum: {
    field: 'قالب تالار گفت‌وگو',
    description: 'قالب فهرست تالارها، گفت‌وگوها و فرم نوشتن موضوع را انتخاب کنید.',
    path: '/forum',
    previewName: 'تالار گفت‌وگو',
    module: { id: 'forum', name: 'تالار' },
  },
  store: {
    field: 'قالب فروشگاه',
    description: 'قالب ویترین، فهرست کالاها و صفحهٔ جزئیات محصول را انتخاب کنید.',
    path: '/products',
    previewName: 'فروشگاه',
    module: { id: 'store', name: 'فروشگاه' },
  },
  community: {
    field: 'قالب جامعهٔ کاربری',
    description: 'قالب فهرست اعضا، تازه‌ها، پست‌ها و نمایه‌های کاربری را انتخاب کنید.',
    path: '/people',
    previewName: 'جامعهٔ کاربری',
    module: { id: 'community', name: 'جامعهٔ کاربری' },
  },
  support: {
    field: 'قالب پشتیبانی',
    description: 'قالب فهرست تیکت‌ها، گفت‌وگو و فرم درخواست حساب کاربری را انتخاب کنید.',
    path: '/dashboard/tickets',
    previewName: 'پشتیبانی حساب',
    readOnlyPreview: true,
  },
  crm: {
    field: 'قالب مدیریت مشتریان',
    description: 'قالب پروندهٔ مشتریان، فرصت‌های فروش و پیگیری‌ها را انتخاب کنید.',
    path: '/admin/crm',
    previewName: 'مدیریت مشتریان',
    readOnlyPreview: true,
  },
  retail: {
    field: 'قالب فروش حضوری',
    description: 'قالب پیشخوان فروش، صندوق‌ها و برچسب‌های قفسه را انتخاب کنید.',
    path: '/admin/store/counter',
    previewName: 'فروش حضوری',
    readOnlyPreview: true,
    module: { id: 'instore', name: 'فروش و خدمات حضوری' },
  },
  repair: {
    field: 'قالب خدمات و تعمیرات',
    description: 'قالب پذیرش حضوری و صفحهٔ رهگیری تعمیر را انتخاب کنید.',
    path: '/repair-status',
    previewName: 'خدمات و تعمیرات',
    readOnlyPreview: true,
    module: { id: 'forms', name: 'فرم‌ساز' },
  },
}
const inherit = 'ارث‌بری از قالب سایت'

export default function SectionThemesPanel({ target, choices, selected, saved, onSelect, onChildCreated, onChildPendingChange }: {
  target: ThemeSectionTarget
  choices: ThemeManifest[]
  selected: string
  saved: string
  onSelect: (id: string) => void
  onChildCreated: (target: ThemeSectionTarget, child: ThemeManifest) => void
  onChildPendingChange: (target: ThemeSectionTarget, pending: boolean) => void
}) {
  const extensions = useExtensions()
  const name = sectionThemeLabels[target]
  const { field, description, path, previewName, unavailable, readOnlyPreview, module } = surfaces[target]
  const disabledModule = module && extensions[module.id]?.enabled === false ? module : undefined
  const titleId = `section-theme-title-${target}`
  const previewId = `section-theme-preview-${target}`
  const childFormId = `section-child-theme-${target}`
  const frame = useRef<HTMLIFrameElement>(null)
  const themeSelect = useRef<HTMLSelectElement>(null)
  const childControl = useRef<HTMLButtonElement>(null)
  const [preview, setPreview] = useState(false)
  const [childParent, setChildParent] = useState('')
  const [creatingChild, setCreatingChild] = useState(false)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const opened = preview && !disabledModule
  const selectedTheme = choices.find(theme => theme.id === selected)
  const savedName = choices.find(theme => theme.id === saved)?.name ?? inherit
  const eligibleParent = selectedTheme && !selectedTheme.extends ? selectedTheme : undefined
  const formParent = eligibleParent?.id === childParent ? eligibleParent : undefined
  const parentName = choices.find(theme => theme.id === selectedTheme?.extends)?.name

  const setChildPending = useCallback((pending: boolean) => {
    setCreatingChild(pending)
    onChildPendingChange(target, pending)
  }, [onChildPendingChange, target])

  useEffect(() => () => onChildPendingChange(target, false), [onChildPendingChange, target])

  const send = useCallback(() => {
    const previewDocument = frame.current?.contentDocument
    const scope = previewDocument?.documentElement.dataset.studioPreview === 'on'
      ? previewDocument.querySelector<HTMLElement>(`[data-section-theme-target="${target}"]`) : null
    const appearance = previewDocument?.documentElement.dataset.theme
    const ready = Boolean(scope && (appearance === 'light' || appearance === 'dark'))
    if (scope && (appearance === 'light' || appearance === 'dark')) applySectionThemePreview(scope, selectedTheme, appearance)
    // The preview bridge only accepts concrete palette tokens. Parent metadata stays in the catalog.
    const palette = selectedTheme && {
      id: selectedTheme.id, name: selectedTheme.name, description: selectedTheme.description, version: selectedTheme.version,
      colors: selectedTheme.colors, lightColors: selectedTheme.lightColors, radius: selectedTheme.radius,
    }
    frame.current?.contentWindow?.postMessage({
      type: 'studio-section-theme', target, themeId: palette?.id ?? null, palette,
    }, window.location.origin)
    return ready
  }, [selectedTheme, target])

  useEffect(() => {
    if (!opened) return
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type !== 'studio-section-theme-ready' || event.data.target !== target) return
      setLoadState('ready')
      send()
    }
    window.addEventListener('message', onMessage)
    send()
    return () => window.removeEventListener('message', onMessage)
  }, [opened, send, target])

  return <section className={styles.panel} aria-labelledby={titleId}>
    <div className={styles.heading}>
      <div>
        <h2 id={titleId}>قالب مستقل {name}</h2>
        <p>{description}</p>
      </div>
      <span className="xm-chip is-muted">فعال: {savedName}</span>
    </div>
    <div className={styles.controls}>
      <label className="studio-field">
        <span>{field}</span>
        <select ref={themeSelect} className="input" value={selected} disabled={creatingChild} onChange={event => { setChildParent(''); onSelect(event.target.value) }}>
          <option value="">{inherit}</option>
          {selected && !selectedTheme && <option value={selected} disabled>انتخاب ذخیره‌شده در دسترس نیست</option>}
          {choices.map(theme => <option key={theme.id} value={theme.id}>{theme.name}</option>)}
        </select>
      </label>
      <button type="button" className="btn btn-ghost" aria-expanded={opened} aria-controls={opened ? previewId : undefined} disabled={Boolean(disabledModule)}
        onClick={() => { setLoadState('loading'); setPreview(!preview) }}>
        {opened ? 'بستن پیش‌نمایش' : 'پیش‌نمایش'} {previewName}
      </button>
      {eligibleParent && <button ref={childControl} type="button" className="btn btn-ghost" aria-expanded={Boolean(formParent)} aria-controls={formParent ? childFormId : undefined} disabled={creatingChild}
        onClick={() => setChildParent(formParent ? '' : eligibleParent.id)}>
        {formParent ? 'بستن فرم قالب فرزند' : 'ساخت قالب فرزند'}
      </button>}
    </div>
    {parentName && <p className={styles.notice}>بر پایهٔ قالب <bdi>{parentName}</bdi></p>}
    {formParent && <div id={childFormId}>
      <SectionChildThemeForm key={formParent.id} target={target} parent={formParent} onPendingChange={setChildPending}
        onCreated={child => {
          setChildParent('')
          onChildCreated(target, child)
          requestAnimationFrame(() => themeSelect.current?.focus())
        }}
        onCancel={() => { setChildParent(''); childControl.current?.focus() }} />
    </div>}
    {selected !== saved && <p className={styles.notice} role="status">انتخاب تازه با «انتشار تغییرات» اعمال می‌شود.</p>}
    {disabledModule && <p className={styles.notice}>برای دیدن پیش‌نمایش، ماژول {disabledModule.name} را از بخش افزونه‌ها فعال کنید.</p>}
    {opened && <div id={previewId} className={styles.preview}>
      {loadState === 'loading' && <p className={styles.notice} role="status">در حال بارگذاری پیش‌نمایش…</p>}
      {loadState === 'error' && <p className={styles.notice} role="alert">{unavailable ?? 'پیش‌نمایش بخش در دسترس نیست.'}</p>}
      <iframe ref={frame} src={`${path}?preview=studio`} title={`پیش‌نمایش قالب ${name}`} inert={readOnlyPreview} sandbox="allow-scripts allow-same-origin"
        onLoad={() => {
          setLoadState(send() ? 'ready' : 'error')
        }} />
    </div>}
  </section>
}
