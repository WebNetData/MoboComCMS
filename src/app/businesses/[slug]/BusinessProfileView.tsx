import PdfDownload from '@/components/content/PdfDownload'
import JsonLd from '@/components/site/JsonLd'
import { organizationProfileJsonLd } from '@/shared/seo/json-ld'
import Link from '@/components/AppLink'
import { getViewer } from '@/modules/membership/server/membership'
import { businessPage, businessRequestPolicy, businessTrustPolicy } from '@/modules/businesses/server/businesses'
import BusinessStars from '@/components/businesses/BusinessStars'
import BusinessReportForm from '@/components/businesses/BusinessReportForm'
import BusinessProofForm from '@/components/businesses/BusinessProofForm'
import { BusinessReviewForm, BusinessReplyForm, BusinessHelpful } from '@/components/businesses/BusinessForms'
import ManageBar from '@/components/admin/ManageBar'
import styles from '@/components/businesses/BusinessExperience.module.css'
import BusinessRequestForm from '@/components/businesses/BusinessRequestForm'
import { dimensionsFor } from '@/modules/reviews/domain/dimensions'
import Icon from '@/components/site/Icon'
import FollowingControl from '@/components/engage/FollowingControl'
import { businessFollowState } from '@/modules/account/server/following'
import { BusinessError } from '@/modules/businesses/domain/businesses'
import DesignSurface from '@/components/content/builder/DesignSurface'
import { getServerLocale } from '@/i18n/server'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'

type ProfileQuery = { page?: unknown; sort?: unknown; stars?: unknown }
type ProfileData = Awaited<ReturnType<typeof businessPage>>
type LiveProfile = {
  userId: number | null
  policy: Awaited<ReturnType<typeof businessRequestPolicy>>
  trustPolicy: Awaited<ReturnType<typeof businessTrustPolicy>>
  followState: Awaited<ReturnType<typeof businessFollowState>>
}

export async function BusinessProfileView({ slug, query }: { slug: string; query: ProfileQuery }) {
  const [viewer, policy, trustPolicy] = await Promise.all([getViewer(), businessRequestPolicy(), businessTrustPolicy()])
  const data = await businessPage(slug, viewer.userId, query)
  const followState = await businessFollowState(viewer.userId, data.profile.id)
  return renderProfile(data, { userId: viewer.userId, policy, trustPolicy, followState })
}

export async function BusinessProfilePreview({ slug, businessId, preview }: {
  slug: string
  businessId: number
  preview: BuilderPreview
}) {
  let data: ProfileData
  try {
    data = await businessPage(slug, null)
  } catch (error) {
    if (error instanceof BusinessError && error.status === 404) return null
    throw error
  }
  if (data.profile.id !== businessId) return null
  return renderProfile(data, null, preview)
}

async function renderProfile(data: ProfileData, live: LiveProfile | null, preview?: BuilderPreview) {
  const { profile, summary } = data, total = Math.max(1, summary.count)
  const userId = live?.userId ?? null
  const pageHref = (page: number) => `/businesses/${profile.slug}?` + new URLSearchParams({ page: String(page), sort: data.sort, stars: data.stars ? String(data.stars) : '' }).toString()
  const content = <main className={styles.page} data-testid="business-profile" inert={preview ? true : undefined}>
    {live && <JsonLd data={organizationProfileJsonLd({ name: profile.name, description: profile.description })} />}
    <nav className={styles.crumb} aria-label="مسیر صفحه"><Link href="/businesses"><Icon name="bag" size={16} /> تجربهٔ خرید</Link><Icon name="arrow" size={14} /><span aria-current="page">{profile.name}</span></nav>
    <section className={`${styles.hero} ${styles.profileHero}`} aria-labelledby="business-profile-title">
      <div className={styles.profileHead}>
        <div className={styles.profileIdentity}><span className={styles.avatar} aria-hidden="true">{Array.from(profile.name)[0]}</span><div><span className={styles.badge}><Icon name={profile.kind === 'EXTERNAL' ? 'globe' : 'bag'} size={14} />{profile.kind === 'SELLER' ? 'فروشندهٔ موبوکام' : profile.kind === 'SITE' ? 'فروشگاه موبوکام' : 'کسب‌وکار بیرونی'}</span><h1 id="business-profile-title">{profile.name}</h1><span className={styles.muted}>{profile.category}</span>{profile.domain && <bdi className={styles.domain}>{profile.domain}</bdi>}</div></div>
        <div className={styles.actions}>
          {live && <PdfDownload item={`business:${profile.id}`}/>}
          {live && <a href="#write-experience" className="btn btn-primary"><Icon name="chat" size={18} /> ثبت تجربهٔ شما</a>}
          {live?.followState && <FollowingControl kind="business" id={profile.id} memberId={userId}
            initial={live.followState.following} href={`/businesses/${profile.slug}`} />}
          {profile.website && <a href={profile.website} className="btn btn-ghost" target="_blank" rel="noopener noreferrer nofollow"><Icon name="globe" size={18} /> وب‌سایت کسب‌وکار</a>}
        </div>
      </div>
      {profile.description && <p className={styles.profileDescription}>{profile.description}</p>}
      <nav className={styles.profileNav} aria-label="بخش‌های صفحهٔ کسب‌وکار"><a href="#business-overview">درباره و امتیازها</a><a href="#reviews">تجربه‌های کاربران <span>{summary.count.toLocaleString('fa-IR')}</span></a>{live && <a href="#write-experience">نوشتن تجربه <Icon name="plus" size={16} /></a>}</nav>
    </section>
    <div className={styles.columns}><div>
      <section className={`${styles.panel} ${styles.summaryPanel}`} aria-label="خلاصهٔ تجربه‌ها" id="business-overview"><div><span className={styles.eyebrow}><Icon name="star" size={16} /> برآیند تجربه‌های منتشرشده</span><div className={styles.score}><strong>{summary.average?.toLocaleString('fa-IR', { minimumFractionDigits: 1 }) || '—'}</strong><div><BusinessStars value={summary.average} /><p className={styles.muted}>{summary.count.toLocaleString('fa-IR')} تجربهٔ منتشرشده</p></div></div><p className={styles.muted}>میانگین ساده، از ۵ امتیاز</p></div><ol className={styles.bars} aria-label="توزیع امتیازها">{[5, 4, 3, 2, 1].map(stars => <li key={stars}><a href={`/businesses/${profile.slug}?stars=${stars}#reviews`} aria-label={`نمایش تجربه‌های با امتیاز ${stars}`}>{stars.toLocaleString('fa-IR')} از ۵</a><span className={styles.bar} aria-hidden="true"><i style={{ width: `${summary.distribution[stars - 1] / total * 100}%` }} /></span><span>{summary.distribution[stars - 1].toLocaleString('fa-IR')}</span></li>)}</ol></section>
      {data.dimensions.length > 0 && <section className={styles.dimensionSummary} aria-label="امتیازهای جزئی">{data.dimensions.map(dimension => <div key={dimension.key}><span>{dimension.label}</span><strong>{dimension.average.toLocaleString('fa-IR', { maximumFractionDigits: 1 })}<small> / ۵</small></strong><span className={styles.muted}>{dimension.count.toLocaleString('fa-IR')} ارزیابی</span></div>)}</section>}
      <div className={styles.sectionHead} id="reviews"><div><h2>تجربه‌های کاربران</h2><p>{data.total.toLocaleString('fa-IR')} تجربه با فیلتر فعلی</p></div>{live && <form method="get" className={styles.filters}><label>ترتیب<select name="sort" defaultValue={data.sort}><option value="new">جدیدترین</option><option value="high">بالاترین امتیاز</option><option value="low">پایین‌ترین امتیاز</option></select></label><label>امتیاز<select name="stars" defaultValue={data.stars || ''}><option value="">همه</option>{[5, 4, 3, 2, 1].map(stars => <option key={stars} value={stars}>امتیاز {stars.toLocaleString('fa-IR')}</option>)}</select></label><button className="btn btn-ghost" type="submit">نمایش</button></form>}</div>
      {data.reviews.map(review => <article className={styles.review} key={review.id}><header className={styles.reviewHead}><div className={styles.reviewer}>{review.author.avatar ? <img className={styles.reviewerAvatar} src={review.author.avatar} alt="" width={42} height={42} loading="lazy" /> : <span className={styles.reviewerAvatar} aria-hidden="true">{Array.from(review.author.name)[0]}</span>}<div><h3>{review.author.name}{review.mine && <span className={styles.muted}> · تجربهٔ شما</span>}</h3><time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString('fa-IR')}</time></div></div>{review.verified === 'PURCHASE' && <span className={styles.badge}>✓ خرید ثبت‌شده در موبوکام</span>}{review.proofVerified && <span className={styles.badge} title="تصویر خصوصی مدرک خرید توسط مدیر مستقل با این تجربه تطبیق داده شده است؛ تضمین کیفیت کسب‌وکار نیست">✓ مدرک خرید بررسی‌شده</span>}</header><BusinessStars value={review.rating} /><p className={styles.reviewBody}>{review.body}</p>{profile.kind !== 'SELLER' && <div className={styles.reviewScores}>{dimensionsFor('business').map(dimension => { const value = (review.scores as Record<string, number>)[dimension.key]; return value ? <span key={dimension.key}>{dimension.label} <b>{value.toLocaleString('fa-IR')} / ۵</b></span> : null })}</div>}{review.experiencedOn && <p className={styles.muted}>تاریخ تجربه: {new Date(review.experiencedOn).toLocaleDateString('fa-IR')}</p>}{profile.kind !== 'SELLER' && userId && !review.mine && <BusinessHelpful reviewId={review.id} count={review.helpfulCount} on={review.helpfulByMe} />}{review.reply && <div className={styles.reply}><strong>پاسخ {profile.name}</strong><p>{review.reply}</p></div>}{live?.trustPolicy.reports && userId && !review.mine && <BusinessReportForm businessId={profile.id} reviewId={review.id}/>}{live && data.canReply && <BusinessReplyForm businessId={profile.id} reviewId={review.id} />}</article>)}
      {!data.reviews.length && <div className={styles.empty}><h2>هنوز تجربه‌ای برای نمایش نیست</h2><p className={styles.muted}>تجربه‌های منتشرشده با فیلتر انتخابی اینجا نمایش داده می‌شوند.</p></div>}
      {data.pages > 1 && <nav className={styles.pager} aria-label="صفحه‌بندی تجربه‌ها">{data.page > 1 && <Link href={pageHref(data.page - 1)}>قبل</Link>}<span>{data.page.toLocaleString('fa-IR')} از {data.pages.toLocaleString('fa-IR')}</span>{data.page < data.pages && <Link href={pageHref(data.page + 1)}>بعد</Link>}</nav>}
    </div><aside className={styles.aside}>{live && <BusinessReviewForm businessId={profile.id} kind={profile.kind} loggedIn={!!userId} canReply={data.canReply} orders={data.orders} mine={data.mine} today={new Date().toISOString().slice(0, 10)} />}{live?.trustPolicy.proofs && profile.kind === 'EXTERNAL' && data.mine?.id && data.mine.status !== 'REJECTED' && <BusinessProofForm businessId={profile.id} reviewId={data.mine.id}/>}<div className={styles.panel}><span className={styles.eyebrow}>اعتماد از شفافیت شروع می‌شود</span><h2>شفافیت در تجربه‌ها</h2><p className={styles.muted}>میانگین سادهٔ امتیازهای منتشرشده نمایش داده می‌شود. تجربهٔ سایت بیرونی با ثبت نظر، نشان خرید تأییدشده نمی‌گیرد. نشان «مدرک خرید بررسی‌شده» تنها پس از بررسی مستقل تصویر خصوصی و تطبیق با همین نسخهٔ تجربه نمایش داده می‌شود. کسب‌وکار فقط می‌تواند پاسخ بدهد؛ انتشار نظر در اختیار مدیریت است.</p><span className={styles.badge}>{profile.represented ? 'نمایندهٔ کسب‌وکار مشخص شده است' : 'نماینده‌ای تعیین نشده است'}</span><p className={styles.muted}>تعیین نماینده، تضمین کیفیت کالا یا خدمات نیست.</p></div>{live?.policy.claims && profile.kind === 'EXTERNAL' && !profile.represented && <BusinessRequestForm loggedIn={!!userId} businessId={profile.id} />}{live && <Link href="/businesses/activity">فعالیت‌ها، مدارک و گزارش‌های من ←</Link>}</aside></div>
    {live && <ManageBar title={profile.name} anyOf={['businesses.manage']} links={[{ href: `/admin/businesses?edit=${profile.id}`, label: 'ویرایش کسب‌وکار' }]} />}
  </main>
  const values = {
    title: profile.name,
    url: `/businesses/${profile.slug}`,
    excerpt: profile.description,
    category: profile.category,
  }
  return <DesignSurface locale={await getServerLocale()}
    design={{ surface: 'business-profile', entryId: profile.id, values, preview }}
  >{content}</DesignSurface>
}
