import type { AccountTerms, PurchaseInfo, PurchaseProductContext } from '@/modules/store/domain/purchase-info'
import { activationGuidesForPurchase, inferPurchaseIncludes } from '@/modules/store/domain/purchase-info'
import styles from './PurchasePromise.module.css'
import { StoreIcon } from './StoreIcons'
import { checkoutCopyLanguage, checkoutText, type CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'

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

function AccountConditions({ terms, isFa, copy, heading: Heading }: { terms: AccountTerms; isFa: boolean; copy?: CheckoutCopy; heading: 'h3' | 'h4' }) {
  const locale = isFa ? 'fa' : 'en'
  const L = checkoutText(locale, copy)
  const word = (key: keyof typeof accountLabels.en) => L(accountLabels.fa[key], accountLabels.en[key])
  const { numbers } = checkoutCopyLanguage(locale, copy)
  const formatCount = (value: number | undefined) => value?.toLocaleString(numbers)
  const rows = [
    [word('type'), word(terms.ownership ?? '')],
    [word('simultaneousUsers'), formatCount(terms.simultaneousUsers)],
    [word('devices'), formatCount(terms.devices)],
    [word('changeEmail'), word(terms.changeEmail ?? '')],
    [word('changePassword'), word(terms.changePassword ?? '')],
    [word('transfer'), word(terms.transfer ?? '')],
  ]

  return <section className={styles.terms}>
    <Heading>{word('title')}</Heading>
    <dl>{rows.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>
}

export function PurchaseTermsAndGuides({ info, isFa = true, purchasedPlan, copy }: {
  info: Pick<PurchaseInfo, 'accountTerms' | 'activationGuides'>
  isFa?: boolean
  purchasedPlan?: string
  copy?: CheckoutCopy
}) {
  const L = checkoutText(isFa ? 'fa' : 'en', copy)
  const Heading = purchasedPlan === undefined ? 'h3' : 'h4'
  const guides = purchasedPlan === undefined ? info.activationGuides ?? [] : activationGuidesForPurchase(info.activationGuides, purchasedPlan)
  return <>
    {info.accountTerms && <AccountConditions terms={info.accountTerms} isFa={isFa} copy={copy} heading={Heading} />}
    {guides.length > 0 && <section className={styles.activation}>
      <Heading>{L('راهنمای فعال‌سازی', 'Activation guide')}</Heading>
      {guides.map(guide => <details className={styles.instructions} key={JSON.stringify([guide.region, guide.plan])}>
        <summary>
          {guide.region && <span>{L('منطقه', 'Region')} <bdi>{guide.region}</bdi></span>}
          {guide.region && guide.plan && <span aria-hidden="true"> · </span>}
          {guide.plan && <span>{L('طرح', 'Plan')} <bdi>{guide.plan}</bdi></span>}
          {!guide.region && !guide.plan && L('راهنمای عمومی', 'General guide')}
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
