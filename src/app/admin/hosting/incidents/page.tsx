import IncidentEditor from '@/components/admin/IncidentEditor'
import { requireModule } from '@/extensions/server/modules'

export default async function CloudIncidentsPage() {
  await requireModule('hosting')
  return <IncidentEditor scope="cloud" />
}
