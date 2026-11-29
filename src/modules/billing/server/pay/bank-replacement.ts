import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import type { BankReplacementPlan } from '@/modules/billing/domain/pay-bank-replacement'
import { PayError, type PaySettings } from '@/modules/billing/domain/pay'
import { autoTransferConfig } from '@/modules/billing/domain/auto-transfer'
import { applyGatewayPolicy, storedGatewayPolicy } from '@/modules/billing/domain/pay-gateway-access'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { sectionSettingsRevision, updateJsonSetting } from '@/modules/settings/server'
import { recordRevision } from '@/modules/content/server/revisions'
import { normalizePaySettings } from '@/modules/billing/domain/pay-policy'
import { baleCollectionContext } from './bale/collection-context'
import { smsAccountDigits } from './sms/account'
import { payCollectionBank } from './bank-destination'
import { payAudit, payContext, payTransaction, type PayActor } from './context'

import { paySettingsStorageId } from './settings'

export function bankId(value: unknown) {
  const id = Number(value)
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^[1-9]\d{0,9}$/.test(String(value)) || id > 2147483647)
    throw new PayError('حساب بانکی معتبر نیست', 422)
  return id
}

export async function authorizeBankReplacement(actor: PayActor, tx: Prisma.TransactionClient) {
  if (actor.machine) throw new PayError('نشست مدیر کل لازم است', 403)
  const admin = await requirePerm(actor.req, 'gateways.manage', tx)
  if (!admin || admin.id !== actor.id || !actorHasFullAccess(admin)) throw new PayError('جایگزینی حساب برای مدیر کل در دسترس است', 403)
  return (await payContext(actor, tx, 'mobocom-pay.manage')).settings
}

async function prepare(tx: Prisma.TransactionClient, settings: PaySettings, from: number, to: number) {
  if (from === to) throw new PayError('برای جایگزینی، حساب دیگری انتخاب کنید', 422)
  const [oldBank, newBank, terminals, gateways, sources, openPayments, pendingReceipts] = await Promise.all([
    tx.bankAccount.findUnique({ where: { id: from } }),
    tx.bankAccount.findUnique({ where: { id: to } }),
    tx.payTerminal.findMany({ where: { bankAccountId: from, archivedAt: null }, orderBy: { id: 'asc' }, select: {
      id: true, name: true, active: true, baleEnabled: true, gatewayPolicy: true,
      merchant: { select: { name: true, status: true, baleAllowed: true, gatewayPolicy: true } },
    } }),
    tx.gateway.findMany({ where: { provider: { in: ['CARD_TRANSFER', 'MOBOCOM_PAY'] } }, orderBy: { id: 'asc' },
      select: { id: true, name: true, provider: true, active: true, config: true } }),
    tx.paySmsSource.findMany({ where: { bankAccountId: to }, orderBy: { id: 'asc' },
      select: { id: true, version: true, active: true, verified: true, ownerUserId: true, bankCode: true } }),
    tx.payPayment.count({ where: { status: { in: ['PENDING', 'UNDER_REVIEW'] }, OR: [{ bankAccountId: from }, { assignedBankAccountId: from }],
      AND: [{ OR: [{ expiresAt: { gt: new Date() } }, { invoice: { receipts: { some: { status: 'PENDING' } } } }] }] } }),
    tx.paymentReceipt.count({ where: { bankAccountId: from, status: 'PENDING', invoice: { status: 'UNPAID' } } }),
  ])
  if (!oldBank || !newBank) throw new PayError('حساب مبدأ یا جایگزین پیدا نشد', 404)
  const defaultBank = !settings.bankAccountIds.length && await payCollectionBank(tx, [])
  const poolChanges = settings.bankAccountIds.includes(from) || Boolean(defaultBank && defaultBank.id === from)
  const next = poolChanges ? normalizePaySettings({ ...settings, bankAccountIds: settings.bankAccountIds.length
    ? [...new Set(settings.bankAccountIds.map(id => id === from ? to : id))] : [to] }) : settings
  const routes = gateways.flatMap(gateway => {
    try {
      const config = autoTransferConfig(gateway.config)
      const pinned = config.autoBankAccountId === from
      const pooled = poolChanges && !config.autoBankAccountId && config.autoVerify && settings.bankAccountIds.includes(from)
      if (!pinned && !pooled) return []
      const json = pinned ? JSON.stringify({ ...JSON.parse(gateway.config || '{}'), autoBankAccountId: to }) : gateway.config
      return [{ ...gateway, pinned, json, automatic: config.autoVerify }]
    } catch (error) {
      if (!(error instanceof PayError) && !(error instanceof SyntaxError)) throw error
      return []
    }
  })
  const accountSuffix = smsAccountDigits(newBank.accountNumber).slice(-5)
  const competing = accountSuffix && sources.length ? await tx.paySmsSource.findMany({
    where: { bankAccountId: { not: to }, active: true, verified: true, bankAccount: { active: true },
      bankCode: { in: [...new Set(sources.map(source => source.bankCode))] } },
    select: { bankCode: true, bankAccount: { select: { accountNumber: true } } },
  }) : []
  const ambiguousBanks = new Set(competing.filter(source => smsAccountDigits(source.bankAccount.accountNumber).endsWith(accountSuffix)).map(source => source.bankCode))
  const blocking: string[] = []
  if (!newBank.active || newBank.archivedAt) blocking.push('حساب جایگزین باید فعال باشد.')
  if (newBank.collectionUse !== oldBank.collectionUse) blocking.push('کاربرد حساب جایگزین باید با حساب فعلی یکسان باشد.')
  if (!newBank.cardNumber && terminals.length) blocking.push('با وجود پایانه‌های متصل، حساب جایگزین باید شمارهٔ کارت داشته باشد.')
  if (!routes.length && !terminals.length && !poolChanges) blocking.push('این حساب در مسیر دریافت موبوکام پی استفاده نمی‌شود.')
  const readyRoutes: { ref: string }[] = []
  let smsReady = false
  if (!blocking.length) {
    const activeAuto = routes.filter(route => route.active && route.automatic)
    const currentTargets = gateways.filter(gateway => gateway.active && !routes.some(route => route.id === gateway.id)).flatMap(gateway => {
      try {
        const config = autoTransferConfig(gateway.config)
        return config.autoVerify && (config.autoBankAccountId === to || !config.autoBankAccountId && next.bankAccountIds.includes(to))
          ? [{ ...gateway, json: gateway.config }] : []
      } catch (error) { if (error instanceof PayError) return []; throw error }
    })
    for (const route of [...activeAuto, ...currentTargets]) {
      try {
        const ctx = await baleCollectionContext(tx, route.id, next, {}, { fixedBankAccountId: to, gatewayConfig: route.json })
        const supported = ctx.sms.some(source => !ambiguousBanks.has(source.bankCode))
        if (supported) smsReady = true
        if (ctx.display.cardNumber && newBank.cardNumber && supported) readyRoutes.push({ ref: 'db:' + route.id })
        if (activeAuto.some(active => active.id === route.id) && !supported) {
          if (ctx.sms.some(source => ambiguousBanks.has(source.bankCode))) {
            blocking.push('پایان شمارهٔ حساب در منبع پیامک دیگری از همین بانک تکراری است.')
          } else throw new PayError('منبع آماده نیست')
        }
      } catch (error) {
        if (!(error instanceof PayError)) throw error
        if (activeAuto.some(active => active.id === route.id)) blocking.push('حساب و منبع پیامک جایگزین برای درگاه «' + route.name + '» آماده نیستند.')
      }
    }
    for (const terminal of terminals.filter(row => row.active && row.baleEnabled && row.merchant.baleAllowed && row.merchant.status === 'ACTIVE')) {
      const eligible = applyGatewayPolicy(applyGatewayPolicy(readyRoutes, storedGatewayPolicy(terminal.merchant.gatewayPolicy)), storedGatewayPolicy(terminal.gatewayPolicy))
      if (!eligible.length) blocking.push('درگاه آماده و سازگار برای پایانهٔ «' + terminal.name + '» پیدا نشد.')
    }
  }
  const warnings = [
    'پرداخت‌های موجود به مقصد جدید منتقل نمی‌شوند. پرداخت‌های شروع‌شده را از پروندهٔ فعلی پیگیری کنید.',
    'منابع پیامک قدیمی به حساب جدید منتقل نمی‌شوند؛ منابع از قبل تنظیم‌شدهٔ حساب جایگزین استفاده می‌شوند.',
  ]
  const fingerprint = createHash('sha256').update(JSON.stringify({
    settings: sectionSettingsRevision(settings),
    from: [from, oldBank.updatedAt ?? oldBank.archivedAt, oldBank.active, oldBank.collectionUse],
    to: [to, newBank.updatedAt ?? newBank.archivedAt, newBank.active, newBank.collectionUse, newBank.cardNumber, newBank.accountNumber, newBank.sheba],
    terminals, gateways, sources, blocking,
  })).digest('hex')
  const view: BankReplacementPlan = {
    from, to, fingerprint, blocking: [...new Set(blocking)], warnings, poolChanges, openPayments, pendingReceipts, smsReady,
    terminals: terminals.map(row => ({ id: row.id, name: row.name, merchant: row.merchant.name, active: row.active })),
    gateways: routes.map(route => ({ id: route.id, name: route.name, pinned: route.pinned })),
  }
  return { view, routes, next, terminals }
}

export function bankReplacementPreview(actor: PayActor, fromInput: unknown, toInput: unknown) {
  const from = bankId(fromInput), to = bankId(toInput)
  return payTransaction(async tx => (await prepare(tx, await authorizeBankReplacement(actor, tx), from, to)).view)
}

export async function checkedBankReplacement(tx: Prisma.TransactionClient, settings: PaySettings, from: number, to: number, fingerprint: string) {
  const planned = await prepare(tx, settings, from, to)
  if (planned.view.fingerprint !== fingerprint) throw new PayError('پیکربندی عوض شده است؛ پیش‌نمایش را تازه کنید', 409)
  if (planned.view.blocking.length) throw new PayError(planned.view.blocking[0], 409)
  return planned
}

export function replacePayBankAccount(actor: PayActor, input: Record<string, unknown>) {
  const from = bankId(input.from), to = bankId(input.to)
  if (input.confirmed !== true || typeof input.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(input.fingerprint))
    throw new PayError('ابتدا پیش‌نمایش را بررسی و جایگزینی را تأیید کنید', 422)
  const fingerprint = input.fingerprint
  return updateJsonSetting(paySettingsStorageId, async (stored, tx) =>
    applyBankReplacement(tx, stored, actor, await authorizeBankReplacement(actor, tx), from, to, fingerprint))
}

export async function applyBankReplacement(tx: Prisma.TransactionClient, stored: Record<string, unknown>,
  actor: Pick<PayActor, 'id' | 'email'> & { req?: PayActor['req'] }, settings: PaySettings, from: number, to: number,
  fingerprint: string, scheduleId?: string) {
    const { view, routes, next, terminals } = await checkedBankReplacement(tx, settings, from, to, fingerprint)
    for (const route of routes.filter(route => route.pinned)) {
      const changed = await tx.gateway.updateMany({ where: { id: route.id, config: route.config }, data: { config: route.json } })
      if (changed.count !== 1) throw new PayError('تنظیمات درگاه هم‌زمان عوض شد', 409)
    }
    if (terminals.length) {
      const changed = await tx.payTerminal.updateMany({ where: { id: { in: terminals.map(row => row.id) }, bankAccountId: from, archivedAt: null }, data: { bankAccountId: to } })
      if (changed.count !== terminals.length) throw new PayError('پایانه‌ها هم‌زمان تغییر کردند', 409)
    }
    if (view.poolChanges) {
      stored.bankAccountIds = next.bankAccountIds
      await recordRevision({ entityType: 'settings-mobocom-pay', entityId: 1,
        before: { value: JSON.stringify(settings) }, after: { value: JSON.stringify(next) }, actor, client: tx, strict: true })
    }
    await payAudit(tx, actor, 'bank-replacement', String(from), {
      to, pool: view.poolChanges, gateways: routes.filter(route => route.automatic).map(route => route.id),
      terminals: terminals.map(row => row.id), ...(scheduleId && { scheduleId }),
    })
    return view
}
