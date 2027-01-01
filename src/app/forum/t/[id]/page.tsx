import TopicPage, { type Props } from './BrowseView'
export { generateMetadata } from './BrowseView'

export const dynamic = 'force-dynamic'

export default function Page({ params, searchParams }: Props) {
  return <TopicPage params={params} searchParams={searchParams} />
}
