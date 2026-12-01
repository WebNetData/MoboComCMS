import Link from '@/components/AppLink'
import d from './AdminSettings.module.css'

type Bank = { id: number; bankName: string; cardNumber?: string; active: boolean; collectionUse: string }
type Source = { bankAccountId: number; active: boolean; verified: boolean; template: unknown; format: string | null }

export default function SmsAccountConnections({ banks, sources, savedAccountIds, savedPolicyEnabled, truncated }: {
  banks: Bank[]; sources: Source[]; savedAccountIds: number[]; savedPolicyEnabled: boolean; truncated: boolean
}) {
  const selectedIds = new Set(savedAccountIds)
  return <section className={d.connectionSummary} aria-labelledby="sms-account-connections-title">
    <h3 id="sms-account-connections-title">حساب‌ها و اتصال پیامک ذخیره‌شده</h3>
    <p>سیاست مشترک مبلغ یکتا: <strong>{savedPolicyEnabled ? 'فعال' : 'غیرفعال'}</strong>. وضعیت زیر از تنظیمات ذخیره‌شده است؛ تغییرهای ذخیره‌نشدهٔ فرم بالا در آن حساب نمی‌شوند.</p>
    {!banks.length && <p>ابتدا <Link href="/admin/bank-accounts">حساب مقصد را ثبت کنید</Link>، سپس برای همان حساب منبع بسازید.</p>}
    <ul className={d.connectionList}>
      {banks.map(bank => {
        const linked = sources.filter(source => source.bankAccountId === bank.id)
        const configured = linked.some(source => source.active && source.verified && source.template && source.format)
        return <li key={bank.id}>
          <div><strong>{bank.bankName}</strong><span>{bank.cardNumber ? <>کارت …<bdi>{bank.cardNumber.slice(-4)}</bdi> · </> : null}کد داخلی <bdi>{bank.id}</bdi> · {bank.collectionUse === 'MOBOCOM_PAY' ? 'اختصاصی' : 'عمومی'}</span></div>
          <dl><div><dt>دریافت جدید</dt><dd>{bank.active ? 'حساب فعال' : 'حساب غیرفعال'}</dd></div>
            <div><dt>فهرست مشترک</dt><dd>{selectedIds.has(bank.id) ? 'انتخاب شده' : 'انتخاب نشده؛ مقصد ثابت درگاه را جدا بررسی کنید'}</dd></div>
            <div><dt>پیکربندی پیامک</dt><dd>{configured ? 'منبع فعال و بررسی‌شده ثبت شده' : truncated ? 'فهرست کامل نیست؛ منابع همین حساب را باز کنید' : linked.length ? 'منبع ثبت شده؛ فعال‌سازی یا بررسی قالب کامل نیست' : 'منبع ثبت نشده'}</dd></div></dl>
          <Link href={`/admin/mobocom-pay/settings?bankAccountId=${bank.id}#pay-sms-sources`}>منابع همین حساب</Link>
        </li>
      })}
    </ul>
    <p>ثبت منبع به معنی اتصال موفق گوشی یا آمادگی همهٔ درگاه‌ها نیست. پس از آزمون قالب و بدنهٔ درخواست، <Link href="/admin/mobocom-pay/operations">آخرین دریافت و نتیجهٔ مالی را در پایش بانکی</Link> بررسی کنید.</p>
  </section>
}
