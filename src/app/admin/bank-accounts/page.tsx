'use client'
import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import Link from '@/components/AppLink'
import { useCallback, useEffect, useState } from 'react'
import styles from './bank-accounts.module.css'
import BankReplacement from '@/components/pay/admin/bank-replacement'
import SettingsImpact from '@/components/pay/admin/settings-impact'
import ReceivingSetupGuide from '@/components/pay/admin/receiving-setup-guide'

type CollectionUse = 'GENERAL' | 'MOBOCOM_PAY'
type Account = { id: number; bankName: string; holderName: string; cardNumber: string; sheba: string; accountNumber: string; note: string; active: boolean; sortOrder: number; approvedCount: number; approvedMinor: string; collectionUse?: CollectionUse; updatedAt: string }
type ArchivedAccount = Pick<Account, 'id' | 'bankName' | 'holderName'> & { suffix: string }
const EMPTY = { id: 0, revision: '', bankName: '', holderName: '', cardNumber: '', sheba: '', accountNumber: '', note: '', active: true, sortOrder: 0, collectionUse: 'GENERAL' as CollectionUse, originalUse: 'GENERAL' as CollectionUse, dedicatedConfirmed: false }
const card = (value: string) => value.replace(/(\d{4})(?=\d)/g, '$1 ')
const archivedAnchor = 'archived-bank-accounts'

/** Bank accounts customers pay into with card-to-card / bank transfer. */
export default function BankAccountsPage() {
  const payEnabled = useModuleEnabled('mobocom-pay')
  const [canDrain, setCanDrain] = useState(false)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [archivedAccounts, setArchivedAccounts] = useState<ArchivedAccount[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const purposeChanged = form.collectionUse !== form.originalUse
  const enteringDedicated = form.collectionUse === 'MOBOCOM_PAY' && (!form.id || purposeChanged)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean; code?: string } | null>(null)
  const editing = accounts.find(account => account.id === form.id)
  const identityEdited = editing && (editing.cardNumber !== form.cardNumber || editing.sheba !== form.sheba || editing.accountNumber !== form.accountNumber)
  const canCorrect = canDrain && editing && identityEdited && !purposeChanged &&
    (editing.collectionUse === 'MOBOCOM_PAY' || message?.code === 'PAY_BANK_ACCOUNT_IDENTITY_LOCKED')

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/bank-accounts', { cache: 'no-store' }).catch(() => null)
    const data = await response?.json().catch(() => null)
    if (response?.ok && data) {
      setAccounts(data.accounts)
      setCanDrain(data.canDrain === true)
      setArchivedAccounts(data.archivedAccounts ?? [])
    }
    else setMessage({ text: data?.error || 'دریافت اطلاعات ناموفق بود', error: true })
  }, [])
  useEffect(() => { void load() }, [load])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const correction = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'correction'
    if (correction && (!canCorrect || !window.confirm('حساب قبلی بایگانی و حساب اصلاح‌شده به‌صورت غیرفعال افزوده شود؟ پرداخت‌ها و رسیدهای قبلی در پروندهٔ حساب بایگانی‌شده می‌مانند.'))) return
    setBusy(true); setMessage(null)
    const { collectionUse, originalUse, dedicatedConfirmed, revision, ...fields } = form
    const payload = correction ? { ...fields, replaceIdentity: true, revision }
      : form.id && originalUse === collectionUse ? fields : { ...fields, collectionUse, ...(enteringDedicated && dedicatedConfirmed ? { dedicatedConfirmed: true } : {}) }
    const response = await fetch('/api/admin/bank-accounts', { method: form.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setBusy(false)
    if (!response?.ok) {
      setMessage({ text: data?.error || 'ذخیره نشد', error: true, code: data?.code })
      return
    }
    if (correction) setShowArchived(true)
    const text = correction ? 'حساب اصلاح‌شده به‌صورت غیرفعال ثبت شد. حساب قبلی در بایگانی است. برای دریافت جدید، حساب تازه و اتصال پیامک آن را در تنظیمات درگاه انتخاب کنید.'
      : form.id ? 'حساب به‌روز شد' : 'حساب اضافه شد'
    setMessage({ text, error: false })
    setForm(EMPTY)
    void load()
  }

  async function restore(account: ArchivedAccount) {
    if (busy || !window.confirm(`حساب بانک ${account.bankName} به‌صورت غیرفعال به فهرست برگردد؟`)) return
    setBusy(true)
    setMessage(null)
    try {
      const response = await fetch('/api/admin/bank-accounts', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: account.id, restore: true }) })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        setMessage({ text: data?.error || 'بازگردانی حساب انجام نشد.', error: true })
        return
      }
      await load()
      setMessage({ text: 'حساب به فهرست برگشت. برای استفاده دوباره، آن را از بخش ویرایش فعال کنید.', error: false })
    } catch {
      setMessage({ text: 'ارتباط برقرار نشد. فهرست حساب‌ها را به‌روز کنید.', error: true })
    } finally { setBusy(false) }
  }

  async function remove(account: Pick<Account, 'id' | 'bankName' | 'holderName'>, mode: 'legacy' | 'archive' | 'permanent') {
    if (busy) return
    const action = mode === 'archive' ? 'بایگانی' : mode === 'permanent' ? 'برای همیشه حذف' : 'از فهرست دریافت حذف'
    const detail = mode === 'archive' ? '\nدریافت جدید و اتصال پیامک این حساب غیرفعال می‌شود. سوابق و رسیدها در پروندهٔ حساب باقی می‌مانند.' : ''
    if (!window.confirm(`حساب بانک ${account.bankName} (${account.holderName}) ${action} شود؟${detail}`)) return
    setBusy(true); setMessage(null)
    try {
      const response = await fetch(`/api/admin/bank-accounts?id=${account.id}${mode === 'legacy' ? '' : '&mode=' + mode}`, { method: 'DELETE' })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        setMessage({ text: data?.error || 'حذف حساب انجام نشد', error: true })
        return
      }
      if (form.id === account.id) setForm(EMPTY)
      await load()
      if (data?.archived) setShowArchived(true)
      const outcome = data?.archived ? 'حساب از فهرست دریافت حذف شد و سوابق آن در بایگانی ماند.'
        : data?.deactivated ? 'حساب غیرفعال شد و سوابق آن حفظ شد.' : 'حساب حذف شد.'
      const followup = data?.pendingWork ? ' رسیدهای این حساب را از بخش رسیدها پیگیری کنید.' : ''
      const routing = data?.pinnedTerminals ? ' کارت مقصد پایانه‌های وابسته را در موبوکام پی تغییر دهید.' : ''
      const text = outcome + followup + routing
      setMessage({ text, error: false })
    } catch {
      setMessage({ text: 'ارتباط برقرار نشد. وضعیت حساب را پس از بازخوانی فهرست بررسی کنید.', error: true })
    } finally {
      setBusy(false)
    }
  }

  return <div className="xm-page" dir="rtl">
    <header className="tb-hero"><div><span className="tb-eyebrow">دریافت بانکی</span><h1>حساب‌های مقصد دریافت</h1><p>مشخصات بانکی را اینجا ثبت کنید. انتخاب حساب برای پرداخت و تنظیم تأیید خودکار در مراحل بعد انجام می‌شود.</p></div></header>
    <ReceivingSetupGuide current="account" payEnabled={payEnabled} />
    {message && !message.error && <div className="xm-notice" role="status">{message.text}</div>}
    <form id="bank-account-editor" className="card seo-form" onSubmit={save}>
      <h2 className="seo-wide">{form.id ? 'ویرایش مشخصات حساب' : 'ثبت حساب مقصد'}</h2>
      <label className="studio-field seo-wide"><span>کاربرد حساب</span><select className="input" aria-describedby="bank-purpose-help" value={form.collectionUse} onChange={(e) => setForm({ ...form, collectionUse: e.target.value as CollectionUse, dedicatedConfirmed: false })}><option value="GENERAL">عمومی؛ دریافت دستی و پرداخت پذیرندگان</option><option value="MOBOCOM_PAY">اختصاصی؛ دریافت خودکار موبوکام‌پی</option></select></label>
      <div id="bank-purpose-help" className={`seo-wide ${styles.purposeHelp}`}>
        <strong>{form.collectionUse === 'GENERAL' ? 'حساب عمومی' : 'حساب اختصاصی موبوکام‌پی'}</strong>
        <p>{form.collectionUse === 'GENERAL'
          ? 'در پرداخت دستی قابل نمایش است. برای پرداخت پذیرندگان موبوکام‌پی هم می‌توان آن را به درگاه و منبع پیامک متصل کرد؛ انتخاب «عمومی» تأیید خودکار را فعال نمی‌کند.'
          : 'از فهرست پرداخت دستی کنار گذاشته می‌شود و برای دریافت خودکار به درگاه و منبع پیامک معتبر نیاز دارد. برای تأیید پیامکی فاکتورهای عادی سایت، حساب اختصاصی انتخاب کنید.'}</p>
        <p>نوع کاربرد را بر اساس محل استفاده انتخاب کنید. فعال‌سازی پیامک در مرحلهٔ «اتصال پیامک و آزمون» انجام می‌شود.</p>
      </div>
      {form.id > 0 && purposeChanged && form.collectionUse === 'GENERAL' && <p className="muted seo-wide">پس از ذخیره، اگر حساب فعال باشد، برای پرداخت دستی به مشتری نمایش داده می‌شود.</p>}
      {form.collectionUse === 'MOBOCOM_PAY' && <p className="muted seo-wide">این حساب در روش‌های پرداخت دستی به مشتری نمایش داده نمی‌شود.</p>}
      {enteringDedicated && <label className="studio-switch seo-wide"><input type="checkbox" required checked={form.dedicatedConfirmed} onChange={(e) => setForm({ ...form, dedicatedConfirmed: e.target.checked })} />این حساب بانکی فقط برای درگاه موبوکام استفاده می‌شود و در روش‌های دستی در اختیار مشتری نیست.</label>}
      <label className="studio-field"><span>شماره کارت</span><input className="input" dir="ltr" inputMode="numeric" value={form.cardNumber} onChange={(e) => setForm({ ...form, cardNumber: e.target.value })} placeholder="6037 9900 0000 0000" /></label>
      <label className="studio-field"><span>شماره شبا</span><input className="input" dir="ltr" value={form.sheba} onChange={(e) => setForm({ ...form, sheba: e.target.value })} placeholder="IR00 0000 0000 0000 0000 0000 00" /></label>
      <label className="studio-field"><span>نام صاحب حساب</span><input className="input" value={form.holderName} onChange={(e) => setForm({ ...form, holderName: e.target.value })} required minLength={3} /></label>
      <label className="studio-field"><span>نام بانک (خالی = تشخیص خودکار از کارت/شبا)</span><input className="input" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} placeholder="ملت" /></label>
      <label className="studio-field">
        <span>شماره حساب {form.collectionUse === 'MOBOCOM_PAY' ? '' : '(اختیاری)'}</span>
        <input className="input" dir="ltr" inputMode="numeric" required={form.collectionUse === 'MOBOCOM_PAY'}
          aria-describedby={form.collectionUse === 'MOBOCOM_PAY' ? 'pay-bank-number-hint' : undefined}
          value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} />
        {form.collectionUse === 'MOBOCOM_PAY' && <small className="muted" id="pay-bank-number-hint">شمارهٔ اعلام‌شدهٔ بانک را با ۵ تا ۳۰ رقم وارد کنید. صفرهای اول را نگه دارید.</small>}
      </label>
      <label className="studio-field"><span>ترتیب نمایش</span><input className="input" type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} /></label>
      <label className="studio-field seo-wide"><span>توضیح برای مشتری (اختیاری)</span><input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={300} placeholder="مثلاً: واریز پایا حداکثر تا پایان روز کاری بعد تأیید می‌شود" /></label>
      <label className="studio-switch seo-wide"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />حساب برای دریافت‌های جدید فعال باشد</label>
      <p className="muted seo-wide">نمایش به مشتری به کاربرد حساب و تنظیمات درگاه و پایانه بستگی دارد. فعال بودن حساب، اتصال پیامک یا تأیید خودکار را تضمین نمی‌کند.</p>
      {form.id > 0 && purposeChanged && <div className="seo-wide"><SettingsImpact url={'/api/admin/bank-accounts?' + new URLSearchParams({ impact: String(form.id), purpose: form.collectionUse })} /></div>}
      {message?.error && <div className="xm-notice is-error seo-wide" role="alert">{message.text}</div>}
      {canCorrect && <p className="muted seo-wide">اصلاح شناسهٔ بانکی، یک حساب غیرفعال با شماره‌های جدید ثبت می‌کند. سپس می‌توانید اتصال پیامک و مسیر دریافت را برای حساب تازه تنظیم کنید.</p>}
      <div className="seo-actions seo-wide">
        <button type="submit" className="btn btn-primary" disabled={busy}>{form.id ? 'ذخیرهٔ تغییرات' : 'افزودن حساب'}</button>
        {canCorrect && <button type="submit" value="correction" className="btn btn-ghost" disabled={busy}>ثبت نسخهٔ اصلاح‌شده</button>}
        {form.id > 0 && <button type="button" className="btn btn-ghost" onClick={() => setForm(EMPTY)}>انصراف</button>}
      </div>
    </form>
    <div className="table-wrap card"><table className="table"><caption className={styles.caption}>حساب‌های ثبت‌شده؛ برای تنظیم پیامک هر حساب از «اتصال پیامک» استفاده کنید</caption><thead><tr><th>بانک و کاربرد</th><th>صاحب حساب</th><th>کارت / شبا</th><th>رسید تأییدشده</th><th>دریافت جدید</th><th>مدیریت</th></tr></thead><tbody>
      {accounts.map((account) => <tr key={account.id}>
        <td><b>{account.bankName}</b><br /><small className="muted">{account.collectionUse === 'MOBOCOM_PAY' ? 'اختصاصی موبوکام‌پی · خارج از پرداخت دستی' : 'عمومی · دستی و پرداخت پذیرندگان'}</small></td>
        <td>{account.holderName}</td>
        <td dir="ltr" className="num">{account.cardNumber ? card(account.cardNumber) : ''}{account.sheba && <><br /><small className="muted">{account.sheba}</small></>}</td>
        <td className="num">{account.approvedCount.toLocaleString('fa-IR')}</td>
        <td>{account.active ? <span className="badge badge-green">فعال</span> : <span className="badge">غیرفعال</span>}</td>
        <td className="fr-admin-row-actions">
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => {
            const { id, updatedAt, bankName, holderName, cardNumber, sheba, accountNumber, note, active, sortOrder, collectionUse = 'GENERAL' } = account
            setMessage(null)
            setForm({ id, revision: updatedAt, bankName, holderName, cardNumber, sheba, accountNumber, note, active, sortOrder, collectionUse, originalUse: collectionUse, dedicatedConfirmed: false })
            document.getElementById('bank-account-editor')?.scrollIntoView({ block: 'start' })
          }}>ویرایش</button>
          {payEnabled && <Link className="btn btn-ghost btn-sm" href={`/admin/mobocom-pay/settings?bankAccountId=${account.id}#pay-sms-sources`}>اتصال پیامک</Link>}
          {canDrain && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void remove(account, 'archive')}>بایگانی</button>}
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void remove(account, canDrain ? 'permanent' : 'legacy')}>حذف</button>
        </td>
      </tr>)}
      {!accounts.length && <tr><td colSpan={6} className="muted">هنوز حسابی ثبت نشده است؛ تا وقتی حساب فعالی نباشد، کارت به کارت در صفحهٔ پرداخت نمایش داده نمی‌شود.</td></tr>}
    </tbody></table></div>
    {canDrain && payEnabled && <BankReplacement sources={[...accounts, ...archivedAccounts.map(account => ({ ...account, active: false }))]} active={accounts.filter(account => account.active)} onSaved={() => void load()} />}
    {archivedAccounts.length > 0 && <details id={archivedAnchor} className="card" open={showArchived} onToggle={(event) => setShowArchived(event.currentTarget.open)}>
      <summary>حساب‌های بایگانی‌شده</summary>
      <p className="muted">برای ثبت دوبارهٔ شمارهٔ کارت، حساب یا شبا از فرم افزودن حساب استفاده کنید. برای ادامه با همان پرونده، حساب را به‌صورت غیرفعال بازگردانید.</p>
      <ul className={styles.archivedList} role="list">{archivedAccounts.map((account) => <li key={account.id}>
        <div className={styles.identity}><strong>{account.bankName}</strong><span className="muted">{account.holderName}</span>
          {account.suffix && <small className="muted">پایان شناسه <bdi>{account.suffix}</bdi></small>}
        </div>
        <div className="fr-admin-row-actions">
          <button type="button" className="btn btn-ghost btn-sm" aria-label={`بازگردانی حساب ${account.bankName} ${account.suffix}`.trim()} disabled={busy} onClick={() => void restore(account)}>بازگردانی حساب</button>
          {canDrain && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void remove(account, 'permanent')}>حذف حساب</button>}
        </div>
      </li>)}</ul>
    </details>}
  </div>
}
