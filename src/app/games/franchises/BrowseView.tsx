import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { browseDesign } from '@/modules/site/server/builder-surfaces'
import SectionName from '@/components/site/SectionName'
import type { Metadata } from 'next'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import Link from '@/components/AppLink'
import { requireModule } from '@/extensions/server/modules'
import { franchiseList } from '@/modules/games/server/portal'
import MediaShell from '@/components/media/MediaShell'
import { EmptyState } from '@/components/media/MediaCards'
import { FranchiseTiles } from '@/components/games/GameV2'
import { toPublicPath } from '@/platform/routing/aliases'

export function generateMetadata(): Metadata {
  return { title: 'مجموعه‌های بازی', description: 'همهٔ نسخه‌های سری‌های محبوب بازی، به ترتیب انتشار.', alternates: { canonical: toPublicPath('/games/franchises') } }
}

export default async function FranchisesPage({ preview }: { preview?: BuilderPreview }) {
  await requireModule('games')
  const items = await franchiseList()
  const title = 'مجموعه‌های بازی'
  return (
    <MediaShell design={browseDesign('browse-games-franchises', title, preview)} section="games">
      <CollectionPageMarkup path="/games/franchises" name={'مجموعه‌های بازی'} />
      <div className="container gv-page">
        <header className="gv-page-head">
          <nav className="gx-crumbs" aria-label="مسیر صفحه"><Link href="/games"><SectionName id="games">بازی</SectionName></Link> › مجموعه‌ها</nav>
          <h1>{title}</h1>
          <p>سری‌های محبوب را از اولین نسخه تا تازه‌ترین دنبال کنید.</p>
        </header>
      </div>
      {items.length ? <FranchiseTiles items={items} title="همهٔ مجموعه‌ها" /> : <div className="container"><EmptyState fa title="هنوز مجموعه‌ای ثبت نشده" text="مجموعه‌ها از پنل مدیریت بازی‌ها ساخته می‌شوند." /></div>}
    </MediaShell>
  )
}
