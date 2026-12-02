import type { NextRequest } from 'next/server'
import { GET_buyer_order_operations } from '@/modules/store/server/http/expert-operations'

export const runtime = 'nodejs'
type Context = { params: Promise<{ id: string }> }
export const GET = (req: NextRequest, context: Context) => GET_buyer_order_operations(req, context)
