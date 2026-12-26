'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import CopyText from '@/components/software/CopyText'
import QueryLanguageMenu from '@/components/site/QueryLanguageMenu'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import type { CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import { orderLineDeliveryCopy } from '@/modules/store/domain/order-line-delivery-copy'
import type { PurchaseInfo } from '@/modules/store/domain/purchase-info'
import { virtualPurchasesCopy } from '@/modules/store/domain/virtual-purchases-copy'
import { PurchaseTermsAndGuides } from './PurchasePromise'
import s from './VirtualPurchases.module.css'

type Item = { id:number; line:number; orderId:number; productId:number|null; name:string; accountLabel?:string; variantName:string; image:string; quantity:number; mode:'PHYSICAL'|'FILES'|'CODES'|'MANUAL'; status:string; statusLabel:string; canAccess:boolean; deliveredAt:string|null; expiresAt:string|null; purchaseInfo:PurchaseInfo|null; createdAt:string; orderHref:string; supportHref:string; legacy?:boolean }
type Detail = { details:{items:{label:string;value:string;secret:boolean}[];note:string}|null; codes:string[]; files:{id:number;label:string;filename:string;sizeBytes:string;href:string}[] }
type Language = 'fa' | TranslationLocale
type Copy = ReturnType<typeof virtualPurchasesCopy>
const statuses = ['available', 'expired', 'revoked', 'pending'] as const
const modes = ['FILES', 'CODES', 'MANUAL'] as const

function SecretCopy({ value, label, secret, locale, copy, clipboard }: {
  value: string
  label: string
  secret: boolean
  locale: Language
  copy: Copy
  clipboard: Pick<ReturnType<typeof orderLineDeliveryCopy>, 'copy' | 'copied'>
}) {
  const [visible, setVisible] = useState(!secret)
  if (!visible) return <button type="button" className={s.quiet} onClick={() => setVisible(true)}>{copy.show} · <bdi>{label}</bdi></button>

  return <>
    <CopyText value={value} label={label} copy={locale === 'fa' ? undefined : {
      name: clipboard.copy + ' · ' + label, button: clipboard.copy, copied: clipboard.copied,
    }} />
    {secret && <button type="button" className={s.quiet} onClick={() => setVisible(false)}>{copy.hide}</button>}
  </>
}

function DeliveryDetails({ item, detail, copy, locale, termsCopy }: {
  item: Item; detail: Detail; copy: Copy; locale: Language; termsCopy?: CheckoutCopy
}) {
  const clipboard = orderLineDeliveryCopy(locale)
  return <>
    <div className={s.detailRows}>
      {detail.details?.items.map((row, index) => <div key={row.label + ':' + index}>
        <span dir="auto">{row.label}</span>
        <SecretCopy {...row} locale={locale} copy={copy} clipboard={clipboard} />
      </div>)}
    </div>
    {detail.codes?.map((code, index) => {
      const label = copy.codes + ' ' + (index + 1).toLocaleString(locale === 'fa' ? 'fa-IR' : locale)
      return <div key={index}><span>{label}</span>
        <SecretCopy value={code} label={label} secret locale={locale} copy={copy} clipboard={clipboard} />
      </div>
    })}
    {detail.files?.map(file => <a className={s.file} key={file.id} href={file.href}>
      <bdi>{file.label || file.filename}</bdi> · {copy.download}
    </a>)}
    {item.canAccess && item.purchaseInfo && <PurchaseTermsAndGuides info={item.purchaseInfo} purchasedPlan={item.variantName}
      isFa={locale === 'fa'} copy={termsCopy} />}
    {item.purchaseInfo?.instructions && <section><h3>{copy.guide}</h3><p dir="auto">{item.purchaseInfo.instructions}</p></section>}
    {detail.details?.note && <p dir="auto">{detail.details.note}</p>}
  </>
}

export default function VirtualPurchases({ locale = 'fa', languages = [], termsCopy }: {
  locale?: Language
  languages?: TranslationLocale[]
  termsCopy?: CheckoutCopy
}) {
  const copy = virtualPurchasesCopy(locale)
  const [q,setQ]=useState(''), [status,setStatus]=useState(''), [type,setType]=useState('')
  const [items,setItems]=useState<Item[]>([]), [cursor,setCursor]=useState(''), [nextCursor,setNextCursor]=useState<string|null>(null), [history,setHistory]=useState<string[]>([]), [busy,setBusy]=useState(true), [failed,setFailed]=useState(false)
  const [open,setOpen]=useState<number|null>(null), [detail,setDetail]=useState<Record<number,Detail>>({}), [detailError,setDetailError]=useState<Record<number,boolean>>({}), [detailBusy,setDetailBusy]=useState(false)
  const detailRequest=useRef<AbortController|null>(null)
  const listSequence=useRef(0)
  const load=useCallback(async(signal:AbortSignal)=>{ const sequence=++listSequence.current;setBusy(true);setFailed(false);try { const p=new URLSearchParams({q,status,type});if(cursor)p.set('cursor',cursor);const r=await fetch(`/api/me/store-purchases?${p}`,{cache:'no-store',signal});if(!r.ok)throw Error();const d=await r.json();if(!signal.aborted&&sequence===listSequence.current){setItems(d.items||[]);setNextCursor(d.nextCursor||null)} } catch(error) {if(!signal.aborted&&sequence===listSequence.current)setFailed(true)} finally {if(!signal.aborted&&sequence===listSequence.current)setBusy(false)} },[cursor,q,status,type])
  useEffect(()=>{const controller=new AbortController();const timer=setTimeout(()=>void load(controller.signal),180);return()=>{clearTimeout(timer);controller.abort()}},[load])
  useEffect(()=>()=>detailRequest.current?.abort(),[])
  function resetFilters(next:{q?:string;status?:string;type?:string}){detailRequest.current?.abort();listSequence.current++;setItems([]);setBusy(true);setCursor('');setHistory([]);setNextCursor(null);setOpen(null);setDetail({});setQ(next.q??q);setStatus(next.status??status);setType(next.type??type)}
  function moveCursor(next:string){detailRequest.current?.abort();listSequence.current++;setItems([]);setBusy(true);setOpen(null);setDetail({});setCursor(next)}
  async function toggle(item:Item){ if(open===item.id){detailRequest.current?.abort();setOpen(null);setDetail(old=>{const next={...old};delete next[item.id];return next});return}detailRequest.current?.abort();setOpen(item.id);if(item.legacy)return;const controller=new AbortController();detailRequest.current=controller;setDetailBusy(true);setDetail(old=>{const next={...old};delete next[item.id];return next});setDetailError(old=>({...old,[item.id]:false}));try{const r=await fetch(`/api/store/orders/${item.orderId}/lines/${item.id}`,{cache:'no-store',signal:controller.signal});if(!r.ok)throw Error();const d=await r.json();if(!controller.signal.aborted)setDetail(old=>({...old,[item.id]:d.line}))}catch{if(!controller.signal.aborted)setDetailError(old=>({...old,[item.id]:true}))}finally{if(!controller.signal.aborted)setDetailBusy(false)} }
  async function retry(item:Item){detailRequest.current?.abort();const controller=new AbortController();detailRequest.current=controller;setDetailBusy(true);setDetail(old=>{const next={...old};delete next[item.id];return next});setDetailError(old=>({...old,[item.id]:false}));try{const r=await fetch(`/api/store/orders/${item.orderId}/lines/${item.id}`,{cache:'no-store',signal:controller.signal});if(!r.ok)throw Error();const d=await r.json();if(!controller.signal.aborted)setDetail(old=>({...old,[item.id]:d.line}))}catch{if(!controller.signal.aborted)setDetailError(old=>({...old,[item.id]:true}))}finally{if(!controller.signal.aborted)setDetailBusy(false)}}
  const date = (value: string) => new Date(value).toLocaleDateString(locale === 'fa' ? 'fa-IR' : locale)
  const number = (value: number) => value.toLocaleString(locale === 'fa' ? 'fa-IR' : locale)
  const modesCopy = { FILES: copy.files, CODES: copy.codes, MANUAL: copy.manual }
  return <section className={s.root} lang={languageTag(locale)} dir={directionOfLanguage(locale)}>
    <header className={s.header}>
      <div><h1>{copy.title}</h1></div>
      <Link href={storeCheckoutLanguagePath('/dashboard/orders', locale)}>{copy.orders}</Link>
      <QueryLanguageMenu current={locale} languages={languages} />
    </header>
    <div className={s.filters}>
      <input type="search" value={q} placeholder={copy.search} aria-label={copy.search} onChange={event => resetFilters({ q: event.target.value.slice(0, 100) })} />
      <select aria-label={copy.status} value={status} onChange={event => resetFilters({ status: event.target.value })}>
        <option value="">{copy.status}</option>
        {statuses.map(key => <option key={key} value={key}>{copy[key]}</option>)}
      </select>
      <select aria-label={copy.type} value={type} onChange={event => resetFilters({ type: event.target.value })}>
        <option value="">{copy.type}</option>
        {modes.map(key => <option key={key} value={key}>{modesCopy[key]}</option>)}
      </select>
    </div>
    {failed ? <div role="alert" className={s.notice}>{copy.error} <button type="button" onClick={() => {
      const controller = new AbortController()
      void load(controller.signal)
    }}>{copy.retry}</button></div> : busy ? <p role="status" className={s.notice}>{copy.loading}</p> : items.length === 0 ?
      <p className={s.notice}>{copy.empty}</p> : <div className={s.list}>{items.map(item => {
        const orderHref = storeCheckoutLanguagePath(item.orderHref, locale)
        const openDetails = open === item.id
        const result = detail[item.id]
        const statusText = statuses.find(key => key === item.status)
        return <article key={item.id} className={s.item}>
          <div className={s.summary}>
            {item.image ? <img src={item.image} alt="" /> : <span className={s.art} aria-hidden="true">{item.mode === 'FILES' ? '↓' : item.mode === 'CODES' ? '#' : '◈'}</span>}
            <div className={s.main}>
              <strong><bdi>{item.name}</bdi>{item.variantName && <> · <bdi>{item.variantName}</bdi></>}{item.accountLabel && <> · <bdi>{item.accountLabel}</bdi></>}</strong>
              <span><bdi lang={statusText ? undefined : 'fa'}>{statusText ? copy[statusText] : item.statusLabel}</bdi> · {date(item.createdAt)}</span>
              <div className={s.meta}>
                {item.expiresAt && <span>{copy.expiry}: {date(item.expiresAt)}</span>}
                {item.deliveredAt && <span>{copy.delivered}: {date(item.deliveredAt)}</span>}
              </div>
            </div>
            {item.legacy ? <Link className={s.action} href={orderHref}>{copy.order} #{number(item.orderId)}</Link> :
              <button type="button" className={s.action} onClick={() => void toggle(item)} aria-expanded={openDetails}>
                <span aria-hidden="true">{openDetails ? '−' : '+'}</span> {copy.reveal}
              </button>}
          </div>
          {openDetails && <div className={s.details}>
            {detailBusy && !result ? <p role="status">{copy.loading}</p> :
              detailError[item.id] ? <p role="alert">{copy.error} <button type="button" onClick={() => void retry(item)}>{copy.retry}</button></p> :
                result ? <DeliveryDetails item={item} detail={result} copy={copy} locale={locale} termsCopy={termsCopy} /> : <p>{copy.noDetails}</p>}
            <footer>
              <Link href={orderHref}>{copy.order} #{number(item.orderId)}</Link>
              <Link href={storeCheckoutLanguagePath(item.supportHref, locale)}>{copy.support}</Link>
            </footer>
          </div>}
        </article>
      })}</div>}
    <nav className={s.pagination} aria-label={copy.pagination}>
      <button type="button" disabled={history.length === 0 || busy} onClick={() => {
        const previous = history.at(-1) || ''
        setHistory(stack => stack.slice(0, -1))
        moveCursor(previous)
      }}>{copy.prev}</button>
      <button type="button" disabled={!nextCursor || busy} onClick={() => {
        if (!nextCursor) return
        setHistory(stack => [...stack, cursor])
        moveCursor(nextCursor)
      }}>{copy.next}</button>
    </nav>
  </section>
}
