import type { NextRequest } from 'next/server'
import { moduleGuard } from '@/extensions/server/modules'
import { requireUser } from '@/modules/identity/server/access'
import { listVirtualPurchases } from '@/modules/store/server/virtual-purchases'
import { buyerStoreAccess } from './line-delivery'

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })

export async function GET_virtualPurchases(req: NextRequest) {
  const off = await moduleGuard('store')
  if (off) return off
  const user = await requireUser(req)
  if (!user) return reply({ error: 'Please sign in' }, 401)
  const denied = await buyerStoreAccess(user.id); if (denied) return denied
  const params = req.nextUrl.searchParams
  const cursor = params.get('cursor') || ''
  if (cursor.length > 32 || (cursor && !(/^[1-9]\d{0,9}$/.test(cursor) || /^legacy:\d{1,10}$/.test(cursor)))) return reply({ error: 'Invalid cursor' }, 400)
  try {
    return reply(await listVirtualPurchases(user.id, { cursor, q: params.get('q') || '', status: params.get('status') || '', type: params.get('type') || '' }))
  } catch (error) {
    console.error('[store.virtual-purchases]', error instanceof Error ? error.message : 'request failed')
    return reply({ error: 'Could not load your purchases' }, 500)
  }
}
