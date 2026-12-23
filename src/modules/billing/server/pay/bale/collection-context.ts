import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { PayError, type PayReceivingPolicy } from '@/modules/billing/domain/pay'
import { applyGatewayPolicy, type GatewayPolicy } from '@/modules/billing/domain/pay-gateway-access'
import { preferLiveSmsDestinations } from '@/modules/billing/domain/pay-sms-heartbeat'
import { paySettings } from '../settings'
import { sourceOwner } from './access'
import { autoTransferConfig, transferDisplayDefaults } from '@/modules/billing/domain/auto-transfer'
import { bankCutoverAllowed } from '../bank-cutover-history'
import { payCollectionBank } from '../bank-destination'
import { createHash } from 'node:crypto'
import { collectionDisplayReady, inspectCollectionSmsSource } from './sms-source-policy'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
export { smsCredentialsReady } from './sms-source-policy'

export async function smsGatewayAccountIds(tx: Prisma.TransactionClient, sharedAccountIds: number[]) {
  const gateways = await tx.gateway.findMany({
    where: { active: true, provider: { in: ['CARD_TRANSFER', 'MOBOCOM_PAY'] } },
    select: { config: true },
  })
  return new Set(gateways.flatMap(gateway => {
    try {
      const config = autoTransferConfig(gateway.config)
      if (!config.autoVerify) return []
      return config.autoBankAccountId ? [config.autoBankAccountId] : sharedAccountIds
    } catch (error) {
      if (error instanceof PayError) return []
      throw error
    }
  }))
}

type MerchantScope = { merchantUserId?: number; bankAccountId?: number | null }
type Destination = { gatewayConfig?: string; retainedCutover?: boolean; fixedBankAccountId?: number; assignedBankAccountId?: number | null; routingKey?: string; reserveTurn?: boolean }

/** Only a fresh automatic quote can move the cursor. The caller has locked
 * the invoice and writes the quote in this same transaction. */
async function reserveBankTurn(tx: Prisma.TransactionClient, gatewayId: number, pool: { bank: { id: number; sortOrder: number } }[]) {
  // Serialize even the first allocation where no cursor exists yet. Serializable
  // callers retry the complete transaction on a stale snapshot.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(1885432167, ${gatewayId}::integer)`
  const last = await tx.payBankRotation.findUnique({ where: { gatewayId } })
  const index = last ? pool.findIndex(({ bank }) => bank.sortOrder > last.lastSortOrder ||
    (bank.sortOrder === last.lastSortOrder && bank.id > last.lastBankAccountId)) : 0
  const next = index < 0 ? 0 : index
  const { bank } = pool[next]
  const position = { lastBankAccountId: bank.id, lastSortOrder: bank.sortOrder }
  await tx.payBankRotation.upsert({ where: { gatewayId }, create: { gatewayId, ...position }, update: position })
  return next
}

async function banksWithOpenQuoteCapacity<T extends { bank: { id: number } }>(
  tx: Prisma.TransactionClient, pool: T[], now: Date, limits: Readonly<Record<number, number>>, balance: boolean,
) {
  if (!(balance && pool.length > 1) && !pool.some(({ bank }) => Object.hasOwn(limits, bank.id))) return pool
  const load = await tx.payBaleCollection.groupBy({
    by: ['bankAccountId'],
    where: {
      bankAccountId: { in: pool.map(({ bank }) => bank.id) },
      activeInvoiceId: { not: null },
      status: 'PENDING',
      expiresAt: { gt: now },
      invoice: { status: 'UNPAID' },
    },
    _count: { _all: true },
  })
  const counts = new Map(load.map(row => [row.bankAccountId, row._count._all]))
  const count = ({ bank }: T) => counts.get(bank.id) ?? 0
  const available = pool.filter(candidate => count(candidate) < (limits[candidate.bank.id] ?? Infinity))
  if (!available.length)
    throw new PayError('ظرفیت درخواست‌های باز حساب‌های دریافت خودکار پر است؛ روش پرداخت دیگری انتخاب کنید', 503, 'PAY_BANK_ROTATION_CAPACITY')
  if (!balance || available.length === 1) return available
  const least = Math.min(...available.map(count))
  return available.filter(candidate => count(candidate) === least)
}

export function matchesFrozenSms(row: { sourceTypes: string; sourceBindings: string }, source: { id: string; version: number }) {
  try {
    const types: unknown = JSON.parse(row.sourceTypes)
    const bindings = JSON.parse(row.sourceBindings) as { sms?: { id: string; version: number }[] } | null
    return Array.isArray(types) && types.includes('SMS') && Array.isArray(bindings?.sms)
      && bindings.sms.some(binding => binding?.id === source.id && binding.version === source.version)
  } catch { return false }
}

export async function baleCollectionContext(tx: Prisma.TransactionClient, gatewayId?: number, proposedPolicy?: PayReceivingPolicy, merchant?: MerchantScope, destination: Destination = {}) {
  const stored = await paySettings.read(tx)
  const settings = proposedPolicy ? { ...stored, bale: proposedPolicy.bale, bankAccountIds: proposedPolicy.bankAccountIds } : stored
  const policy = settings.bale
  if (!await isModuleEnabled('mobocom-pay', tx))
    throw new PayError('دریافت کارت‌به‌کارت موبوکام فعال نیست', 503, 'BALE_COLLECTION_OFF')
  const gateway = gatewayId ? await tx.gateway.findUnique({ where: { id: gatewayId } }) : null
  const config = autoTransferConfig(destination.gatewayConfig ?? gateway?.config)
  if (!gateway?.active || !['MOBOCOM_PAY','CARD_TRANSFER'].includes(gateway.provider) ||
      (!config.autoVerify && (gateway.provider === 'MOBOCOM_PAY' || !merchant)))
    throw new PayError('درگاه باید به حساب اختصاصی پیامک متصل باشد', 503)
  if (!config.autoVerify && !policy.enabled)
    throw new PayError('مبلغ یکتا برای بررسی دستی فعال نیست', 503, 'BALE_COLLECTION_OFF')
  const ids = destination.retainedCutover && destination.fixedBankAccountId
    ? [destination.fixedBankAccountId]
    : config.autoBankAccountId ? [config.autoBankAccountId] : settings.bankAccountIds
  const selected = destination.fixedBankAccountId ?? destination.assignedBankAccountId
  const fallback = !config.autoVerify && merchant && !destination.assignedBankAccountId
    ? destination.fixedBankAccountId || merchant.bankAccountId
      ? await tx.bankAccount.findFirst({ where: { id: destination.fixedBankAccountId || merchant.bankAccountId!, active: true, collectionUse: 'GENERAL' } })
      : await payCollectionBank(tx, settings.bankAccountIds)
    : null
  const configuredPool = config.autoVerify
    ? await tx.bankAccount.findMany({ where: { id: { in: ids }, active: true, archivedAt: null, ...(!merchant && { collectionUse: 'MOBOCOM_PAY' }) }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
    : fallback ? [fallback] : []
  // The gateway catalog also serves reopen requests. Apply the hold only while issuing a fresh floating quote.
  const freshRotation = config.autoVerify && !config.autoBankAccountId && !selected && destination.reserveTurn
  const banks = selected ? configuredPool.filter(bank => bank.id === selected)
    : freshRotation ? configuredPool.filter(bank => !bank.automaticRoutingPaused)
    : configuredPool
  if (freshRotation && configuredPool.length && !banks.length)
    throw new PayError('گردش همهٔ حساب‌های دریافت خودکار متوقف شده است؛ روش پرداخت دیگری انتخاب کنید', 503, 'PAY_BANK_ROTATION_PAUSED')
  const configured = config.autoVerify && banks.length
    ? await tx.paySmsSource.findMany({ where: { bankAccountId: { in: banks.map(row => row.id) }, active: true, verified: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })
    : []
  const sources = await Promise.all(configured.map(async source => {
    const bank = banks.find(bank => bank.id === source.bankAccountId)!
    return { source, ...await inspectCollectionSmsSource(tx, source, bank, bank.collectionUse === 'GENERAL' || configuredPool.length > 1) }
  }))
  const candidates = banks.flatMap(bank => {
    const display = config.autoVerify ? config.autoDisplay : {
      ...transferDisplayDefaults(), cardNumber: Boolean(bank.cardNumber), accountNumber: !bank.cardNumber && !bank.sheba && Boolean(bank.accountNumber),
      iban: !bank.cardNumber && Boolean(bank.sheba), bankName: true, holderName: true,
    }
    if (!collectionDisplayReady(bank, display, destination.assignedBankAccountId)) return []
    const valid = sources.filter(({ source, owner }) => owner && source.bankAccountId === bank.id)
    return [{ bank, display, sms: valid.map(item => item.source), owner: valid[0]?.owner }]
  })
  const automatic = candidates.filter(candidate => candidate.sms.length > 0)
  // A pinned general account remains available for receipt review. Pinned
  // dedicated accounts and site invoices still require verified sources.
  const manual = destination.assignedBankAccountId
    ? candidates.filter(({ bank }) => bank.collectionUse === 'GENERAL')
    : candidates
  const now = new Date()
  const healthy = settings.preferHealthySms && destination.reserveTurn && !selected && automatic.length > 1
    ? preferLiveSmsDestinations(automatic, now)
    : automatic
  const available = freshRotation
    ? await banksWithOpenQuoteCapacity(tx, healthy, now, settings.bankOpenQuoteLimits, settings.balanceOpenQuotes)
    : healthy
  const pool = available.length || !merchant ? available : manual
  if (!pool.length) throw new PayError(banks.length && !merchant ? 'منبع پیامک معتبر و تأییدشده برای حساب‌های دریافت آماده نیست' : 'برای کارت‌به‌کارت یک حساب مقصد فعال و قابل نمایش لازم است', 503)
  const offset = destination.reserveTurn && available.length > 1
    ? await reserveBankTurn(tx, gateway.id, available)
    : destination.routingKey ? createHash('sha256').update(destination.routingKey).digest().readUInt32BE() % pool.length : 0
  const choice = pool[offset]
  const fallbackOwner = !choice.owner && merchant?.merchantUserId
    ? await tx.user.findFirst({ where: { id: merchant.merchantUserId, status: 'ACTIVE' }, select: { id: true, email: true } })
    : null
  const owner = choice.owner ?? (fallbackOwner && !await globalAuthenticationDenied(fallbackOwner.id, now, tx) ? fallbackOwner : null)
  return { ...choice, sourceTypes: config.autoSources, policy, settings, owner }
}
export async function baleGatewayReady(reader?: Prisma.TransactionClient, gatewayId?: number, proposedPolicy?: PayReceivingPolicy, checkout: 'site' | 'pay' = 'site', assignedBankAccountId?: number | null, pinnedAt?: Date): Promise<boolean> {
  const merchant = checkout === 'pay' ? {} : undefined
  const check = async (tx: Prisma.TransactionClient) => {
    try { return await baleCollectionContext(tx, gatewayId, proposedPolicy, merchant, { assignedBankAccountId }) }
    catch (error) {
      if (!(error instanceof PayError) || !merchant || !pinnedAt || !assignedBankAccountId || !gatewayId ||
          !await bankCutoverAllowed(tx, assignedBankAccountId, pinnedAt, gatewayId)) throw error
      return baleCollectionContext(tx, gatewayId, proposedPolicy, merchant, { assignedBankAccountId, fixedBankAccountId: assignedBankAccountId, retainedCutover: true })
    }
  }
  try { if (reader) await check(reader); else await db.$transaction(check); return true }
  catch (error) { if (error instanceof PayError) return false; throw error }
}

export async function terminalBankAccounts(tx: Prisma.TransactionClient, bankAccountId?: number, retainedIds: number[] = []) {
  const settings = await paySettings.read(tx)
  const banks = await tx.bankAccount.findMany({
    where: { removedAt: null, OR: [{ archivedAt: null }, { id: { in: retainedIds } }], ...(bankAccountId === undefined ? {} : { id: bankAccountId }) },
    select: { id: true, bankName: true, holderName: true, cardNumber: true, active: true, archivedAt: true, collectionUse: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  })
  const gateways = await tx.gateway.findMany({
    where: { active: true, provider: { in: ['MOBOCOM_PAY','CARD_TRANSFER'] } },
    select: { id: true, config: true, provider: true },
  })
  const scopes = gateways.flatMap(gateway => {
    try {
      const config = autoTransferConfig(gateway.config)
      if (!config.autoVerify && gateway.provider === 'CARD_TRANSFER')
        return [{ id: gateway.id, manual: true, accounts: settings.bankAccountIds }]
      return config.autoVerify && config.autoDisplay.cardNumber
        ? [{ id: gateway.id, manual: false, accounts: config.autoBankAccountId ? [config.autoBankAccountId] : settings.bankAccountIds }] : []
    } catch (error) {
      if (error instanceof PayError) return []
      throw error
    }
  })
  return Promise.all(banks.map(async ({ id, bankName, holderName, cardNumber, active, archivedAt, collectionUse }) => {
    const matching = scopes.filter(scope => scope.manual
      ? collectionUse === 'GENERAL' && (!scope.accounts.length || scope.accounts.includes(id))
      : scope.accounts.includes(id))
    let reason = archivedAt ? 'حساب بایگانی شده است؛ مقصد دیگری انتخاب کنید'
      : !active ? 'حساب غیرفعال است' : !cardNumber ? 'شماره کارت ثبت نشده است'
      : !matching.length ? 'یک درگاه فعال با این حساب و نمایش شماره کارت لازم است' : ''
    const gatewayRefs: { ref: string }[] = []
    if (!reason) {
      for (const gateway of matching) {
        if (gateway.manual || await baleGatewayReady(tx, gateway.id, settings, 'pay', id)) gatewayRefs.push({ ref: `db:${gateway.id}` })
      }
      if (!gatewayRefs.length) reason = 'سیاست دریافت خودکار یا منبع پیامک معتبر و تأییدشده آماده نیست'
    }
    return { id, bankName, holderName, cardLast4: cardNumber.slice(-4), eligible: !reason, reason, gatewayRefs }
  }))
}

export function terminalBankAccountIssue(
  account: Awaited<ReturnType<typeof terminalBankAccounts>>[number],
  merchantPolicy: GatewayPolicy,
  terminalPolicy: GatewayPolicy,
) {
  if (account.reason) return account.reason
  return applyGatewayPolicy(applyGatewayPolicy(account.gatewayRefs, merchantPolicy), terminalPolicy).length
    ? '' : 'درگاه سازگار با سیاست این پذیرنده و پایانه فعال نیست'
}
