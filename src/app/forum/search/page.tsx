import BrowseView, { type BrowseProps } from './BrowseView'
export { metadata } from './BrowseView'

export const dynamic = 'force-dynamic'

export default function Page({ searchParams }: BrowseProps) {
  return <BrowseView searchParams={searchParams} />
}
