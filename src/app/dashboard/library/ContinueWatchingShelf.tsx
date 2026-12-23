import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { sized } from '@/shared/media/image'
import type { libraryCinemaProgress } from '@/modules/cinema/server/library-progress'

type Item = NonNullable<Awaited<ReturnType<typeof libraryCinemaProgress>>>['items'][number]
const percentFa = new Intl.NumberFormat('fa-IR', { style: 'percent' })
const percentEn = new Intl.NumberFormat('en-US', { style: 'percent' })

export default function ContinueWatchingShelf({ items, fa }: { items: Item[]; fa: boolean }) {
  if (!items.length) return null

  const percent = fa ? percentFa : percentEn
  return (
    <section className="ud-card" aria-labelledby="lb-continue-watching-title">
      <header className="ud-card-head">
        <h2 id="lb-continue-watching-title">{fa ? 'ادامهٔ تماشا' : 'Continue watching'}</h2>
        <Link href="/cinema/history">{fa ? 'تاریخچهٔ تماشا' : 'Watch history'}</Link>
      </header>
      <ul className="ulib-items">
        {items.map((item) => (
          <li key={item.key}>
            <Link href={item.href} prefetch={false}>
              {item.poster
                ? <img src={sized(item.poster, 160)} alt="" loading="lazy" />
                : <span className="ulib-noart" aria-hidden="true"><Icon name="film" size={18} /></span>}
              <span>
                <b>{fa ? item.title : item.titleEn || item.title}</b>
                <small>
                  {item.subtitle && <><bdi>{item.subtitle}</bdi> · </>}
                  {fa ? `${percent.format(item.percent / 100)} تماشا شده` : `${percent.format(item.percent / 100)} watched`}
                </small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
