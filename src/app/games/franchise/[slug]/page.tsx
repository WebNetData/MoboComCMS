import BrowseView, { type BrowseProps } from './BrowseView'
export { generateMetadata } from './BrowseView'

export const dynamic = 'force-dynamic'

export default function Page({ params }: BrowseProps) {
  return <BrowseView params={params} />
}
