import { randomUUID } from 'node:crypto'
import type { PayBankReplacementSchedule } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { userOpensSection } from '@/modules/account/server/section-access'
import { adminNeedsTwoFactor, currentAdminHasPermission, getRawToken, resolveCurrentUser } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { LOGIN_METHODS } from '@/modules/identity/domain/login-policy'
import { enqueue } from '@/modules/operations/server/enqueue'
import { updateJsonSetting } from '@/modules/settings/server'
import { PayError } from '@/modules/billing/domain/pay'
import type { BankReplacementScheduleView } from '@/modules/billing/domain/pay-bank-replacement'
import { applyBankReplacement, authorizeBankReplacement, bankId, checkedBankReplacement } from './bank-replacement'
import { payAudit, payTransaction, type PayActor } from './context'
import { paySettings, paySettingsStorageId } from './settings'

const view = (row: PayBankReplacementSchedule): BankReplacementScheduleView => ({
  id: row.id, from: row.fromBankId, to: row.toBankId, runAt: row.runAt.toISOString(), status: row.status, reason: row.reason,
})

export function bankReplacementSchedules(actor: PayActor) {
  return payTransaction(async tx => {
    await authorizeBankReplacement(actor, tx)
    const rows = await tx.payBankReplacementSchedule.findMany({ orderBy: [{ runAt: 'desc' }, { id: 'desc' }], take: 30 })
    return { items: rows.map(view) }
  })
}

export function scheduleBankReplacement(actor: PayActor, input: Record<string, unknown>) {
  const from = bankId(input.from), to = bankId(input.to)
  const { fingerprint, scheduledAt } = input
  if (input.confirmed !== true || typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint) ||
      typeof scheduledAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(scheduledAt))
    throw new PayError('تأیید پیش‌نمایش و زمان معتبر لازم است', 422)
  const runAt = new Date(scheduledAt)
  const canonical = scheduledAt.length === 20 ? scheduledAt.slice(0, -1) + '.000Z' : scheduledAt
  if (!Number.isFinite(runAt.getTime()) || runAt.toISOString() !== canonical)
    throw new PayError('زمان جایگزینی معتبر نیست', 422)
  return payTransaction(async tx => {
    const settings = await authorizeBankReplacement(actor, tx)
    const token = await getRawToken(actor.req)
    const authAt = Number(token?.authAt)
    const authMethod = token?.authMethod
    if (!Number.isFinite(authAt) || authAt <= 0 || Number(token?.uid) !== actor.id ||
        typeof authMethod !== 'string' || !(LOGIN_METHODS as readonly string[]).includes(authMethod))
      throw new PayError('برای زمان‌بندی دوباره وارد حساب شوید', 403)
    if (runAt.getTime() <= Date.now() || runAt.getTime() > Date.now() + 30 * 86400000)
      throw new PayError('زمان جایگزینی باید در ۳۰ روز آینده باشد', 422)
    await checkedBankReplacement(tx, settings, from, to, fingerprint)
    if (await tx.payBankReplacementSchedule.count({ where: { fromBankId: from, status: 'QUEUED' } }))
      throw new PayError('جایگزینی دیگری برای این حساب در انتظار اجراست', 409)
    const row = await tx.payBankReplacementSchedule.create({ data: {
      id: randomUUID(), fromBankId: from, toBankId: to, fingerprint, actorId: actor.id, authorizedAt: new Date(authAt), authMethod, runAt,
    } })
    await enqueue('pay.bank-replacement', { id: row.id }, { dedupeKey: 'pay-bank-replacement:' + row.id, runAt }, tx)
    await payAudit(tx, actor, 'bank-replacement.schedule', row.id, { from, to, runAt: runAt.toISOString() })
    return view(row)
  })
}

export function cancelBankReplacement(actor: PayActor, id: unknown) {
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) throw new PayError('شناسهٔ برنامه معتبر نیست', 422)
  return payTransaction(async tx => {
    await authorizeBankReplacement(actor, tx)
    const claim = await tx.payBankReplacementSchedule.updateMany({
      where: { id, status: 'QUEUED' }, data: { status: 'CANCELLED', finishedAt: new Date() },
    })
    if (claim.count !== 1) throw new PayError('برنامه اجرا، لغو یا متوقف شده است', 409)
    await payAudit(tx, actor, 'bank-replacement.cancel', id)
    return { status: 'CANCELLED' }
  })
}

export async function executeBankReplacementSchedule(input: Record<string, unknown>) {
  const { id } = input
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) throw new Error('invalid bank replacement schedule id')
  let attempted = false
  try {
    return await updateJsonSetting(paySettingsStorageId, async (stored, tx) => {
      const row = await tx.payBankReplacementSchedule.findUniqueOrThrow({ where: { id } })
      if (row.status !== 'QUEUED') return { status: row.status }
      if (row.runAt > new Date()) throw new Error('bank replacement is not due')
      attempted = true
      const actor = row.authMethod && await resolveCurrentUser(row.actorId, row.authorizedAt.getTime(), tx, row.authMethod)
      if (!actor || !actorHasFullAccess(actor) || !currentAdminHasPermission(actor, 'gateways.manage') ||
          !currentAdminHasPermission(actor, 'mobocom-pay.manage') || await adminNeedsTwoFactor(actor, tx) ||
          !await userOpensSection('mobocom-pay', actor.id) || !await isModuleEnabled('mobocom-pay', tx))
        throw new PayError('مجوز ثبت‌کننده یا دسترسی موبوکام پی تغییر کرده است', 403)
      const settings = await paySettings.read(tx)
      const claim = await tx.payBankReplacementSchedule.updateMany({
        where: { id, status: 'QUEUED' }, data: { status: 'APPLIED', finishedAt: new Date() },
      })
      if (claim.count !== 1) throw new PayError('برنامه هم‌زمان تغییر کرد', 409)
      await applyBankReplacement(tx, stored, actor, settings, row.fromBankId, row.toBankId, row.fingerprint, id)
      return { status: 'APPLIED' }
    })
  } catch (error) {
    if (!attempted || !(error instanceof PayError) || error.status >= 500) throw error
    return payTransaction(async tx => {
      const claim = await tx.payBankReplacementSchedule.updateMany({
        where: { id, status: 'QUEUED' }, data: { status: 'BLOCKED', reason: error.message, finishedAt: new Date() },
      })
      const row = await tx.payBankReplacementSchedule.findUniqueOrThrow({ where: { id } })
      if (claim.count === 1) await payAudit(tx, { id: row.actorId, email: '' }, 'bank-replacement.blocked', id, { code: error.code })
      return { status: row.status }
    })
  }
}
