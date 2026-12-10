import Link from '@/components/AppLink'
import type { storeLaunchReadiness } from '@/modules/store/server/launch-readiness'

type LaunchSnapshot = Awaited<ReturnType<typeof storeLaunchReadiness>>
const number = new Intl.NumberFormat('fa-IR')

function CarrierReadiness({ carriers, delivery }: Pick<LaunchSnapshot, 'carriers' | 'delivery'>) {
  const usesSchedule = carriers && carriers.activeMethods > 0 && carriers.scheduledMethods === carriers.activeMethods
  return <div>
    <dt>روش‌های ارسال بر اساس نشانی</dt>
    {!carriers ? <dd>خواندن وضعیت روش‌های ارسال موقتاً ممکن نیست.</dd>
      : !carriers.enabled ? <dd>انتخاب روش ارسال بر اساس نشانی خاموش است.</dd>
      : !carriers.activeMethods ? <dd>انتخاب بر اساس نشانی روشن است و هیچ روش ارسالی فعال نیست.</dd>
      : <dd>{number.format(carriers.activeMethods)} روش فعال است. پوشش و هزینه را با سبد و نشانی نمونه در محاسبه‌گر ارسال بررسی کنید.</dd>}
    {usesSchedule && delivery?.enabled && !delivery.available && <dd>همهٔ روش‌های فعال زمان‌بندی دارند و در بازهٔ فعلی زمان آزاد وجود ندارد.</dd>}
    <dd><Link href="/admin/shipping-carriers" className="sa-link">روش‌ها و محاسبه‌گر ارسال</Link></dd>
  </div>
}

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
          {rows.map(row => <li key={row.currency}><bdi>{row.currency}</bdi> · {number.format(row.products)} کالا · {row.gateway === null ? 'وضعیت درگاه نامشخص' : row.gateway ? 'درگاه قابل انتخاب' : 'بدون درگاه سازگار'}</li>)}
        </ul>}</dd>
        {snapshot?.moreCurrencies && <dd>۲۰ واحد پول اول نمایش داده شده‌اند.</dd>}
        <dd><Link href="/admin/store/products" className="sa-link">مدیریت کالا و موجودی</Link></dd>
      </div>
      <CarrierReadiness carriers={snapshot?.carriers ?? null} delivery={delivery ?? null} />
      <div>
        <dt>بازه‌بندی و تحویل حضوری</dt>
        <dd>{!delivery ? 'خواندن وضعیت ارسال موقتاً ممکن نیست.' : !delivery.enabled ? 'بازه‌بندی ارسال خاموش است.' : delivery.available ? 'بازهٔ ارسال قابل انتخاب است.' : 'در بازهٔ فعلی زمان آزاد وجود ندارد.'}</dd>
        {delivery?.pickup && <dd>نشانی تحویل حضوری ثبت شده است.</dd>}
        <dd><Link href="/admin/delivery" className="sa-link">تنظیمات ارسال</Link></dd>
      </div>
    </dl>
  </section>
}
