import DemandDesk from '@/components/site/DemandDesk'
export default async function ContentRequestsPage({ searchParams }: { searchParams: Promise<{ section?: string; id?: string }> }) {
  const { section, id } = await searchParams
  return <DemandDesk admin initialSection={section} initialId={typeof id === 'string' && /^[1-9]\d{0,9}$/.test(id) ? id : ''} />
}
