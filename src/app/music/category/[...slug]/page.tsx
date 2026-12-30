import BrowseView, { type BrowseProps } from './BrowseView'
export { generateMetadata } from './BrowseView'

export const dynamic = 'force-dynamic'

export default function Page({ params, searchParams }: BrowseProps) {
  return <BrowseView params={params} searchParams={searchParams} />
}
