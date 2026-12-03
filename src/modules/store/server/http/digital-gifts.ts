import type { NextRequest } from 'next/server'
import { requireUser } from '@/modules/identity/server/access'
import { PrivateFileError } from '@/modules/media/server/private-files'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { StoreError } from '@/modules/store/domain/store'
import {
  cancelScheduledGift, downloadReceivedDigitalGift, listReceivedDigitalGifts,
  listScheduledDigitalGifts, readReceivedDigitalGift, scheduleDigitalGift,
} from '@/modules/store/server/digital-gifts'
import { buyerStoreAccess } from './line-delivery'

type Context = { params: Promise<{ id: string }> }
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })

function giftId(raw: unknown) {
  const id = typeof raw === 'number' || typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : 0
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new StoreError('شناسه معتبر نیست', 404)
  return id
}

async function handle(req: NextRequest, write: boolean, action: (userId: number) => Promise<Response>) {
  if (write && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) {
    return reply({ error: 'درخواست باید از همین سایت ارسال شود' }, 403)
  }
  try {
    const user = await requireUser(req)
    if (!user) return reply({ error: 'ابتدا وارد حساب شوید' }, 401)
    const denied = await buyerStoreAccess(user.id)
    if (denied) return denied
    const limit = await rateLimitStrict(`store:gift:${write ? 'write' : 'read'}:${user.id}`, write ? 10 : 120, 60000)
    if (!limit.ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
    return await action(user.id)
  } catch (error) {
    if (error instanceof StoreError || error instanceof JsonBodyError || error instanceof PrivateFileError) {
      return reply({ error: error.message }, error.status)
    }
    if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) {
      return reply({ error: 'نتیجه هم‌زمان ثبت شد؛ دوباره تلاش کنید' }, 409)
    }
    throw error
  }
}

export async function GET_scheduled(req: NextRequest, { params }: Context) {
  return handle(req, false, async userId => reply({ gifts: await listScheduledDigitalGifts(giftId((await params).id), userId) }))
}

export async function POST_scheduled(req: NextRequest, { params }: Context) {
  return handle(req, true, async userId => {
    const orderId = giftId((await params).id)
    const body = await readJsonObject(req, 4096)
    const authorize = async (tx: NonNullable<Parameters<typeof requireUser>[1]>) => (await requireUser(req, tx))?.id === userId
    if (body.action === 'schedule') {
      const gift = await scheduleDigitalGift(orderId, giftId(body.lineId), userId, body, authorize)
      return reply({ gift })
    }
    if (body.action === 'cancel') {
      await cancelScheduledGift(orderId, giftId(body.id), userId, authorize)
      return reply({ ok: true })
    }
    throw new StoreError('عملیات هدیه معتبر نیست')
  })
}

export async function GET_received(req: NextRequest) {
  return handle(req, false, async userId => {
    const before = req.nextUrl.searchParams.get('before')
    return reply(await listReceivedDigitalGifts(userId, before === null ? undefined : giftId(before)))
  })
}

export async function GET_receivedGift(req: NextRequest, { params }: Context) {
  return handle(req, false, async userId => {
    const id = giftId((await params).id)
    const file = req.nextUrl.searchParams.get('file')
    const authorize = async (tx: NonNullable<Parameters<typeof requireUser>[1]>) => (await requireUser(req, tx))?.id === userId
    return file === null
      ? reply({ gift: await readReceivedDigitalGift(id, userId, authorize) })
      : downloadReceivedDigitalGift(req, id, giftId(file), userId, authorize)
  })
}
