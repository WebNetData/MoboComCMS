import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { readingMarkShelf } from '@/modules/journal/server/reading-marks'
import { sized } from '@/shared/media/image'

const persianPercent = new Intl.NumberFormat('fa-IR', { style: 'percent' })
const englishPercent = new Intl.NumberFormat('en-US', { style: 'percent' })

export default async function ReadingMarksShelf({ fa, userId }: { fa: boolean; userId: number }) {
  const entries = await readingMarkShelf(userId, fa ? 'fa' : 'en').catch(() => [])
  if (!entries.length) return null
  const number = fa ? persianPercent : englishPercent
  return <section className="ud-card" aria-labelledby="lb-reading-marks-title">
    <header className="ud-card-head"><h2 id="lb-reading-marks-title">{fa ? 'ادامهٔ مطالعه' : 'Continue reading'}</h2></header>
    <ul className="ulib-items">
      {entries.map(({ id, title, cover, percent, href }) => <li key={id}>
        <Link href={href}>
          {cover ? <img src={sized(cover, 160)} alt="" loading="lazy" /> : <span className="ulib-noart" aria-hidden="true"><Icon name="bookmark" size={18} /></span>}
          <span><b>{title}</b><small>{number.format(percent / 100)} {fa ? 'خوانده شده' : 'read'}</small></span>
        </Link>
      </li>)}
    </ul>
  </section>
}
