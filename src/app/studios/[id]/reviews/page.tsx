import DetailView, { generateMetadata as detailMetadata } from './detail-view'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }
export function generateMetadata(props: Props) { return detailMetadata(props) }
export default function Page(props: Props) { return <DetailView params={props.params} searchParams={props.searchParams} /> }
