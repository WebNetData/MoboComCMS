import Link from '@/components/AppLink'
import type { storeLaunchReadiness } from '@/modules/store/server/launch-readiness'

type LaunchSnapshot = Awaited<ReturnType<typeof storeLaunchReadiness>>

export default function LaunchReadiness({ snapshot, paused }: { snapshot: LaunchSnapshot | null; paused: boolean }) {
  const rows = snapshot?.listings
  const delivery = snapshot?.delivery
  return <section className="sa-card" aria-label="آمادگی فروش آنلاین">
    <header className="sa-card-head"><h2>آمادگی فروش آنلاین</h2></header>
    <p className="sa-hint">وضعیت ذخیره‌شده را هنگام باز کردن صفحه می‌بینید. پیش از عرضه، موجودی، هزینهٔ ارسال، شرایط مرجوعی و درگاه را با یک سفارش آزمایشی بررسی کنید.</p>
    <dl className="sa-stack">
      <div>
        <dt>پذیرش سفارش جدید</dt>
        <dd>{paused ? 'متوقف است' : 'فعال است'}</dd>
      </div>
      <div>
        <dt>کالاهای عمومی و درگاه‌های قابل انتخاب</dt>
        <dd>{!rows ? 'خواندن وضعیت کالاها موقتاً ممکن نیست.' : !rows.length ? 'کالای عمومی منتشر نشده است.' : <ul>
          {rows.map(row => <li key={row.currency}><bdi>{row.currency}</bdi> · {row.products.toLocaleString('fa-IR')} کالا · {row.gateway === null ? 'وضعیت درگاه نامشخص' : row.gateway ? 'درگاه قابل انتخاب' : 'بدون درگاه سازگار'}</li>)}
        </ul>}</dd>
        {snapshot?.moreCurrencies && <dd>۲۰ واحد پول اول نمایش داده شده‌اند.</dd>}
        <dd><Link href="/admin/store/products" className="sa-link">مدیریت کالا و موجودی</Link></dd>
      </div>
      <div>
        <dt>ارسال و تحویل حضوری</dt>
        <dd>{!delivery ? 'خواندن وضعیت ارسال موقتاً ممکن نیست.' : !delivery.enabled ? 'بازه‌بندی ارسال خاموش است.' : delivery.available ? 'بازهٔ ارسال قابل انتخاب است.' : 'در بازهٔ فعلی زمان آزاد وجود ندارد.'}</dd>
        {delivery?.pickup && <dd>نشانی تحویل حضوری ثبت شده است.</dd>}
        <dd><Link href="/admin/delivery" className="sa-link">تنظیمات ارسال</Link></dd>
      </div>
    </dl>
  </section>
}
