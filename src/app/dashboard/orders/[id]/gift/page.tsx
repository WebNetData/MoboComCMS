import '../../../../account-orders.css'
import './receipt.css'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { getViewer } from '@/modules/membership/server/membership'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { giftReceipt } from '@/modules/store/server/gift-receipt'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import { activePaymentResultLocale } from '@/modules/billing/server/payment-result-languages'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import { physicalGiftCopy, physicalGiftReceiptCopy } from '@/modules/store/domain/physical-gift-copy'
import PrintButton from '@/components/PrintButton'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'رسید هدیه', robots: { index: false, follow: false } }

export default async function GiftReceiptPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ locale?: string | string[] }>
}) {
  if (!await isStoreEnabled()) notFound()
  const { id: raw } = await params
  const id = Number(raw)
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647) notFound()
  const [viewer, languageParam] = await Promise.all([getViewer(), searchParams])
  const locale = await activePaymentResultLocale(languageParam.locale) ?? 'fa'
  if (!viewer.userId) redirect(`/login?next=${encodeURIComponent(storeCheckoutLanguagePath(`/dashboard/orders/${id}/gift`, locale))}`)
  const receipt = await giftReceipt(viewer.userId, id)
  if (!receipt) notFound()
  const copy = physicalGiftReceiptCopy(locale)
  const gift = physicalGiftCopy(locale)
  const language = languageTag(locale)
  const numberLanguage = locale === 'fa' ? 'fa-IR' : language
  return <article className="sx-my sx-my-detail gift-receipt" lang={language} dir={directionOfLanguage(language)}>
    <header className="sx-my-head"><div><h1>{copy.title}</h1><p>{locale === 'fa' ? 'سفارش ' : '#'}{receipt.id.toLocaleString(numberLanguage)}</p></div><PrintButton label={copy.print} /></header>
    <section className="sx-my-card"><h2>{gift.recipient} <bdi lang="">{receipt.gift.recipient}</bdi></h2>{receipt.gift.message && <p dir="auto" lang="" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{receipt.gift.message}</p>}</section>
    <section className="sx-my-card"><h2>{copy.items}</h2><ul>{receipt.lines.map((line, index) => <li key={index}><bdi lang="">{line.name}</bdi>{line.variantName && <> · <bdi lang="">{line.variantName}</bdi></>} · {line.quantity.toLocaleString(numberLanguage)}{locale === 'fa' && ' عدد'}</li>)}</ul></section>
  </article>
}
