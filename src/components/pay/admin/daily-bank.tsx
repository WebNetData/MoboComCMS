import { useState } from 'react'
import { discrepancyKinds } from '@/modules/billing/domain/pay-reconciliation-day'
import { api } from '../client'
import s from '../Pay.module.css'
import { discrepancyEndpoint, type DiscrepancySelection } from './discrepancy-cases'
import Link from '@/components/AppLink'
import type { DailyBankComparison, DailyBankEntry, DailyBankKind } from '@/modules/billing/domain/pay-reconciliation-day'
import { jalaliDayLabel } from '@/shared/time/jalali'
import { money } from '../client'
import layout from '../WorkspaceContent.module.css'
import styles from './DailyBankOperations.module.css'

const root = '/admin/mobocom-pay'
const categories: { kind: DailyBankKind; title: string; detail: string }[] = [
  { kind: 'AMOUNT_MISMATCH', title: 'مغایرت مبلغ', detail: 'مبلغ مدرک بانکی مرتبط با مبلغ ثبت‌شده برابر نیست.' },
  { kind: 'BANK_ATTESTED', title: 'مدرک بانکی بدون تطبیق نهایی', detail: 'بانک این پرداخت را معرفی کرده و مبلغ برابر است. مدرک هنوز به‌عنوان تطبیق نهایی ثبت نشده است.' },
  { kind: 'NO_EVIDENCE', title: 'پرداخت بدون مدرک بانکی', detail: 'پرداخت کارت‌به‌کارت تأیید شده و هنوز مدرک بانکی به آن متصل نیست.' },
  { kind: 'UNLINKED_BANK', title: 'واریز بانک بدون تطبیق', detail: 'واریز در دفتر بانک ثبت شده و هنوز به پرداختی تطبیق نخورده است.' },
  { kind: 'UNLINKED_SMS', title: 'پیامک واریز بدون تطبیق', detail: 'پیامکِ منبع بانکی ثبت شده و برای تأیید وصول به‌تنهایی کافی نیست.' },
  { kind: 'BANK_MATCHED', title: 'تطبیق با رویداد بانک', detail: 'مدرک متصل و مبلغ ثبت‌شده برابرند.' },
  { kind: 'SMS_MATCHED', title: 'تطبیق با پیامک بانکی', detail: 'پیامک در مسیر تطبیق به پرداخت متصل شده است.' },
  { kind: 'DATE_SHIFT', title: 'اختلاف روز واریز و تأیید', detail: 'مبلغ برابر است و مدرک واریز یا پیامک در روز دیگری ثبت شده است.' },
  { kind: 'BANK_ACTIVITY', title: 'جمع دفتر بانک در این روز', detail: 'همهٔ واریزهای ثبت‌شده در دفتر بانک، با زمان اصلی واریز. موارد بدون تطبیق هم در این جمع هستند.' },
]

const clock = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'short' })
const count = (value: number) => value.toLocaleString('fa-IR')

function Entry({ item, track }: { item: DailyBankEntry; track?: () => void }) {
  return <li className={styles.entry}>
    <div>
      {item.paymentId ? <Link href={root + '/payments?payment=' + encodeURIComponent(item.paymentId)}>سفارش <bdi>{item.order}</bdi></Link> : <strong>{item.bank}</strong>}
      <span>{item.invoice && <>فاکتور <bdi>{item.invoice}</bdi> · </>}{item.paymentId && <> {item.bank} · </>}<time dateTime={item.at}>{clock.format(new Date(item.at))}</time></span>
    </div>
    <div>
      {item.expected !== null && <span>ثبت‌شده <bdi>{money(item.expected)}</bdi></span>}
      {item.observed !== null && <span>{item.source === 'SMS' ? 'پیامک' : 'بانک'} <bdi>{money(item.observed)}</bdi></span>}
      {item.evidenceAt && <span>زمان مدرک <time dateTime={item.evidenceAt}>{clock.format(new Date(item.evidenceAt))}</time></span>}
      {item.reference && <span>شماره پیگیری <bdi>{item.reference}</bdi></span>}
    </div>
    {track && <button type="button" className={s.secondary} onClick={track}>پیگیری مغایرت</button>}
  </li>
}

function IssueEntries({ data, kind, title, onTrack }: {
  data: DailyBankComparison; kind: DailyBankKind; title: string; onTrack?: (selection: DiscrepancySelection) => void
}) {
  const [page, setPage] = useState<{ entries: DailyBankEntry[]; count: number; offset: number }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const group = data.groups[kind]
  const { entries, count: total, offset } = page ?? { entries: group?.entries ?? [], count: group?.count ?? 0, offset: 0 }
  const trackingKind = discrepancyKinds.find(item => item === kind)
  async function move(next: number) {
    setBusy(true)
    setError('')
    try {
      const { group: updated } = await api<{ group: { entries: DailyBankEntry[]; count: number } | null }>(
        discrepancyEndpoint + '?' + new URLSearchParams({ day: data.day, kind, offset: String(next) }),
      )
      setPage({ entries: updated?.entries ?? [], count: updated?.count ?? 0, offset: next })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'دریافت ادامهٔ مغایرت‌ها ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }
  return <>
    <ul className={styles.entries}>{entries.map(item => <Entry key={item.id} item={item} track={onTrack && trackingKind ? () => onTrack({ kind: trackingKind, day: data.day, entry: item, title }) : undefined} />)}</ul>
    {(total > entries.length || offset > 0) && <p className={styles.muted}>{count(entries.length)} مورد از {count(total)} مورد · صفحهٔ {count(Math.floor(offset / 15) + 1)}</p>}
    {onTrack && trackingKind && (total > 15 || offset > 0) && <div className={s.actions}>
      <button type="button" className={s.secondary} disabled={busy || offset === 0} onClick={() => void move(Math.max(0, offset - 15))}>موارد قبلی</button>
      <button type="button" className={s.secondary} disabled={busy || offset + 15 >= total} onClick={() => void move(offset + 15)}>موارد بعدی</button>
    </div>}
    {error && <p role="alert" className={styles.muted}>{error}</p>}
  </>
}

export default function DailyBank({ data, snapshot = false, onTrack }: { data: DailyBankComparison; snapshot?: boolean; onTrack?: (selection: DiscrepancySelection) => void }) {
  const active = categories.filter(item => data.groups[item.kind]?.count)
  const quiet = categories.filter(item => !data.groups[item.kind]?.count)
  return <section className={`${layout.panel} ${styles.panel}`} aria-label={snapshot ? 'تطبیق بانکی نسخهٔ ثبت‌شده' : 'تطبیق بانکی روزانه'}>
    <div className={layout.sectionHead}><div>
      <h3>{snapshot ? 'تطبیق بانکی نسخهٔ ثبت‌شده' : 'تطبیق بانکی روزانه'}</h3>
      <p>{jalaliDayLabel(data.day)} · تهران</p>
    </div></div>
    {!snapshot && <p className={styles.muted}>پرداخت با زمان تأیید، واریز بانک با زمان واریز و پیامک با زمان دریافت در روز محاسبه می‌شوند. گزارش از شواهد ثبت‌شده در موبوکام پی استفاده می‌کند.</p>}
    {active.length === 0 && <p className={styles.empty}>پرداخت کارت‌به‌کارت تأییدشده یا واریز بدون تطبیق برای این روز ثبت نشده است.</p>}
    {active.length > 0 && <div className={styles.grid}>{active.map(({ kind, title, detail }) => {
      const group = data.groups[kind]
      const examples = group?.entries ?? []
      return <article key={kind} className={styles.category} data-issue={Boolean(examples.length)}>
        <div className={styles.metric}><strong>{count(group?.count ?? 0)}</strong><h4>{title}</h4></div>
        <p className={styles.muted}>{detail}</p>
        {group && <p className={styles.amounts}>
          {group.expected !== '0' && <span>ثبت‌شده <bdi>{money(group.expected)}</bdi></span>}
          {group.observed !== '0' && <span>مدرک واریز <bdi>{money(group.observed)}</bdi></span>}
        </p>}
        {examples.length > 0 && <details><summary aria-label={'مشاهدهٔ موارد ' + title}>مشاهدهٔ موارد</summary>
          <IssueEntries data={data} kind={kind} title={title} onTrack={snapshot ? undefined : onTrack} />
          {kind === 'UNLINKED_BANK' && <Link href={root + '/bank-events'}>دفتر رویدادهای بانکی</Link>}
          {kind === 'UNLINKED_SMS' && <Link href={root + '/reconciliation'}>میز مغایرت‌ها</Link>}
        </details>}
      </article>
    })}</div>}
    {active.length > 0 && quiet.length > 0 && <details className={styles.quiet}>
      <summary>شاخص‌های بدون مورد</summary>
      <ul>{quiet.map(item => <li key={item.kind}>{item.title}</li>)}</ul>
    </details>}
  </section>
}
