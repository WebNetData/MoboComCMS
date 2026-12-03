'use client'

import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import type { StoreFollowupContext } from '@/modules/store/domain/followup-links'
import styles from './LinkedStoreFollowup.module.css'

export default function LinkedStoreFollowup({ linked, context }: { linked?: boolean; context?: StoreFollowupContext | null }) {
  const { locale } = useI18n()
  if (!linked) return null
  const fa = locale === 'fa'
  return <aside className={styles.banner} aria-label={fa ? 'پیگیری متصل شده' : 'Linked follow-up'}>
    <strong>{fa ? 'ادامهٔ پیگیری در گفت‌وگوی اصلی سفارش' : 'Continue in the main order conversation'}</strong>
    <p>{fa ? 'این درخواست به گفت‌وگوی اصلی همان سفارش متصل شده است. پیام‌ها و فایل‌های قبلی اینجا حفظ شده‌اند؛ پیام جدید را در گفت‌وگوی اصلی ارسال کنید.' : 'This request is linked to the same order’s main conversation. Its original messages and files remain here; send new messages in the main conversation.'}</p>
    {context ? <Link className="btn btn-secondary" href={context.href}>{fa ? 'رفتن به گفت‌وگوی اصلی سفارش' : 'Open the main order conversation'}</Link> : <p>{fa ? 'گفت‌وگوی اصلی در این نما در دسترس نیست؛ از سفارش مربوط یا کارشناس مسئول پیگیری کنید.' : 'The main conversation is unavailable in this view. Continue through the related order or its assigned specialist.'}</p>}
  </aside>
}
