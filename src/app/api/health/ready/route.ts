import { NextResponse } from 'next/server'
import { databaseReady } from '@/platform/health/readiness'

export const dynamic = 'force-dynamic'

export async function GET() {
  const ready = await databaseReady()
  // The trusted build's registered extensions must also load successfully.
  // A candidate with conflicting API registrations cannot receive a healthy receipt.
  const extensionsReady = ready && await import('@/extensions/generated/server-registry').then(() => true, () => false)
  return NextResponse.json(
    { ok: extensionsReady, database: ready ? 'ready' : 'unavailable' },
    { status: extensionsReady ? 200 : 503, headers: { 'Cache-Control': 'no-store', 'X-Mobocom-Runtime': process.env.ENGINEERING_RUN_ID || 'native' } },
  )
}
