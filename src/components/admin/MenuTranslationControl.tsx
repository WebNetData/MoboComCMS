'use client'

import { useEffect, useRef, useState } from 'react'
import {
  applyMenuTranslations, menuTranslationBasis, menuTranslationCandidates, sameMenuTranslationResult, verifiedMenuTranslations,
  type AutomaticMenuTranslation, type MenuTranslationCoverage, type MenuTranslationResult, type MenuTranslationTarget,
} from '@/modules/navigation/domain/menu-translation'
import type { SiteLink } from '@/modules/site/config/types'
import styles from './MenuTreeEditor.module.css'

const endpoint = '/api/admin/menu-translation'
const number = new Intl.NumberFormat('fa-IR')
const percent = new Intl.NumberFormat('fa-IR', { style: 'percent', maximumFractionDigits: 1 })

function MenuCoverage({ scope, locale }: MenuTranslationTarget) {
  const pending = useRef<AbortController | null>(null)
  const [report, setReport] = useState<MenuTranslationCoverage | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => () => pending.current?.abort(), [])

  async function read() {
    if (pending.current) return
    const request = new AbortController()
    pending.current = request
    setBusy(true)
    setError(false)
    setReport(null)
    try {
      const query = new URLSearchParams({ scope, locale, view: 'coverage' })
      const response = await fetch(endpoint + '?' + query, { cache: 'no-store', signal: request.signal })
      if (!response.ok) throw Error()
      const result: MenuTranslationCoverage = await response.json()
      if (!request.signal.aborted) setReport(result)
    } catch {
      if (!request.signal.aborted) setError(true)
    } finally {
      pending.current = null
      if (!request.signal.aborted) setBusy(false)
    }
  }

  const total = report ? report.current + report.missing + report.stale : 0
  return <div>
    <button type="button" className="sh-btn sh-btn-ghost" disabled={busy} onClick={() => void read()}>
      بررسی پوشش ترجمهٔ منوی ذخیره‌شده
    </button>
    <p role="status">{busy ? 'در حال بررسی منوی ذخیره‌شده…' : report && (total
      ? `${percent.format(report.current / total)} پوشش · ${number.format(report.current)} ترجمه‌شده · ${number.format(report.missing)} بدون ترجمه · ${number.format(report.stale)} نیازمند بازبینی`
      : 'متن فعالی برای بررسی در این منو وجود ندارد.')}</p>
    {error && <p role="alert">گزارش پوشش دریافت نشد. دوباره تلاش کنید.</p>}
  </div>
}

const statusText = {
  idle: 'در هر نوبت تا ۱۰ فیلد خالی یا ترجمهٔ خودکار نیازمند به‌روزرسانی بررسی می‌شود.',
  queued: 'درخواست در صف است. می‌توانید صفحه را ببندید.',
  running: 'ترجمه در حال انجام است.',
  changed: 'منوی منتشرشده تغییر کرده است. دوباره درخواست کنید.',
  failed: 'پیش‌نویس ترجمه آماده نشد. وضعیت سرویس رایگان را بررسی کنید یا دوباره درخواست دهید.',
  ready: 'پیش‌نویس آمادهٔ بازبینی است.',
} satisfies Record<MenuTranslationResult['state'], string>

function pending(state: MenuTranslationResult['state']) {
  return state === 'queued' || state === 'running'
}

type Props = MenuTranslationTarget & { value: SiteLink[]; onChange: (links: SiteLink[]) => void }

export default function MenuTranslationControl({ scope, locale, value, onChange }: Props) {
  const [result, setResult] = useState<MenuTranslationResult>({ state: 'idle' })
  const [request, setRequest] = useState(0)
  const [loading, setLoading] = useState(false)
  const [automatic, setAutomatic] = useState<AutomaticMenuTranslation>()
  const [notice, setNotice] = useState('')
  const [checked, setChecked] = useState<{
    links: SiteLink[]
    result: MenuTranslationResult
    draft: SiteLink[] | null
    updates: number
  }>()

  useEffect(() => {
    if (result.state !== 'ready') return
    let active = true
    async function prepare() {
      const candidates = await menuTranslationCandidates(value, { scope, locale })
      const translations = result.state === 'ready' && result.basis === await menuTranslationBasis(candidates)
        ? verifiedMenuTranslations(candidates, result.translations) : null
      const draft = translations ? await applyMenuTranslations(value, locale, candidates, translations) : null
      return { links: value, result, draft, updates: candidates.filter(candidate => candidate.previous !== undefined).length }
    }
    void prepare().then(prepared => {
      if (active) setChecked(prepared)
    }).catch(() => { if (active) setChecked({ links: value, result, draft: null, updates: 0 }) })
    return () => { active = false }
  }, [value, scope, locale, result])

  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams({ scope, locale })
    let timer: ReturnType<typeof setTimeout> | undefined
    async function refresh() {
      if (document.visibilityState !== 'visible') {
        timer = setTimeout(refresh, 30_000)
        return
      }
      try {
        const response = await fetch(`${endpoint}?${query}`, { cache: 'no-store', signal: controller.signal })
        if (!response.ok) throw Error()
        const next: MenuTranslationResult & { automatic?: AutomaticMenuTranslation } = await response.json()
        if (controller.signal.aborted) return
        setResult(previous => sameMenuTranslationResult(previous, next) ? previous : next)
        setAutomatic(next.automatic)
        if (pending(next.state)) timer = setTimeout(refresh, 8000)
        else if (next.automatic === 'mine') timer = setTimeout(refresh, 30_000)
      } catch { if (!controller.signal.aborted) setResult({ state: 'failed' }) }
    }
    void refresh()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [scope, locale, request])

  async function runAction(method: 'POST' | 'PATCH') {
    setLoading(true)
    setNotice('')
    try {
      const enabled = automatic === 'off'
      const response = await fetch(endpoint, {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, locale, ...(method === 'PATCH' ? { automatic: enabled } : {}) }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setNotice(body?.error || 'درخواست ترجمه انجام نشد.')
        return
      }
      if (method === 'PATCH') {
        const next: { automatic: AutomaticMenuTranslation } = await response.json()
        setAutomatic(next.automatic)
        setNotice(enabled ? 'ترجمهٔ خودکار برای این منو و زبان فعال شد.' : 'ترجمهٔ خودکار برای این منو و زبان خاموش شد.')
      } else {
        const next: MenuTranslationResult = await response.json()
        if (next.state === 'idle') setNotice('در نسخهٔ منتشرشده فیلدی برای ترجمه یا به‌روزرسانی پیدا نشد.')
        setResult(next)
      }
      setRequest(previous => previous + 1)
    } catch { setNotice('ارتباط با صف ترجمه برقرار نشد.') }
    finally { setLoading(false) }
  }

  const current = checked?.links === value && checked.result === result ? checked : undefined
  function apply() {
    if (!current?.draft) return
    onChange(current.draft)
    setNotice('ترجمه به ویرایش‌های فعلی اضافه شد. آن را بازبینی و سپس از همین صفحه منتشر کنید.')
  }

  return <div className={styles.translationDraft}>
    <MenuCoverage key={scope + ':' + locale} scope={scope} locale={locale} />
    <div className={styles.actions}>
      <button type="button" className="sh-btn sh-btn-ghost" disabled={loading || pending(result.state)} onClick={() => void runAction('POST')}>
        دریافت پیش‌نویس ترجمه
      </button>
      {automatic && <button type="button" role="switch" aria-checked={automatic !== 'off'} className="sh-btn sh-btn-ghost"
        disabled={loading} onClick={() => void runAction('PATCH')}>پیش‌نویس خودکار این منو</button>}
      {current?.draft && <button type="button" className="sh-btn" onClick={apply}>افزودن ترجمه به ویرایش‌ها</button>}
    </div>
    {automatic === 'another' && <p className="sh-muted">پیش‌نویس خودکار در حساب مدیری که آن را فعال کرده آماده می‌شود.</p>}
    <p role="status" className="sh-muted">
      {notice || (result.state === 'ready' && current && !current.draft
        ? 'این پیش‌نویس با ویرایش فعلی منو مطابقت ندارد. ابتدا ویرایش‌های فعلی را ذخیره کنید.'
        : current?.updates ? 'پیش‌نویس به‌روزرسانی ترجمهٔ قبلی آمادهٔ بازبینی است.' : statusText[result.state])}
    </p>
  </div>
}
