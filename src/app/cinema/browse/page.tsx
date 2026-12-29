import BrowseView, { type BrowseProps } from './BrowseView'
export { generateMetadata } from './BrowseView'

export const dynamic = 'force-dynamic'

export default function Page({ searchParams }: BrowseProps) {
  return <BrowseView searchParams={searchParams} />
}
