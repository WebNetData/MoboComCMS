import type { AccountTerms, PurchaseInfo, PurchaseProductContext } from '@/modules/store/domain/purchase-info'
import { activationGuidesForPurchase, inferPurchaseIncludes } from '@/modules/store/domain/purchase-info'
import styles from './PurchasePromise.module.css'
import { StoreIcon } from './StoreIcons'

const labels = {
  FILE: ['فایل دیجیتال', 'Digital files'], ACCOUNT: ['حساب کاربری', 'Account'], CODE: ['کد دیجیتال', 'Digital code'],
  SERVICE: ['خدمت', 'Service'], PHYSICAL: ['کالای فیزیکی', 'Physical item'], MIXED: ['ترکیبی', 'Mixed'],
} as const

const accountLabels = {
  fa: {
    title: 'مالکیت و شرایط استفاده از حساب', type: 'نوع حساب', simultaneousUsers: 'سقف کاربران هم‌زمان',
    devices: 'سقف دستگاه‌ها', changeEmail: 'تغییر ایمیل', changePassword: 'تغییر رمز عبور', transfer: 'واگذاری حساب',
    DEDICATED: 'اختصاصی', SHARED: 'اشتراکی', ALLOWED: 'مجاز', RESTRICTED: 'غیرمجاز', '': '',
  },
  en: {
    title: 'Account ownership and terms of use', type: 'Account type', simultaneousUsers: 'Simultaneous user limit',
    devices: 'Device limit', changeEmail: 'Change email', changePassword: 'Change password', transfer: 'Transfer account',
    DEDICATED: 'Dedicated', SHARED: 'Shared', ALLOWED: 'Allowed', RESTRICTED: 'Restricted', '': '',
  },
}

function AccountConditions({ terms, isFa, heading: Heading }: { terms: AccountTerms; isFa: boolean; heading: 'h3' | 'h4' }) {
  const text = isFa ? accountLabels.fa : accountLabels.en
  const formatCount = (value: number | undefined) => value?.toLocaleString(isFa ? 'fa-IR' : 'en-US')
  const rows = [
    [text.type, text[terms.ownership ?? '']],
    [text.simultaneousUsers, formatCount(terms.simultaneousUsers)],
    [text.devices, formatCount(terms.devices)],
    [text.changeEmail, text[terms.changeEmail ?? '']],
    [text.changePassword, text[terms.changePassword ?? '']],
    [text.transfer, text[terms.transfer ?? '']],
  ]

  return <section className={styles.terms}>
    <Heading>{text.title}</Heading>
    <dl>{rows.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>
}

export function PurchaseTermsAndGuides({ info, isFa = true, purchasedPlan }: {
  info: Pick<PurchaseInfo, 'accountTerms' | 'activationGuides'>
  isFa?: boolean
  purchasedPlan?: string
}) {
  const Heading = purchasedPlan === undefined ? 'h3' : 'h4'
  const guides = purchasedPlan === undefined ? info.activationGuides ?? [] : activationGuidesForPurchase(info.activationGuides, purchasedPlan)
  return <>
    {info.accountTerms && <AccountConditions terms={info.accountTerms} isFa={isFa} heading={Heading} />}
    {guides.length > 0 && <section className={styles.activation}>
      <Heading>{isFa ? 'راهنمای فعال‌سازی' : 'Activation guide'}</Heading>
      {guides.map(guide => <details className={styles.instructions} key={JSON.stringify([guide.region, guide.plan])}>
        <summary>
          {guide.region && <span>{isFa ? 'منطقه' : 'Region'} <bdi>{guide.region}</bdi></span>}
          {guide.region && guide.plan && <span aria-hidden="true"> · </span>}
          {guide.plan && <span>{isFa ? 'طرح' : 'Plan'} <bdi>{guide.plan}</bdi></span>}
          {!guide.region && !guide.plan && (isFa ? 'راهنمای عمومی' : 'General guide')}
        </summary>
        <ol>{guide.steps.map((step, index) => <li key={`${index}:${step}`} dir="auto">{step}</li>)}</ol>
      </details>)}
    </section>}
  </>
}

export default function PurchasePromise({ info, product, isFa = true }: { info: PurchaseInfo; product: PurchaseProductContext; isFa?: boolean }) {
  const includes = info.includes.length ? info.includes : inferPurchaseIncludes(product, isFa ? 'fa' : 'en')
  const format = info.format === 'AUTO' ? null : labels[info.format]
  const title = isFa ? 'چه چیزی دریافت می‌کنید؟' : 'What will you receive?'
  return <section className={styles.card} aria-labelledby="purchase-promise-title" dir={isFa ? 'rtl' : 'ltr'}>
    <h2 id="purchase-promise-title"><StoreIcon name="box" size={20} />{title}</h2>
    {format && <p className={styles.format}><span>{isFa ? 'نوع دریافت' : 'Delivery type'}</span><b>{format[isFa ? 0 : 1]}</b></p>}
    {includes.length > 0 && <ul>{includes.map((item, index) => <li key={`${index}:${item}`}>{item}</li>)}</ul>}
    {info.preparationHours > 0 && <p className={styles.detail}><b>{isFa ? 'زمان آماده‌سازی' : 'Preparation time'}</b><span>{isFa ? `حداکثرِ اعلام‌شده ${info.preparationHours.toLocaleString('fa-IR')} ساعت` : `Stated estimate: ${info.preparationHours.toLocaleString('en-US')} hours`}</span></p>}
    {info.validityDays > 0 && <p className={styles.detail}><b>{isFa ? 'مدت اعتبار' : 'Validity'}</b><span>{isFa ? `${info.validityDays.toLocaleString('fa-IR')} روز` : `${info.validityDays.toLocaleString('en-US')} days`}</span></p>}
    {info.requirements && <p className={styles.copy}><b>{isFa ? 'پیش‌نیازها و اطلاعات لازم' : 'Requirements'}</b><span>{info.requirements}</span></p>}
    {info.support && <p className={styles.copy}><b>{isFa ? 'پشتیبانی' : 'Support'}</b><span>{info.support}</span></p>}
    <PurchaseTermsAndGuides info={info} isFa={isFa} />
    {info.instructions && <details className={styles.instructions}><summary>{isFa ? 'راهنمای استفاده' : 'Usage instructions'}</summary><p>{info.instructions}</p></details>}
  </section>
}
