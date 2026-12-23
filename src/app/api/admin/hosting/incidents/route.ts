import { whenModuleOn } from '@/extensions/server/modules'
import { GET_cloud, PATCH_cloud, POST_cloud } from '@/modules/support/server/http/admin/incidents/route'

export const GET = whenModuleOn('hosting', GET_cloud)
export const POST = whenModuleOn('hosting', POST_cloud)
export const PATCH = whenModuleOn('hosting', PATCH_cloud)
export const dynamic = 'force-dynamic'
