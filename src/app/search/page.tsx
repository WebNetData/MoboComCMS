import type { Metadata } from 'next'
import SearchView, { type Props } from './SearchView'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = await searchParams
  return { title: q ? `جست‌وجوی «${String(q).slice(0, 60)}»` : 'جست‌وجو', robots: { index: false, follow: true } }
}

export default function SearchPage({ searchParams }: Props) {
  return SearchView({ searchParams })
}
