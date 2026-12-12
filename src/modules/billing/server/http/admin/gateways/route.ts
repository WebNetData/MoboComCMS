import { PayError } from '@/modules/billing/domain/pay'
import { autoTransferConfig } from '@/modules/billing/domain/auto-transfer'
import { baleGatewayReady } from '@/modules/billing/server/pay'
import { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import type { Permission } from '@/modules/identity/rbac'
import { installmentConfig, isGatewayUsable, isInstallmentGateway, maskSecret, PROVIDERS, providerMeta, testGateway, type GatewayRuntime } from '@/modules/billing/server/gateways'

/** Installment gateway settings from the form; an empty password keeps the stored one. */
function mergeConfig(previous: string | undefined, b: any): string {
  const current = installmentConfig(previous)
  const password = typeof b?.password === 'string' && b.password.trim() ? b.password.trim().slice(0, 200) : current.password
  const baseUrl = typeof b?.baseUrl === 'string' ? installmentConfig({ baseUrl: b.baseUrl }).baseUrl : current.baseUrl
  const installments = b?.installments !== undefined ? installmentConfig({ installments: b.installments }).installments : current.installments
  return JSON.stringify({ password, baseUrl, installments })
}
import { legacyNumber, normalizeCurrency, toMinor } from '@/shared/money'

function storedTransfer(config: string) {
  try { return autoTransferConfig(config) }
  catch (error) { if (error instanceof PayError) return null; throw error }
}

async function sanitize(g: any) {
  const transferProvider = ['CARD_TRANSFER', 'MOBOCOM_PAY'].includes(g.provider)
  const transfer = transferProvider ? storedTransfer(g.config) : null
  const automatic = g.provider === 'MOBOCOM_PAY' || transfer?.autoVerify
  const usable = transferProvider && !transfer ? false : automatic
    ? g.active && await baleGatewayReady(undefined, g.id)
    : isGatewayUsable(g)
  return {
    ...(transfer ?? {}),
    id: g.id,
    name: g.name,
    provider: g.provider,
    providerLabel: providerMeta(g.provider).label,
    fiat: g.fiat,
    currencies: g.currencies,
    feePercent: g.feeBps ? g.feeBps / 100 : g.feePercent,
    minAmount: g.minAmountMinor ? legacyNumber(g.minAmountMinor, g.fiat) : g.minAmount,
    instructions: g.instructions,
    active: g.active,
    isDefault: g.isDefault,
    sortOrder: g.sortOrder,
    apiKeyMasked: maskSecret(g.apiKey),
    secretMasked: maskSecret(g.secretKey),
    hasApiKey: Boolean(g.apiKey),
    hasSecret: Boolean(g.secretKey),
    accountUser: g.accountUser || '',
    ...(isInstallmentGateway(g.provider) ? (() => { const c = installmentConfig(g.config); return { baseUrl: c.baseUrl, installments: c.installments, hasPassword: Boolean(c.password) } })() : {}),
    usable,
  }
}

export async function GET(req: NextRequest) {
  const admin = await requirePerm(req, 'gateways.manage' as Permission)
  if (!admin) return err('forbidden', 403)
  const rows = await db.gateway.findMany({ orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }] })
  return ok({ providers: PROVIDERS, gateways: await Promise.all(rows.map(sanitize)), bankAccounts: await db.bankAccount.findMany({ where: { removedAt: null }, select: { id:true,bankName:true,holderName:true,collectionUse:true,active:true },orderBy:{id:'asc'} }) })
}

async function handlePOST(req: NextRequest) {
  const admin = await requirePerm(req, 'gateways.manage' as Permission)
  if (!admin) return err('forbidden', 403)
  const b = await req.json().catch(() => null)
  const name = String(b?.name || '').trim()
  if (!name) return err('gateway name is required')
  const requestedProvider = String(b?.provider || 'PLISIO').toUpperCase()
  const provider = PROVIDERS.some((item) => item.key === requestedProvider) ? requestedProvider : 'PLISIO'
  const transfer = ['CARD_TRANSFER','MOBOCOM_PAY'].includes(provider) ? autoTransferConfig(b) : null
  if (provider === 'MOBOCOM_PAY' && !transfer?.autoVerify) return err('برای ثبت این نوع درگاه، تأیید خودکار را فعال کنید')
  const makeDefault = b?.isDefault === true

  const fiat = provider === 'FRENZYEX' ? 'TMN' : provider === 'CARD_TRANSFER' || provider === 'MELLAT' || provider === 'MOBOCOM_PAY' || isInstallmentGateway(provider) ? 'IRR' : normalizeCurrency(b?.fiat || 'USD')
  const feeBps = provider === 'MOBOCOM_PAY' || provider === 'CARD_TRANSFER' && autoTransferConfig(b).autoVerify ? 0 : Math.max(0, Math.min(10000, Math.round((Number(b?.feePercent) || 0) * 100)))
  let minAmountMinor: bigint
  try { minAmountMinor = toMinor(String(b?.minAmount ?? '0'), fiat) } catch (e) { return err(e instanceof Error ? e.message : 'invalid minimum') }
  const gw = await db.$transaction(async tx => {
    if (makeDefault) await tx.gateway.updateMany({ data: { isDefault: false } })
    return tx.gateway.create({
    data: {
      name,
      provider,
      apiKey: transfer ? '' : String(b?.apiKey || '').trim(),
      secretKey: transfer ? '' : String(b?.secretKey || '').trim(),
      accountUser: transfer ? '' : String(b?.accountUser || '').trim().slice(0, 100),
      config: transfer ? JSON.stringify(transfer) : isInstallmentGateway(provider) ? mergeConfig('{}', b) : '{}',
      fiat,
      currencies: String(b?.currencies || '').trim(),
      feePercent: feeBps / 100,
      feeBps,
      minAmount: legacyNumber(minAmountMinor, fiat),
      minAmountMinor,
      instructions: String(b?.instructions || ''),
      active: b?.active !== false,
      isDefault: makeDefault,
      sortOrder: Number(b?.sortOrder) || 0,
    },
    })
  })
  return ok(await sanitize(gw))
}

async function handlePATCH(req: NextRequest) {
  const admin = await requirePerm(req, 'gateways.manage' as Permission)
  if (!admin) return err('forbidden', 403)
  const b = await req.json().catch(() => null)
  const id = Number(b?.id)
  if (!id) return err('invalid id')

  const data: Record<string, unknown> = {}
  for (const k of ['name', 'fiat', 'currencies', 'instructions']) {
    if (typeof b?.[k] === 'string') data[k] = k === 'fiat' ? b[k].toUpperCase() : b[k]
  }
  if (PROVIDERS.some((item) => item.key === b?.provider)) {
    data.provider = b.provider
    if (b.provider === 'FRENZYEX') data.fiat = 'TMN'
    if (b.provider === 'CARD_TRANSFER' || b.provider === 'MELLAT' || b.provider === 'MOBOCOM_PAY' || isInstallmentGateway(b.provider)) data.fiat = 'IRR'
  }
  if (typeof b?.accountUser === 'string') data.accountUser = b.accountUser.trim().slice(0, 100)
  if (b?.feePercent !== undefined) {
    const feeBps = Math.max(0, Math.min(10000, Math.round((Number(b.feePercent) || 0) * 100)))
    data.feeBps = feeBps
    data.feePercent = feeBps / 100
  }
  if (b?.sortOrder !== undefined) data.sortOrder = Number(b.sortOrder) || 0
  if (b?.active !== undefined) data.active = Boolean(b.active)
  // credentials: empty string = keep the stored value
  if (typeof b?.apiKey === 'string' && b.apiKey.trim() !== '') data.apiKey = b.apiKey.trim()
  if (typeof b?.secretKey === 'string' && b.secretKey.trim() !== '') data.secretKey = b.secretKey.trim()

  const current = await db.gateway.findUnique({ where: { id }, select: { fiat: true, minAmount: true, provider: true, config: true } })
  if (!current) return err('not found', 404)
  if (data.provider && data.provider !== current.provider && await db.payBaleCollection.count({ where: { gatewayId: id } })) return err('نوع درگاه دارای سابقهٔ پرداخت قابل تغییر نیست؛ درگاه تازه بسازید', 409)
  const targetProvider = String(data.provider || current.provider)
  if (['CARD_TRANSFER', 'MOBOCOM_PAY'].includes(targetProvider)) {
    const previous = storedTransfer(current.provider === targetProvider ? current.config : '{}')
    if (!previous && typeof b.autoVerify !== 'boolean') return err('تنظیمات مدل پرداخت و حساب مقصد را دوباره ذخیره کنید')
    const transfer = autoTransferConfig({ ...(previous ?? {}), ...b })
    data.config = JSON.stringify(transfer)
    data.fiat = 'IRR'
    if (targetProvider === 'MOBOCOM_PAY') Object.assign(data, { apiKey: '', secretKey: '', accountUser: '' })
    if (targetProvider === 'MOBOCOM_PAY' || transfer.autoVerify) Object.assign(data, { feeBps: 0, feePercent: 0 })
  }
  if (isInstallmentGateway(String(b?.provider || current.provider))) data.config = mergeConfig(current.config, b)
  const effectiveProvider = String(b?.provider || '') === 'FRENZYEX' ? 'FRENZYEX' : undefined
  const effectiveFiat = targetProvider === 'MOBOCOM_PAY' ? 'IRR' : effectiveProvider === 'FRENZYEX' ? 'TMN' : normalizeCurrency(b?.fiat ?? current.fiat)
  if ((b?.fiat !== undefined || targetProvider === 'MOBOCOM_PAY') && effectiveFiat !== current.fiat && b?.minAmount === undefined) {
    return err('changing gateway currency requires an explicit minimum amount')
  }
  if (b?.minAmount !== undefined) {
    try {
      const minor = toMinor(String(b.minAmount), effectiveFiat)
      data.minAmountMinor = minor
      data.minAmount = legacyNumber(minor, effectiveFiat)
    } catch (e) { return err(e instanceof Error ? e.message : 'invalid minimum') }
  }

  const gw = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Gateway" WHERE id = ${id} FOR UPDATE`
    const stored = await tx.gateway.findUnique({ where: { id } })
    if (!stored) throw new PayError('درگاه یافت نشد', 404)
    if ((['provider', 'fiat', 'feeBps', 'feePercent', 'minAmountMinor'] as const).some(key => data[key] !== undefined && data[key] !== stored[key]) ||
      typeof data.instructions === 'string' && !data.instructions.trim() ||
      typeof data.config === 'string' && targetProvider === 'CARD_TRANSFER' && autoTransferConfig(data.config).autoVerify) {
      if (await tx.invoice.count({ where: { gatewayId: id, status: { in: ['UNPAID', 'DRAFT'] }, storeDeposit: { isNot: null } } })) {
        throw new PayError('این درگاه ماندهٔ پرداخت‌نشدهٔ بیعانه دارد. پس از تسویه یا ابطال فاکتورها آن را تغییر دهید.', 409)
      }
    }
    if (b?.isDefault === true) {
      await tx.gateway.updateMany({ data: { isDefault: false } })
      data.isDefault = true
    }
    return tx.gateway.update({ where: { id }, data })
  })
  return ok(await sanitize(gw))
}

export async function DELETE(req: NextRequest) {
  const admin = await requirePerm(req, 'gateways.manage' as Permission)
  if (!admin) return err('forbidden', 403)
  const id = Number(req.nextUrl.searchParams.get('id'))
  if (!id) return err('invalid id')
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Gateway" WHERE id = ${id} FOR UPDATE`
    if (!await tx.gateway.findUnique({ where: { id }, select: { id: true } })) return err('not found', 404)
    const used = await tx.payment.count({ where: { gatewayId: id } }) + await tx.payBaleCollection.count({ where: { gatewayId: id } }) +
      await tx.storeOrderDeposit.count({ where: { invoice: { gatewayId: id } } })
    if (used > 0) {
      await tx.gateway.update({ where: { id }, data: { active: false } })
      return ok({ deactivated: true, reason: 'gateway has payments or deposits — deactivated instead of deleted' })
    }
    await tx.invoice.updateMany({ where: { gatewayId: id }, data: { gatewayId: null } })
    await tx.order.updateMany({ where: { gatewayId: id }, data: { gatewayId: null } })
    await tx.gateway.delete({ where: { id } })
    return ok({ deleted: true })
  })
}

async function handlePUT(req: NextRequest) {
  // connection test
  const admin = await requirePerm(req, 'gateways.manage' as Permission)
  if (!admin) return err('forbidden', 403)
  const b = await req.json().catch(() => null)
  const id = Number(b?.id)
  if (!id) return err('invalid id')
  const gw = await db.gateway.findUnique({ where: { id } })
  if (!gw) return err('not found', 404)

  const runtime: GatewayRuntime = {
    id: gw.id,
    name: gw.name,
    provider: b?.provider || gw.provider,
    apiKey: typeof b?.apiKey === 'string' && b.apiKey.trim() ? b.apiKey.trim() : gw.apiKey,
    secretKey: typeof b?.secretKey === 'string' && b.secretKey.trim() ? b.secretKey.trim() : gw.secretKey,
    accountUser: typeof b?.accountUser === 'string' && b.accountUser.trim() ? b.accountUser.trim() : gw.accountUser,
    config: gw.provider === 'CARD_TRANSFER' ? JSON.stringify(autoTransferConfig({ ...autoTransferConfig(gw.config), ...b })) : isInstallmentGateway(String(b?.provider || gw.provider)) ? mergeConfig(gw.config, b) : gw.config,
    fiat: gw.fiat,
    currencies: gw.currencies,
    feePercent: gw.feeBps ? gw.feeBps / 100 : gw.feePercent,
    feeBps: gw.feeBps || Math.round((gw.feePercent || 0) * 100),
    minAmount: gw.minAmountMinor ? legacyNumber(gw.minAmountMinor, gw.fiat) : gw.minAmount,
    minAmountMinor: gw.minAmountMinor || toMinor(gw.minAmount || 0, gw.fiat),
    instructions: typeof b?.instructions === 'string' ? b.instructions : gw.instructions,
  }
  const res = await testGateway(runtime)
  return ok(res)
}

export async function POST(req: NextRequest) {
  try { return await handlePOST(req) } catch (error) { if (error instanceof PayError) return err(error.message, error.status); throw error }
}

export async function PATCH(req: NextRequest) {
  try { return await handlePATCH(req) } catch (error) { if (error instanceof PayError) return err(error.message, error.status); throw error }
}

export async function PUT(req: NextRequest) {
  try { return await handlePUT(req) } catch (error) { if (error instanceof PayError) return err(error.message, error.status); throw error }
}
