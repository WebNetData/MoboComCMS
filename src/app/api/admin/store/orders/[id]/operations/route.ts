import type { NextRequest } from 'next/server'
import { GET_order_operations, POST_order_operations } from '@/modules/store/server/http/expert-operations'

export const runtime = 'nodejs'
type Context = { params: Promise<{ id: string }> }
export const GET = (req: NextRequest, context: Context) => GET_order_operations(req, context)
export const POST = (req: NextRequest, context: Context) => POST_order_operations(req, context)
