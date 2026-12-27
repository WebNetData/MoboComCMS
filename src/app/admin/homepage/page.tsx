'use client'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useRouter } from '@/platform/routing/navigation'
import { atDestination, PAGE_DESTINATIONS, type PageDestination } from '@/modules/site/domain/page-destinations'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import type { ThemeTemplateMeta } from '@/modules/site/domain/theme-templates'
import styles from './homepage.module.css'

type Preset = { id: string; name: string; description: string; module: string; sections: number }
type State = { destinations: { id: string; enabled: boolean }[]; revision: string; templates: ThemeTemplateMeta[]; selectedId: string | null; presets: Preset[]; modules: Record<string, boolean>; createdId?: string }
const endpoint = '/api/admin/homepage'
const icons: Record<string, string> = { hosting: 'server', journal: 'book', store: 'bag', music: 'music', cinema: 'film', software: 'download', games: 'gamepad' }

export default function HomepageSettings() {
  return <Suspense fallback={<p role="status">در حال دریافت طرح‌ها…</p>}><DestinationPage /></Suspense>
}

function DestinationPage() {
  const id = useSearchParams().get('destination') ?? 'home'
  const destination = PAGE_DESTINATIONS.find(d => d.id === id)
  return destination ? <DefaultDesign key={id} target={destination} /> : <Link href="/admin/homepage">مقصد نامعتبر است. بازگشت به طرح صفحهٔ اول</Link>
}

async function request(url: string, method: string, body?: object, signal?: AbortSignal) {
  const response = await fetch(url, { method, signal, cache: 'no-store', headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}) })
  const value = await response.json()
  if (!response.ok) throw new Error(value.error || 'درخواست انجام نشد')
  return value
}

function DefaultDesign({ target }: { target: PageDestination }) {
  const router = useRouter()
  const [data, setData] = useState<State | null>(null), [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(''), [failed, setFailed] = useState(false)
  const [name, setName] = useState(''), [filter, setFilter] = useState('')
  const running = useRef(false), owned = useRef<HTMLElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    void request(endpoint, 'GET', undefined, controller.signal).then(setData).catch(e => {
      if (!controller.signal.aborted) { setFailed(true); setNotice(e.message) }
    })
    return () => controller.abort()
  }, [])
  async function action(key: string, method: 'GET' | 'PUT' | 'POST', body?: object) {
    if (running.current) return
    running.current = true
    setBusy(key)
    setFailed(false)
    setNotice('')
    try {
      const custom = key === 'blank' || key.startsWith('copy-')
      const result = await request(custom ? '/api/admin/theme-templates' : endpoint, method, body)
      const value: State = custom ? { ...await request(endpoint, 'GET'), createdId: result.template.id } : result
      setData(value)
      if (method === 'POST') {
        setFilter('')
        setName('')
        setNotice('پیش‌نویس ساخته شد. آن را ویرایش و ذخیره کنید و پیش از انتشار، پیش‌نمایش را ببینید.')
      } else setNotice(method === 'PUT' ? `طرح پیش‌فرض «${target.name}» تغییر کرد. نسخهٔ قبلی محفوظ است.` : 'فهرست تازه شد')
      if (method !== 'GET') requestAnimationFrame(() => owned.current?.focus())
    } catch (e) {
      setFailed(true)
      setNotice(e instanceof Error ? e.message : 'عملیات انجام نشد')
      requestAnimationFrame(() => owned.current?.focus())
    } finally { running.current = false; setBusy('') }
  }
  function publish(template: ThemeTemplateMeta | null) {
    if (!data || !window.confirm(`«${template?.name || 'طرح اصلی'}» برای بازدیدکنندگان «${target.name}» نمایش داده شود؟`)) return
    void action(template?.id || 'default', 'PUT', { destination: target.id, revision: data.revision, templateId: template?.id ?? null })
  }
  const access = data?.destinations.find(d => d.id === target.id)
  const selected = data?.templates.find(t => t.status === 'published' && atDestination(t, target) && (!target.frame || t.placement.frame))
  const fallback = !!selected?.solution && data?.modules[selected.solution] === false
  const presets = [...(data?.presets || [])].sort((a,b) => Number(target.modules.includes(b.module)) - Number(target.modules.includes(a.module)))
  const designs = (data?.templates || []).filter(t => t.name.toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a,b) => Number(b.id === data?.createdId) - Number(a.id === data?.createdId) || b.updatedAt.localeCompare(a.updatedAt))
  const native = target.id === 'home' ? 'صفحه‌ساز خانه / طرح اصلی سایت' : 'طرح اصلی ' + target.name
  return <div className={`xm-page ${styles.page}`} dir="rtl">
    <header className="tb-hero">
      <div><Link href="/admin/design-studio" className="tb-eyebrow">استودیوی طراحی</Link>
        <h1>طرح {target.name}</h1>
        <p>{target.frame ? 'بلوک «محتوای اصلی همین بخش» را یک‌بار در جای دلخواه بگذارید. بدون این بلوک، ابزار اصلی پس از طرح شما نمایش داده می‌شود. صفحه‌های فیلترشده تغییر نمی‌کنند.' : 'برای هر بخش یک طرح مستقل انتخاب کنید. تا وقتی آن را منتشر نکنید، بازدیدکننده همان طرح قبلی را می‌بیند.'}</p>
      </div>
      <div className={styles.actions}><Link className="btn btn-ghost" href={target.href} target="_blank" rel="noreferrer">مشاهدهٔ {target.name}</Link>
        <Link className="btn btn-ghost" href="/admin/theme-builder">قالب‌ها و شرط‌های نمایش</Link></div>
    </header>
    {!data && !notice && <p role="status">در حال دریافت طرح‌ها…</p>}
    {!data && notice && <p role="alert">{notice}</p>}
    {data && <label className={styles.field}>مقصد طراحی
      <select className="input" disabled={!!busy} value={target.id} onChange={event => router.push('/admin/homepage?destination=' + event.target.value)}>
        {!access && <option value={target.id} disabled>{target.name}</option>}
        {[false, true].map(frame => <optgroup key={String(frame)} label={frame ? 'چیدمان با محتوای اصلی' : 'تمام صفحه'}>
          {PAGE_DESTINATIONS.filter(d => !!d.frame === frame && data.destinations.some(a => a.id === d.id)).map(d =>
            <option key={d.id} value={d.id}>{d.name} · {'\u2066' + d.href + '\u2069'}</option>)}
        </optgroup>)}
      </select>
    </label>}
    {data && !access && <p role="alert">برای انتخاب طرح این مقصد، دسترسی مدیریت آن بخش لازم است.</p>}
    {data && access && <>
      <section className={`card ${styles.current}`} aria-labelledby="hp-current">
        <div><span className="badge">پیش‌فرض {target.name}</span><h2 id="hp-current">{selected?.name || native}</h2>
          {!access.enabled ? <p role="status">این بخش غیرفعال یا در حال نگهداری است. می‌توانید پیش‌نویس آماده کنید.</p>
            : fallback ? <p role="status">ماژول این قالب در دسترس نیست. فعلاً طرح اصلی نمایش داده می‌شود.</p>
              : <p>برای امتحان کردن تغییرات، روی یک نسخهٔ جدا کار کنید. بازگشت به طرح اصلی هیچ نسخه‌ای را حذف نمی‌کند.</p>}
        </div>
        <div className={styles.actions}>
          {selected ? <button className="btn btn-primary" type="button" disabled={!!busy} onClick={() => void action('copy-' + selected.id, 'POST', { action: 'duplicate', id: selected.id })}>ساخت کپی برای ویرایش</button>
            : target.id === 'home' && <Link className="btn btn-ghost" href="/admin/builder/home">ویرایش صفحه‌ساز خانه</Link>}
          {selected && <button className="btn btn-ghost" type="button" disabled={!!busy} onClick={() => publish(null)}>بازگشت به طرح اصلی</button>}
        </div>
      </section>
      <form className={styles.start} onSubmit={event => { event.preventDefault(); void action('blank', 'POST', { type: 'page', name: name.trim() || 'طرح جدید ' + target.name }) }}>
        <label className={styles.field}>نام طرح جدید<input className="input" placeholder={'طرح جدید ' + target.name} value={name} onChange={event => setName(event.target.value)} maxLength={80}/></label>
        <button className="btn btn-primary" type="submit" disabled={!!busy}>ساخت صفحهٔ خالی</button>
        <a className="btn btn-ghost" href="#hp-library">شروع با طرح آماده</a>
      </form>
      <section ref={owned} tabIndex={-1} aria-labelledby="hp-owned" className={styles.owned}>
        <h2 id="hp-owned">نسخه‌های شما</h2>
        {notice && <p className={`xm-notice${failed ? ' is-error' : ''}`} role={failed ? 'alert' : 'status'}>{notice}</p>}
        <div className={styles.actions}>
          <input type="search" aria-label="جست‌وجوی طرح‌ها" className="input" placeholder="جست‌وجوی طرح‌ها" value={filter} onChange={e => setFilter(e.target.value)}/>
          <button className="btn btn-ghost" type="button" disabled={!!busy} onClick={() => void action('refresh', 'GET')}>تازه‌کردن فهرست</button>
        </div>
        <div className={styles.grid}>{designs.map(template => {
          const active = template.id === selected?.id
          const elsewhere = template.placement.kind !== 'none' && !atDestination(template, target)
          return <article className={`card ${styles.card}`} key={template.id} data-created={data.createdId === template.id || undefined}>
            <div><span className="badge">{active ? 'پیش‌فرض فعلی' : elsewhere ? 'دارای جایگاه دیگر' : template.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}</span>
              <h3>{template.name}</h3><small>{new Date(template.updatedAt).toLocaleDateString('fa-IR')}</small></div>
            <div className={styles.actions}>
              {!elsewhere && <Link className="btn btn-ghost" href={`/admin/builder/${template.id}`} target="_blank" rel="noreferrer">{active ? 'ویرایش مستقیم طرح فعال' : 'ویرایش'}</Link>}
              <Link className="btn btn-ghost" href={`/admin/builder/preview/${template.id}`} target="_blank" rel="noreferrer">پیش‌نمایش</Link>
            </div>
            {elsewhere ? <button className="btn btn-ghost" type="button" disabled={!!busy} onClick={() => void action('copy-' + template.id, 'POST', { action: 'duplicate', id: template.id })}>کپی برای {target.name}</button>
              : !active && <button className="btn btn-primary" type="button" disabled={!!busy || !access.enabled || (!!template.solution && !data.modules[template.solution])} onClick={() => publish(template)}>انتشار و انتخاب برای {target.name}</button>}
          </article>
        })}</div>
        {!designs.length && <p className="muted">{filter ? 'طرح موردنظر پیدا نشد.' : 'هنوز طرحی نساخته‌اید. با صفحهٔ خالی یا یکی از طرح‌های زیر شروع کنید.'}</p>}
      </section>
      <section aria-labelledby="hp-library"><h2 id="hp-library">طرح‌های تخصصی</h2><p className="muted">ابتدا یک نسخهٔ پیش‌نویس بسازید؛ متن، ترتیب، رنگ و افکت‌ها را ویرایش کنید و پس از پیش‌نمایش، آن را برای مقصد دلخواه انتخاب کنید.</p><div className={styles.grid}>{presets.map(p => <article className={`card ${styles.card}`} key={p.id}>
        <div className={styles.preview} data-kind={p.module} aria-hidden="true"><Icon name={icons[p.module]} size={36} /><div className={styles.lines}><i /><i /><i /></div><div className={styles.tiles}><i /><i /><i /><i /></div></div><div><span className="badge">{p.sections.toLocaleString('fa-IR')} بخش قابل ویرایش</span><h3>{p.name}</h3><p>{p.description}</p></div>{!data.modules[p.module] && <p className="muted">ماژول این بخش خاموش است؛ می‌توانید طرح بسازید، اما برای نمایش باید بخش را از مدیریت افزونه‌ها فعال کنید.</p>}<button className="btn btn-primary" type="button" disabled={!!busy} onClick={() => void action(p.id, 'POST', { presetId: p.id })}>{busy === p.id ? 'در حال ساخت…' : `ساخت نسخهٔ ${p.name}`}</button>
      </article>)}</div></section>
    </>}
    <div className={styles.actions}><Link href="/admin/branding">هویت سایت</Link><Link href="/admin/studio">تنظیم منو و ظاهر</Link></div>
  </div>
}
