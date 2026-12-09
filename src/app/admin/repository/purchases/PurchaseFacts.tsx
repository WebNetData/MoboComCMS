'use client';

import type { PlatformPurchaseRow } from '@/modules/repository/domain/platform-purchases';
import { faDate } from '../shared';
import styles from './purchases.module.css';

export default function PurchaseFacts({ row }: { row: PlatformPurchaseRow }) {
  const amount = BigInt(row.priceMinor).toLocaleString('fa-IR');
  return <dl className={styles.facts}>
      <div><dt>وضعیت تطبیق</dt><dd className={row.proof === 'MATCH' ? 'sa-state is-ok' : 'sa-state is-bad'}>{row.proof === 'MATCH' ? 'تطبیق با کیف پول' : 'نیاز به بررسی'}</dd></div>
      <div><dt>مبلغ</dt><dd><bdi dir="ltr">{amount}</bdi> تومان</dd></div>
      <div><dt>دورهٔ خرید</dt><dd>{row.months===12?'یک سال':'یک ماه'}</dd></div>
      <div><dt>مالک</dt><dd><bdi dir="ltr" className={styles.longValue}>{row.userId}</bdi></dd></div>
      <div><dt>شناسهٔ لایسنس</dt><dd><bdi dir="ltr" className={styles.longValue}>{row.licenseId}</bdi></dd></div>
      <div><dt>شناسهٔ تراکنش کیف پول</dt><dd><bdi dir="ltr" className={styles.longValue}>{row.walletTxId}</bdi></dd></div>
      <div><dt>شناسهٔ درخواست</dt><dd><bdi dir="ltr" className={styles.longValue}>{row.requestId}</bdi></dd></div>
      <div><dt>ثبت تاریخی</dt><dd>{faDate(row.createdAt)}</dd></div>
      {row.expectedUntil && <div><dt>پایان دورهٔ پیش از تمدید</dt><dd>{faDate(row.expectedUntil)}</dd></div>}
      <div><dt>پایان دورهٔ ثبت‌شده در رسید</dt><dd>{faDate(row.entitlementUntil)}</dd></div>
      <div><dt>پایان فعلی لایسنس</dt><dd>{row.currentLicense.entitlementUntil ? faDate(row.currentLicense.entitlementUntil) : 'ثبت نشده'}</dd></div>
      <div><dt>وضعیت فعلی لایسنس</dt><dd>{row.currentLicense.status === 'ACTIVE' ? 'فعال' : row.currentLicense.status === 'REVOKED' ? 'لغوشده' : row.currentLicense.status}</dd></div>
  </dl>;
}
