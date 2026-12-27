'use client'

import Link from '@/components/AppLink'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { usePathname, useRouter } from '@/platform/routing/navigation'
import { useI18n } from '@/i18n/LocaleProvider'
import Icon from '@/components/site/Icon'
import { inboxCategories, isInboxCategory, type InboxCategory } from '@/modules/notifications/domain/inbox-categories'
import { inboxInterfaceCopy } from '@/modules/notifications/domain/inbox-interface-copy'
import { englishNoticeText } from '@/modules/notifications/domain/policy'
import { supportNoticeCopy } from '@/modules/notifications/domain/support-notice-copy'
import { cloudNoticeCopy } from '@/modules/notifications/domain/cloud-notice-copy'
import { cloudResourceNoticeCopy } from '@/modules/notifications/domain/cloud-resource-notice-copy'
import { nameserverNoticeCopy } from '@/modules/notifications/domain/cloud-nameserver-notice-copy'
import { dnsRecordNoticeCopy } from '@/modules/notifications/domain/dns-record-notice-copy'
import { domainOrderNoticeCopy } from '@/modules/notifications/domain/domain-order-notice-copy'
import { domainRenewalNoticeCopy } from '@/modules/notifications/domain/domain-renewal-notice-copy'
import { domainTransferNoticeCopy } from '@/modules/notifications/domain/domain-transfer-notice-copy'
import { storeNoticeCopy } from '@/modules/notifications/domain/store-notice-copy'
import { shipmentNoticeCopy } from '@/modules/notifications/domain/shipment-notice-copy'
import { localizedCartReminder } from '@/modules/notifications/domain/cart-reminder-copy'
import { communityNoticeCopy } from '@/modules/notifications/domain/community-notice-copy'
import { journalNoticeCopy } from '@/modules/notifications/domain/journal-notice-copy'
import { followedNoticeCopy } from '@/modules/notifications/domain/followed-notice-copy'
import { formSubmissionNoticeCopy } from '@/modules/notifications/domain/form-submission-notice-copy'
import { forumPostNoticeCopy } from '@/modules/notifications/domain/forum-post-notice-copy'
import { reviewApprovalNoticeCopy } from '@/modules/notifications/domain/review-approval-notice-copy'
import { trashDecisionNoticeCopy } from '@/modules/notifications/domain/trash-decision-notice-copy'
import { entitlementNoticeCopy } from '@/modules/notifications/domain/entitlement-notice-copy'
import { storeTransactionNoticeCopy } from '@/modules/notifications/domain/store-transaction-notice-copy'
import { storeStatusNoticeCopy } from '@/modules/notifications/domain/store-status-notice-copy'
import { storeFulfillmentNoticeCopy } from '@/modules/notifications/domain/store-fulfillment-notice-copy'
import { storeWorkflowNoticeCopy } from '@/modules/notifications/domain/store-workflow-notice-copy'
import { invoiceNoticeCopy } from '@/modules/notifications/domain/invoice-notice-copy'
import { hostingRenewalNoticeCopy } from '@/modules/notifications/domain/hosting-renewal-notice-copy'
import { releaseNoticeCopy } from '@/modules/notifications/domain/release-notice-copy'
import { directionOfLanguage, languageName, languageTag } from '@/i18n/language-direction'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'

type Notice = { id: number; kind: string; dedupeKey?: string; titleEn: string; titleFa: string; bodyEn: string; bodyFa: string; href: string; readAt: string | null; createdAt: string }

export default function NotificationCenter({ viewLanguage, noticeLanguages }: {
  viewLanguage?: 'fa' | TranslationLocale | null
  noticeLanguages?: Exclude<TranslationLocale, 'en'>[]
}) {
  const { locale } = useI18n()
  const pathname = usePathname()
  const router = useRouter()
  const categoryId = useId()
  const selectedLanguage = viewLanguage ?? locale
  const interfaceCopy = inboxInterfaceCopy(selectedLanguage)
  const lang = languageTag(selectedLanguage)
  const formatLocale = selectedLanguage === 'fa' ? 'fa-IR' : selectedLanguage === 'en' ? 'en-US' : lang
  const fa = selectedLanguage !== 'en'
  const additionalLanguage = isTranslationLocale(selectedLanguage) && selectedLanguage !== 'en' ? selectedLanguage : null
  const destination = (href: string) => pathname.startsWith('/miniapp') ? href.replace(/^\/dashboard\/tickets\//, '/miniapp/support/').replace(/^\/dashboard\/subscriptions\//, '/miniapp/subscriptions/') : href
  const [rows, setRows] = useState<Notice[]>([])
  const [unread, setUnread] = useState(0)
  const [categoryUnread, setCategoryUnread] = useState(0)
  const [cursor, setCursor] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [category, setCategory] = useState<InboxCategory | ''>('')
  const [marking, setMarking] = useState(false)
  const requestSeq = useRef(0)
  const markingRequest = useRef(false)
  const visibleUnread = category ? categoryUnread : unread

  const load = useCallback(async (before?: number) => {
    const seq = ++requestSeq.current
    setLoading(true); setError(false)
    if (!before) { setRows([]); setCursor(null) }
    try {
      const query = new URLSearchParams()
      if (before) query.set('before', String(before))
      if (filter === 'unread') query.set('unread', '1')
      if (category) query.set('category', category)
      const response = await fetch(`/api/inbox${query.size ? `?${query}` : ''}`, { cache: 'no-store' })
      if (!response.ok) throw new Error('inbox unavailable')
      const data = await response.json()
      if (seq !== requestSeq.current) return
      setRows(previous => before ? [...previous, ...(data.notifications || [])] : data.notifications || [])
      setCursor(data.nextCursor || null)
      setUnread(data.unread || 0)
      setCategoryUnread(data.categoryUnread ?? 0)
    } catch { if (seq === requestSeq.current) setError(true) }
    finally { if (seq === requestSeq.current) setLoading(false) }
  }, [filter, category])
  useEffect(() => { void load() }, [load])

  function selectFilter(value: 'all' | 'unread') {
    if (value === filter) return
    requestSeq.current++
    setLoading(true)
    setFilter(value)
  }

  function selectCategory(value: string) {
    if (value === category) return
    requestSeq.current++
    setLoading(true)
    setCategory(isInboxCategory(value) ? value : '')
  }

  async function mark(id?: number) {
    if (markingRequest.current || loading) return
    markingRequest.current = true
    setMarking(true)
    setError(false)
    try {
      const body = { ...(id ? { id } : { all: true }), ...(category ? { category } : {}) }
      const response = await fetch('/api/inbox', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!response.ok) throw new Error('inbox update failed')
      const data = await response.json()
      const readAt = new Date().toISOString()
      setRows(previous => filter === 'unread'
        ? previous.filter(row => id && row.id !== id)
        : previous.map(row => !id || row.id === id ? { ...row, readAt: row.readAt || readAt } : row))
      setUnread(data.unread)
      const remaining = category ? data.categoryUnread : data.unread
      if (category) setCategoryUnread(remaining)
      if (filter === 'unread' && remaining === 0) setCursor(null)
      window.dispatchEvent(new Event('mobocom:inbox-updated'))
    } catch {
      setError(true)
    } finally {
      markingRequest.current = false
      setMarking(false)
    }
  }

  return <div className="dash-page np-page nc-page" lang={lang} dir={directionOfLanguage(lang)}>
    <header className="nc-header">
      <span className="np-header-icon"><Icon name="bell" size={24} /></span>
      <div className="nc-header-copy"><h1>{interfaceCopy.heading}</h1><p>{interfaceCopy.description}</p></div>
      <Link href="/dashboard/notifications/preferences" className="btn btn-ghost nc-settings"><Icon name="sliders" size={17} />{interfaceCopy.preferences}</Link>
    </header>

    <section className="nc-panel" aria-label={interfaceCopy.list}>
      <div className="nc-toolbar">
        {viewLanguage !== undefined && !noticeLanguages?.length && <Link className="btn btn-ghost btn-sm"
          href={`/dashboard/notifications?lang=${fa ? 'en' : 'fa'}`} lang={fa ? 'en' : 'fa'}>
          {fa ? 'Read in English' : 'نمایش فارسی'}
        </Link>}
        {!!noticeLanguages?.length && <label className="nc-category">
          <span>{interfaceCopy.language}</span>
          <select value={selectedLanguage} onChange={event => {
            router.push(`/dashboard/notifications?lang=${encodeURIComponent(event.target.value)}`)
          }}>
            <option value="fa" lang="fa">فارسی</option>
            <option value="en" lang="en">English</option>
            {noticeLanguages.map(language => <option value={language} lang={language} key={language}>{languageName(language)}</option>)}
          </select>
        </label>}
        <div className="nc-tabs" role="group" aria-label={interfaceCopy.view}>
          <button type="button" disabled={marking} className={filter === 'all' ? 'is-active' : ''} aria-pressed={filter === 'all'} onClick={() => selectFilter('all')}>{interfaceCopy.all}</button>
          <button type="button" disabled={marking} className={filter === 'unread' ? 'is-active' : ''} aria-pressed={filter === 'unread'} onClick={() => selectFilter('unread')}>{interfaceCopy.unread}{!loading && visibleUnread > 0 && <span className="nc-count">{visibleUnread.toLocaleString(formatLocale)}</span>}</button>
        </div>
        <div className="nc-category">
          <label htmlFor={categoryId}>{interfaceCopy.category}</label>
          <select id={categoryId} value={category} disabled={marking} onChange={event => selectCategory(event.target.value)}>
            <option value="">{interfaceCopy.allCategories}</option>
            {inboxCategories.map(key => <option key={key} value={key}>{interfaceCopy[key]}</option>)}
          </select>
        </div>
        {!loading && visibleUnread > 0 && <button type="button" className="btn btn-ghost btn-sm nc-mark-all" disabled={marking} onClick={() => mark()}><Icon name="check" size={16} />{category ? interfaceCopy.markCategory : interfaceCopy.markAll}</button>}
      </div>

      {error && <div className="np-alert nc-error" role="alert"><span>{interfaceCopy.failed}</span><button className="btn btn-ghost btn-sm" onClick={() => load()}>{interfaceCopy.retry}</button></div>}
      {loading && rows.length === 0 && <div className="np-loading" role="status" aria-label={interfaceCopy.loading}>{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div>}
      {!loading && rows.length === 0 && !error && !cursor && <div className="nc-empty"><span className="nc-empty-icon"><Icon name={filter === 'unread' ? 'check' : 'bell'} size={26} /></span><strong>{filter === 'unread' ? interfaceCopy.noUnread : interfaceCopy.empty}</strong></div>}

      <div className="nc-list">{rows.map(row => {
        const cartCopy = isTranslationLocale(selectedLanguage) ? localizedCartReminder(row, selectedLanguage) : undefined
        const communityCopy = isTranslationLocale(selectedLanguage) ? communityNoticeCopy(row, selectedLanguage) : undefined
        const journalCopy = additionalLanguage ? journalNoticeCopy(row, additionalLanguage) : undefined
        const followedCopy = additionalLanguage ? followedNoticeCopy(row, additionalLanguage) : undefined
        const formCopy = additionalLanguage ? formSubmissionNoticeCopy(row, additionalLanguage) : undefined
        const forumCopy = additionalLanguage ? forumPostNoticeCopy(row, additionalLanguage) : undefined
        const reviewCopy = additionalLanguage ? reviewApprovalNoticeCopy(row, additionalLanguage) : undefined
        const trashCopy = additionalLanguage ? trashDecisionNoticeCopy(row, additionalLanguage) : undefined
        const entitlementCopy = isTranslationLocale(selectedLanguage) ? entitlementNoticeCopy(row, selectedLanguage) : undefined
        const transactionCopy = isTranslationLocale(selectedLanguage)
          ? invoiceNoticeCopy(row, selectedLanguage) ?? storeStatusNoticeCopy(row, selectedLanguage) ?? storeWorkflowNoticeCopy(row, selectedLanguage) ?? storeFulfillmentNoticeCopy(row, selectedLanguage) ?? storeTransactionNoticeCopy(row, selectedLanguage)
          : undefined
        const renewalCopy = isTranslationLocale(selectedLanguage) ? hostingRenewalNoticeCopy(row, selectedLanguage) : undefined
        const nameserverCopy = isTranslationLocale(selectedLanguage) ? nameserverNoticeCopy(row, selectedLanguage) : undefined
        const dnsRecordCopy = isTranslationLocale(selectedLanguage) ? dnsRecordNoticeCopy(row, selectedLanguage) : undefined
        const domainCopy = isTranslationLocale(selectedLanguage)
          ? domainOrderNoticeCopy(row, selectedLanguage) ?? domainRenewalNoticeCopy(row, selectedLanguage) : undefined
        const copyWithNote = dnsRecordCopy ?? domainCopy
        const transferCopy = selectedLanguage === 'fa' || isTranslationLocale(selectedLanguage)
          ? domainTransferNoticeCopy(row, selectedLanguage) : undefined
        const updaterCopy = isTranslationLocale(selectedLanguage) ? releaseNoticeCopy(row, selectedLanguage) : undefined
        const fixedTitleCopy = cartCopy ?? communityCopy ?? journalCopy ?? followedCopy ?? formCopy ?? forumCopy ?? reviewCopy ?? trashCopy ?? entitlementCopy ?? transactionCopy ?? renewalCopy ?? updaterCopy
        const translated = copyWithNote ?? transferCopy ?? fixedTitleCopy ?? nameserverCopy ?? (additionalLanguage ? supportNoticeCopy(row, additionalLanguage) ?? cloudNoticeCopy(row, additionalLanguage) ?? cloudResourceNoticeCopy(row, additionalLanguage) ?? storeNoticeCopy(row, additionalLanguage) ?? shipmentNoticeCopy(row, additionalLanguage) : undefined)
        const englishTitle = fa ? undefined : englishNoticeText(row.titleFa, row.titleEn)
        const englishBody = fa ? undefined : englishNoticeText(row.bodyFa, row.bodyEn)
        const body = translated?.body ?? englishBody ?? row.bodyFa
        const note = copyWithNote?.note ?? (transactionCopy && 'note' in transactionCopy && typeof transactionCopy.note === 'string' ? transactionCopy.note : undefined)
        return <article key={row.id} className={`card nc-item ${row.readAt ? '' : 'is-unread'}`}>
        <span className="nc-item-icon"><Icon name="bell" size={17} /></span>
        <div className="nc-item-copy">
          <div className="nc-item-title">
            {!row.readAt && <span className="nc-unread-dot" role="img" aria-label={interfaceCopy.unread} />}
            <Link href={destination(row.href)} onClick={() => { if (!row.readAt) void mark(row.id) }}>
              <bdi lang={translated?.lang ?? (englishTitle ? 'en' : 'fa')}>{translated?.title ?? englishTitle ?? row.titleFa}</bdi>
            </Link>
          </div>
          {(body || note) && <p dir="auto" lang={copyWithNote?.lang ?? fixedTitleCopy?.bodyLang ?? translated?.lang ?? (englishBody ? 'en' : 'fa')}>
            {body}{note && <>{body && ' · '}<bdi dir="auto" lang="" className="nc-notice-note">{note}</bdi></>}
          </p>}
          <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString(formatLocale)}</time>
        </div>
        {!row.readAt && <button type="button" className="btn btn-ghost btn-sm nc-mark-one" disabled={loading || marking} onClick={() => mark(row.id)}>{interfaceCopy.markOne}</button>}
        </article>
      })}</div>
      {cursor && <button type="button" className="btn btn-ghost nc-more" disabled={loading || marking} onClick={() => load(cursor)}>{interfaceCopy.more}</button>}
    </section>
  </div>
}
