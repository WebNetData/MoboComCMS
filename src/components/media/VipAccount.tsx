'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { isLifetime } from '@/modules/membership/domain/plans'
import type { memberOverview } from '@/modules/membership/server/lifecycle'
import type { Locale } from '@/i18n/dictionaries'
import { membershipAccountPath, membershipEnglishError, membershipPlansPath } from '@/modules/membership/domain/presentation'

type Overview = Awaited<ReturnType<typeof memberOverview>>
const sourceLabels = {
  fa: new Map([['PURCHASE', 'خرید'], ['GIFT', 'هدیه'], ['ADMIN', 'از طرف مدیر']]),
  en: new Map([['PURCHASE', 'Purchase'], ['GIFT', 'Gift'], ['ADMIN', 'Granted by staff']]),
}

/** A member's own page: where they stand, renewal, cancelling and history. */
export default function VipAccount({ initial, giftCode = '', teamCode = '', origin = '', locale = 'fa' }: { initial: Overview; giftCode?: string; teamCode?: string; origin?: string; locale?: Locale }) {
  const fa = locale === 'fa'
  const L = (persian: string, english: string) => fa ? persian : english
  const loc = fa ? 'fa-IR' : 'en-US'
  const date = (value: Date | string) => new Date(value).toLocaleDateString(loc, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' })
  const [data, setData] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [planId, setPlanId] = useState(initial.account.renewPlanId || initial.plans[0]?.id || 0)
  const [leaving, setLeaving] = useState(false)
  const [reason, setReason] = useState('')
  const [code, setCode] = useState(giftCode)

  async function act(body: Record<string, unknown>, done: string) {
    setBusy(true); setMessage(null)
    const response = await fetch('/api/me/membership', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const result = await response?.json().catch(() => null)
    setBusy(false)
    if (response?.ok) { setData(result); setMessage({ ok: true, text: done }); setLeaving(false) }
    else setMessage({ ok: false, text: fa ? result?.error || 'انجام نشد؛ دوباره تلاش کنید' : membershipEnglishError(result?.code, 'That action could not be completed. Try again.') })
  }

  const active = !!data.endsAt
  const color = data.standing?.color || 'var(--vip-gold-2)'
  const left = data.endsAt ? Math.max(0, Math.ceil((new Date(data.endsAt).getTime() - Date.now()) / 86_400_000)) : 0

  return <div className="va">
    <section className="va-status" style={{ ['--tier' as string]: color }} aria-label={L('وضعیت اشتراک', 'Membership status')}>
      <div>
        <span className="va-label">{active ? L('سطح شما', 'Your tier') : L('وضعیت', 'Status')}</span>
        <h2>{active ? data.standing?.tierName || L('عضو ویژه', 'VIP member') : L('اشتراک فعالی ندارید', 'You do not have an active membership')}</h2>
        {data.endsAt && <p>{data.lifetime ? L('اشتراک مادام‌العمر', 'Lifetime membership') : <>{L('تا', 'Until')} {date(data.endsAt)}</>}</p>}
      </div>
      {active && !data.lifetime && <div className="va-days"><b>{left.toLocaleString(loc)}</b><span>{L('روز مانده', 'days left')}</span></div>}
      <div className="va-links"><Link href={membershipPlansPath(locale)} className="btn vip-btn">{active ? L('تمدید یا ارتقا', 'Renew or upgrade') : L('انتخاب پلن', 'Choose a plan')}</Link></div>
    </section>

    {data.pending > 0 && <p className="va-pending" role="status">{L('درخواست عضویت شما در انتظار تأیید تیم است.', 'Your membership is awaiting approval.')}</p>}
    {data.seatIn.length > 0 && <p className="va-pending">{L('گروه‌های اشتراک شما', 'Your membership groups')}{' · '}{data.seatIn.join(L('، ', ', '))}</p>}
    {message && <p role="status" className={message.ok ? 'va-done' : 'error-text'}>{message.text}</p>}

    {teamCode && <section className="va-card" aria-labelledby="va-join">
      <h3 id="va-join">{L('دعوت به گروه', 'Group invitation')}</h3>
      <p className="muted">{L('با پیوستن، از اشتراک این گروه استفاده می‌کنید و تا پایان اشتراک مالک گروه فعال می‌ماند.', 'Join to use this membership until the group owner’s plan ends.')}</p>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void act({ action: 'team-join', code: teamCode }, L('به گروه پیوستید', 'You joined the group.'))}>{L('پیوستن به گروه', 'Join group')}</button>
    </section>}

    <section className="va-card" aria-labelledby="va-gift">
      <h3 id="va-gift">{L('کد هدیه دارید؟', 'Redeem a gift')}</h3>
      <div className="va-row">
        <label className="vp-field"><span>{L('کد هدیه', 'Gift code')}</span><input className="input" dir="ltr" maxLength={40} value={code} onChange={(event) => setCode(event.target.value)} /></label>
        <button type="button" className="btn btn-primary" disabled={busy || !code.trim()} onClick={() => void act({ action: 'gift-redeem', code }, L('هدیه فعال شد', 'Gift redeemed.'))}>{L('فعال‌سازی', 'Redeem')}</button>
      </div>
    </section>

    {data.teams.map((team) => <section key={team.id} className="va-card" aria-label={`${L('گروه', 'Group')} ${team.name}`}>
      <h3>{L('گروه', 'Group')} {team.name}</h3>
      <p className="muted">{team.used.toLocaleString(loc)} {L('از', 'of')} {team.seats.toLocaleString(loc)} {L('صندلی استفاده شده است. صندلی‌ها تا پایان اشتراک شما فعال‌اند.', 'seats are in use. They remain active until your membership ends.')}</p>
      <label className="vp-field va-wide"><span>{L('لینک دعوت', 'Invitation link')}</span><input className="input" dir="ltr" readOnly value={origin + membershipAccountPath(locale, new URLSearchParams({ team: team.code }))} onFocus={(event) => event.target.select()} /></label>
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act({ action: 'team-rotate', teamId: team.id }, L('لینک تازه ساخته شد؛ لینک قبلی دیگر کار نمی‌کند', 'A new link replaced the previous one.'))}>{L('ساخت لینک تازه', 'Create a new link')}</button>
      {team.members.length > 0 && <ul className="va-people">{team.members.map((member) => <li key={member.userId}><span>{member.name}</span><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act({ action: 'team-remove', teamId: team.id, userId: member.userId }, L('صندلی آزاد شد', 'Seat released.'))}>{L('برداشتن', 'Remove')}</button></li>)}</ul>}
    </section>)}

    {data.gifts.length > 0 && <section className="va-card" aria-labelledby="va-gifts">
      <h3 id="va-gifts">{L('هدیه‌هایی که خریده‌اید', 'Gifts you bought')}</h3>
      <ul className="va-people">{data.gifts.map((gift) => <li key={gift.id}><span>{gift.plan}{gift.email ? ` · ${gift.email}` : ''}</span>{gift.claimed ? <span className="muted">{L('فعال شده', 'Redeemed')}</span> : <input className="input va-code" dir="ltr" readOnly aria-label={`${L('لینک هدیهٔ', 'Gift link for')} ${gift.plan}`} value={origin + membershipAccountPath(locale, new URLSearchParams({ gift: gift.code }))} onFocus={(event) => event.target.select()} />}</li>)}</ul>
    </section>}

    {active && !data.lifetime && <section className="va-card" aria-labelledby="va-renew">
      <h3 id="va-renew">{L('تمدید خودکار', 'Auto-renewal')}</h3>
      <p className="muted">{L('یک روز پیش از پایان اشتراک، مبلغ پلن از کیف پول شما برداشته می‌شود. اگر موجودی کافی نباشد به شما خبر می‌دهیم و چیزی از حساب شما کم نمی‌شود.', 'We charge your wallet one day before the membership ends. If your balance is too low, we let you know and leave it untouched.')}</p>
      {data.account.renewError && <p className="error-text" role="alert">{L(data.account.renewError, 'Auto-renewal did not complete. Check your wallet and renewal plan.')}</p>}
      {data.account.autoRenew
        ? <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act({ action: 'auto-renew', on: false }, L('تمدید خودکار خاموش شد', 'Auto-renewal is off.'))}>{L('خاموش کردن تمدید خودکار', 'Turn off auto-renewal')}</button>
        : <div className="va-row">
          {data.plans.length > 0 && <label className="vp-field"><span>{L('پلن تمدید', 'Renewal plan')}</span><select className="select" value={planId} onChange={(event) => setPlanId(Number(event.target.value))}>{data.plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name} · {plan.days.toLocaleString(loc)} {L('روز', 'days')}</option>)}</select></label>}
          <button type="button" className="btn btn-primary" disabled={busy || !planId} onClick={() => void act({ action: 'auto-renew', on: true, planId }, L('تمدید خودکار روشن شد', 'Auto-renewal is on.'))}>{L('روشن کردن تمدید خودکار', 'Turn on auto-renewal')}</button>
        </div>}
    </section>}

    {active && !data.lifetime && <section className="va-card" aria-labelledby="va-cancel">
      <h3 id="va-cancel">{L('لغو اشتراک', 'Cancel membership')}</h3>
      {data.account.cancelled
        ? <><p className="muted">{L('اشتراک شما تا پایان دوره فعال می‌ماند و تمدید نمی‌شود.', 'Your membership stays active through the end of this term and will expire then.')}</p><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act({ action: 'resume' }, L('اشتراک ادامه پیدا می‌کند', 'Cancellation withdrawn.'))}>{L('منصرف شدم', 'Undo cancellation')}</button></>
        : leaving
          ? <div className="va-leave">
            <label className="vp-field"><span>{L('دلیل لغو (اختیاری)', 'Reason for cancelling (optional)')}</span><input className="input" maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
            <div className="va-row"><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act({ action: 'cancel', reason }, L('لغو ثبت شد؛ تا پایان دوره دسترسی دارید', 'Cancelled. You still have access through the end of this term.'))}>{L('تأیید لغو', 'Confirm cancellation')}</button><button type="button" className="btn btn-ghost" onClick={() => setLeaving(false)}>{L('بازگشت', 'Go back')}</button></div>
          </div>
          : <><p className="muted">{L('با لغو، تا پایان دورهٔ پرداخت‌شده دسترسی دارید و چیزی پس گرفته نمی‌شود.', 'You keep access through the end of the term you paid for.')}</p><button type="button" className="btn btn-ghost" onClick={() => setLeaving(true)}>{L('لغو اشتراک', 'Cancel membership')}</button></>}
    </section>}

    {data.history.length > 0 && <section className="va-card" aria-labelledby="va-history">
      <h3 id="va-history">{L('تاریخچه', 'Membership history')}</h3>
      <div className="va-scroll" tabIndex={0} role="region" aria-labelledby="va-history"><table className="va-table">
        <thead><tr><th scope="col">{L('پلن', 'Plan')}</th><th scope="col">{L('نوع', 'Type')}</th><th scope="col">{L('از', 'From')}</th><th scope="col">{L('تا', 'Until')}</th><th scope="col">{L('فاکتور', 'Invoice')}</th></tr></thead>
        <tbody>{data.history.map((row) => <tr key={row.id} className={row.revoked ? 'is-off' : ''}>
          <td>{row.plan}{row.revoked && <small> {L('(لغوشده)', '(Revoked)')}</small>}</td>
          <td>{row.kind === 'TRIAL' ? L('آزمایشی', 'Trial') : sourceLabels[locale].get(row.source) || row.source}</td>
          <td>{date(row.startsAt)}</td>
          <td>{isLifetime(row.endsAt) ? L('مادام‌العمر', 'Lifetime') : date(row.endsAt)}</td>
          <td>{row.invoice ? <Link href={`/invoice/${encodeURIComponent(row.invoice)}`}>{L('مشاهده', 'View')}</Link> : '—'}</td>
        </tr>)}</tbody>
      </table></div>
    </section>}
  </div>
}
