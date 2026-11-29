import { redirect } from 'next/navigation'
import MyRequests from '@/components/site/MyRequests'
import { isModuleEnabled } from '@/extensions/server/modules'
import { getViewer } from '@/modules/membership/server/membership'
import { customerStoreServiceOrders } from '@/modules/store/server/customer-service-orders'

export default async function RequestsPage() {
  const viewer = await getViewer()
  if (!viewer.userId) redirect('/login?next=%2Fdashboard%2Frequests')
  const [formsOn, storeOrders] = await Promise.all([
    isModuleEnabled('forms'),
    customerStoreServiceOrders(viewer.userId),
  ])
  return <MyRequests formsOn={formsOn} storeOrders={storeOrders} />
}
