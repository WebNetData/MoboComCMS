import { createHmac, timingSafeEqual } from 'node:crypto'
import { authSecret } from '@/platform/config/env'
import { ReviewError } from './management-review'

const lifetime = 15 * 60_000
const receipt = /^([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.(\d{13})\.([a-f0-9]{64})$/
type Binding = { actorId: number; reviewId: number; version: number; signal: string; target: string; stamp: string; command: string }

function signature(id: string, expiry: number, binding: Binding) {
  const { actorId, reviewId, version, signal, target, stamp, command } = binding
  return createHmac('sha256', authSecret()).update(JSON.stringify(['ai.management.feedback.v1', id, expiry,
    actorId, reviewId, version, signal, target, stamp, command])).digest()
}

export function issueDraftFeedback(id: string, binding: Binding) {
  const expiry = Date.now() + lifetime
  return `${id}.${expiry}.${signature(id, expiry, binding).toString('hex')}`
}

export function verifyDraftFeedback(value: unknown, binding: Binding) {
  const match = typeof value === 'string' && value.length === 115 ? receipt.exec(value) : null
  const invalid = () => new ReviewError('مهلت ثبت بازخورد گذشته یا پیش‌نویس تغییر کرده است. دوباره پیش‌نویس بگیرید.', 409)
  if (!match) throw invalid()
  const [, id, expiry, mac] = match
  const until = Number(expiry)
  if (until <= Date.now() || !timingSafeEqual(Buffer.from(mac, 'hex'), signature(id, until, binding))) throw invalid()
  return id
}
