import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import type { businessDirectory } from '@/modules/businesses/server/businesses'
import BusinessStars from './BusinessStars'
import styles from './BusinessExperience.module.css'
import { businessKinds } from './labels'

type Directory = Awaited<ReturnType<typeof businessDirectory>>

export function BusinessDirectoryHero({ data, suggestions, fa = true }: { fa?: boolean; data: Directory; suggestions: boolean }) {
  return <section className={`${styles.hero} ${styles.directoryHero}`} aria-labelledby="business-directory-title">
    <div className={styles.heroContent}>
      <span className={styles.eyebrow}><Icon name="bag" size={18} /> {fa ? 'تجربهٔ خرید، به روایت شما' : 'Reviews from shoppers'}</span>
      <h1 id="business-directory-title">{fa ? 'قبل از خرید،' : 'Read reviews'}<br />{fa ? 'تجربه‌ها را بخوانید.' : 'before you buy.'}</h1>
      <p>{fa ? 'پشت هر خرید، یک تجربه هست. فروشگاه‌های دیگر و فروشندگان موبوکام را بشناسید؛ از کیفیت سفارش تا برخورد پشتیبانی.' : 'Compare stores and MoboCom sellers on product quality, delivery and customer support.'}</p>
      <form method="get" action={fa ? '/businesses' : '/en/businesses'} className={styles.search} role="search" aria-label={fa ? 'جست‌وجوی کسب‌وکارها' : 'Find a business'}>
        <input type="hidden" name="kind" value={data.kind} /><input type="hidden" name="category" value={data.category} />
        <label>{fa ? 'نام کسب‌وکار یا نشانی سایت' : 'Business name or website'}<span className={styles.searchInput}><Icon name="search" size={22} /><input key={data.q} name="q" type="search" defaultValue={data.q} maxLength={100} placeholder={fa ? 'دنبال کدام کسب‌وکار می‌گردید؟' : 'Search by name or website'} /></span></label>
        <button className="btn btn-primary" type="submit">{fa ? 'جست‌وجوی کسب‌وکار' : 'Search'} <Icon name="arrow" size={18} /></button>
      </form>
      <div className={styles.heroLinks}><a href="#business-results">{fa ? 'کشف کسب‌وکارها' : 'Browse businesses'} <Icon name="chevron" size={16} /></a>{suggestions && <a href="#suggest-business"><Icon name="plus" size={16} /> {fa ? 'معرفی کسب‌وکار' : 'Suggest a business'}</a>}<Link href="/dashboard/reviews">{fa ? 'تجربه‌های من' : 'My reviews'}</Link></div>
    </div>
    <aside className={styles.heroGuide} aria-label={fa ? 'راهنمای انتخاب آگاهانه' : 'How reviews work'}>
      <div className={styles.guideHeading}><span className={styles.guideIcon}><Icon name="chat" size={30} /></span><div><span className={styles.eyebrow}>{fa ? 'برای خرید بعدی شما' : 'Your next purchase'}</span><h2>{fa ? 'با دید باز انتخاب کنید.' : 'How to compare stores'}</h2></div></div>
      <div className={styles.guideItems}>
        <a href="#business-results"><Icon name="globe" /><span><strong>{fa ? 'کسب‌وکار را پیدا کنید' : 'Find a business'}</strong><small>{fa ? 'نام یا نشانی سایت را جست‌وجو کنید.' : 'Search by name or domain.'}</small></span><Icon name="arrow" size={18} /></a>
        <a href="#business-faq"><Icon name="star" /><span><strong>{fa ? 'تجربه‌ها را بهتر بشناسید' : 'Explore customer reviews'}</strong><small>{fa ? 'امتیازها، پاسخ‌ها و معنای نشان‌ها را ببینید.' : 'Check ratings, replies and badges.'}</small></span><Icon name="arrow" size={18} /></a>
        <Link href="/dashboard/reviews"><Icon name="users" /><span><strong>{fa ? 'از تجربهٔ خودتان بنویسید' : 'Write a review'}</strong><small>{fa ? 'به انتخاب نفر بعد کمک کنید.' : 'Help the next shopper.'}</small></span><Icon name="arrow" size={18} /></Link>
      </div>
      <p className={styles.guideNote}><Icon name="shield" size={18} /> {fa ? 'امتیازها از تجربه‌های منتشرشده محاسبه می‌شوند.' : 'Ratings are based on published reviews.'}</p>
    </aside>
  </section>
}

export function BusinessDirectoryCard({ business }: { business: Directory['businesses'][number] }) {
  return <article className={styles.card} data-kind={business.kind}>
    <div className={styles.cardTop}><span className={styles.avatar} aria-hidden="true">{Array.from(business.name)[0]}</span><div><span className={styles.cardCategory}>{business.category || 'کسب‌وکار'}</span><h3><Link href={`/businesses/${business.slug}`}>{business.name}</Link></h3>{business.domain && <bdi className={styles.domain}>{business.domain}</bdi>}</div></div>
    <span className={styles.badge}><Icon name={business.kind === 'EXTERNAL' ? 'globe' : 'bag'} size={14} />{businessKinds[business.kind]}</span>
    <p className={styles.cardDescription}>{business.description || 'تجربه‌های کاربران و پاسخ‌های کسب‌وکار را در صفحهٔ اختصاصی آن بخوانید.'}</p>
    <div className={styles.cardRating}><div className={styles.rating}><BusinessStars value={business.average} /><strong>{business.average?.toLocaleString('fa-IR', { minimumFractionDigits: 1 }) || '—'}</strong></div><span className={styles.muted}>{business.reviewCount ? `${business.reviewCount.toLocaleString('fa-IR')} تجربهٔ منتشرشده` : 'هنوز امتیازی ثبت نشده'}</span></div>
    <div className={styles.cardBottom}><Link href={`/businesses/${business.slug}`}>مشاهدهٔ تجربه‌ها <Icon name="arrow" size={18} /><span className="sr-only"> دربارهٔ {business.name}</span></Link></div>
  </article>
}
