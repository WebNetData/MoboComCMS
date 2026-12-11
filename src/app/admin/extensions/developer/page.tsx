import Link from '@/components/AppLink'

const base = '/api/admin/extension-developer'
const guides = [
  ['authoring', 'راهنمای جامع ساخت و نصب', 'مانیفست، ساخت ZIP، آزمایش، به‌روزرسانی و بازیابی'],
  ['packages', 'قرارداد بسته‌های قابل آپلود', 'جایگاه‌ها، صفحه‌ساز، قالب بخش و بستهٔ راه‌اندازی'],
  ['plugins', 'SDK افزونه', 'API، تنظیمات، دسترسی، رویداد و کار پس‌زمینه'],
  ['themes', 'SDK قالب', 'توکن طراحی، کامپوننت‌ها، چیدمان و مرزهای قالب'],
  ['code-packages', 'ساخت و اعمال بستهٔ کددار', 'بازبینی سورس، رسید ساخت و استقرار مورد اعتماد'],
  ['languages', 'انتشار چندزبانه', 'نشانی مستقل، زبان رندر و قرارداد SEO'],
]

const samples = [
  ['promo-banner', 'افزونهٔ بنر و صفحهٔ کمپین', 'افزونهٔ اعلانی همراه با کامپوننت صفحه‌ساز'],
  ['ocean', 'قالب عمومی Ocean', 'قالب اعلانی با پالت روشن و تیره'],
  ['journal-indigo', 'قالب مجلهٔ نیلی', 'پالت مستقل بخش مجله'],
  ['journal-indigo-child', 'قالب فرزند نیلی', 'پس از نصب قالب نیلی، فرزند را به مجله اختصاص دهید.'],
  ['hello-code', 'افزونهٔ نمونهٔ React', 'بستهٔ کددار برای بازبینی و ساخت'],
  ['sample-editorial', 'قالب سرمقاله', 'بستهٔ کددار با چیدمان خانه و پاورقی'],
]

export default function ExtensionDeveloperPage() {
  return <>
    <header className="sa-head"><div>
      <h1>راهنما و نمونه‌های توسعه</h1>
      <p className="sa-hint">برای ساخت قالب و افزونهٔ موبوکام، راهنما را بخوانید و ZIP مناسب را در پنل آزمایشی نصب کنید.</p>
    </div><Link className="btn btn-ghost" href="/admin/extensions">بازگشت به افزونه‌ها</Link></header>
    <section className="sa-card" aria-labelledby="developer-guides-title">
      <h2 id="developer-guides-title">راهنماها</h2>
      <ul className="sa-list">
        {guides.map(([id, title, description]) => <li key={id} className="sa-row">
          <div><h3>{title}</h3><p className="muted">{description}</p></div>
          <div className="sa-row">
            <a className="btn btn-ghost btn-sm" href={`${base}/${id}`} target="_blank" rel="noreferrer" aria-label={`مشاهدهٔ ${title}`}>مشاهده</a>
            <a className="btn btn-ghost btn-sm" href={`${base}/${id}?download`} aria-label={`دریافت ${title}`}>دریافت MD</a>
          </div>
        </li>)}
      </ul>
    </section>
    <section className="sa-card" aria-labelledby="developer-samples-title">
      <h2 id="developer-samples-title">نمونه‌های ZIP</h2>
      <ul className="sa-list">
        {samples.map(([id, title, description]) => <li key={id} className="sa-row">
          <div><h3>{title}</h3><p className="muted">{description}</p></div>
          <a className="btn btn-ghost btn-sm" href={`${base}/${id}`} aria-label={`دریافت ZIP ${title}`}>دریافت ZIP</a>
        </li>)}
      </ul>
    </section>
  </>
}
