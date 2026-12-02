import type { NextRequest } from 'next/server'
import { GET_expert_operations, POST_expert_operations } from '@/modules/store/server/http/expert-operations'

export const runtime = 'nodejs'
export const GET = (req: NextRequest) => GET_expert_operations(req)
export const POST = (req: NextRequest) => POST_expert_operations(req)
