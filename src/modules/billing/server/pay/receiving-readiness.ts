import { PayError } from '@/modules/billing/domain/pay'
import type { PayReceivingReadiness, ReceivingReadinessCheck } from '@/modules/billing/domain/pay-receiving-readiness'
import { autoTransferConfig, isAutomaticTransfer } from '@/modules/billing/domain/auto-transfer'
import { applyGatewayPolicy, storedGatewayPolicy } from '@/modules/billing/domain/pay-gateway-access'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
import { smsSourceConfig } from '@/modules/billing/domain/pay-sms-source'
import { payTransaction, type PayActor } from './context'
import { sourceOperator } from './sms/admin'
import { baleCollectionContext } from './bale/collection-context'
import { collectionDisplayReady, inspectCollectionSmsSource } from './bale/sms-source-policy'
import { paySettings } from './settings'
import { assertMerchantAdministration } from './merchant-admin/access'
import { listCheckoutGateways } from '@/modules/billing/server/gateways'
import { eligiblePayGateways } from './gateway-options'
import { payCollectionBank } from './bank-destination'

const settingsUrl = '/admin/mobocom-pay/settings'
const merchantsUrl = '/admin/mobocom-pay/merchants'
const scopeError = () => new PayError('درگاه، حساب یا پایانهٔ انتخاب‌شده معتبر نیست', 422, 'PAY_READINESS_SCOPE_INVALID')
function numericId(value: string | null) {
  if (value === null) return undefined
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > 2147483647) throw scopeError()
  return Number(value)
}

/** Saved configuration only: same collection selector and SMS eligibility as checkout, no writes. */
export async function receivingReadiness(actor: PayActor, input: { gatewayId: string | null; terminalId: string | null; bankAccountId: string | null }): Promise<PayReceivingReadiness> {
  if (actor.machine) throw new PayError('بررسی آمادگی به نشست معتبر مدیر نیاز دارد', 403)
  return payTransaction(async tx => {
    const full = await sourceOperator(actor, tx)
    const gatewayId = numericId(input.gatewayId), bankAccountId = numericId(input.bankAccountId)
    if (input.terminalId !== null && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(input.terminalId)) throw scopeError()
    const [settings, gatewayRows, terminalRows] = await Promise.all([
      paySettings.read(tx),
      tx.gateway.findMany({ where: { provider: { in: ['CARD_TRANSFER', 'MOBOCOM_PAY'] } }, orderBy: [{ isDefault: 'desc' }, { id: 'asc' }], take: 101 }),
      tx.payTerminal.findMany({ where: { archivedAt: null }, select: { id: true, name: true, merchant: { select: { name: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 101 }),
    ])
    const gateway = gatewayId === undefined ? gatewayRows[0] ?? null : await tx.gateway.findUnique({ where: { id: gatewayId } })
    if (gatewayId !== undefined && (!gateway || !['CARD_TRANSFER', 'MOBOCOM_PAY'].includes(gateway.provider))) throw scopeError()
    const terminal = input.terminalId === null ? null : await tx.payTerminal.findFirst({ where: { id: input.terminalId, archivedAt: null }, include: { merchant: { include: { user: { select: { status: true } } } } } })
    if (input.terminalId && !terminal) throw scopeError()
    if (terminal) await assertMerchantAdministration(actor, terminal.merchant.userId, tx)
    const gateways = gatewayRows.slice(0, 100)
    if (gateway && !gateways.some(row => row.id === gateway.id)) gateways.push(gateway)
    const terminals = terminalRows.slice(0, 100).map(row => ({ id: row.id, name: row.name, merchantName: row.merchant.name }))
    if (terminal && !terminals.some(row => row.id === terminal.id)) terminals.push({ id: terminal.id, name: terminal.name, merchantName: terminal.merchant.name })
    const result: PayReceivingReadiness = {
      asOf: new Date().toISOString(), selection: { gatewayId: gateway?.id ?? null, terminalId: terminal?.id ?? null, bankAccountId: null },
      gateways: gateways.map(row => ({ id: row.id, name: row.name, active: row.active })), terminals, accounts: [],
      truncated: { gateways: gatewayRows.length > 100, terminals: terminalRows.length > 100, accounts: false, sources: false }, checks: [], outcome: null, sources: [],
    }
    if (!gateway) {
      if (bankAccountId !== undefined) throw scopeError()
      return result
    }
    const check = (id: ReceivingReadinessCheck['id'], status: ReceivingReadinessCheck['status'], message: string, href: string) => result.checks.push({ id, status, message, href })
    let config
    try { config = autoTransferConfig(gateway.config) }
    catch (error) {
      if (!(error instanceof PayError)) throw error
      check('GATEWAY', 'BLOCKED', 'تنظیمات مقصد یا روش تأیید این درگاه قابل خواندن نیست؛ آن را دوباره ذخیره کنید.', '/admin/gateways')
      result.outcome = { checkoutAvailable: false, automaticConfigured: false, manualFallback: false, message: 'تنظیمات درگاه نیاز به اصلاح دارد.' }
      return result
    }
    const automatic = isAutomaticTransfer(gateway)
    check('POLICY', settings.bale.enabled ? 'PASS' : automatic ? 'BLOCKED' : 'INFO', settings.bale.enabled ? 'سیاست مبلغ یکتا فعال است.' : automatic ? 'سیاست مبلغ یکتا و تطبیق پیامک غیرفعال است.' : 'سیاست مبلغ یکتا غیرفعال است؛ این درگاه دستی به آن نیاز ندارد.', settingsUrl + '#pay-sms-policy')
    check('GATEWAY', !gateway.active || automatic && !config.autoVerify ? 'BLOCKED' : config.autoVerify ? 'PASS' : 'INFO', !gateway.active ? 'درگاه غیرفعال است.' : config.autoVerify ? 'تأیید پیامکی برای همین درگاه فعال است.' : automatic ? 'این نوع درگاه به فعال بودن تأیید خودکار نیاز دارد.' : 'این درگاه روی بررسی دستی رسید تنظیم شده است.', '/admin/gateways')
    const ids = config.autoBankAccountId ? [config.autoBankAccountId] : settings.bankAccountIds
    const manualBank = automatic ? null : await payCollectionBank(tx, terminal ? settings.bankAccountIds : [])
    const accountRows = automatic ? await tx.bankAccount.findMany({
      where: { id: { in: ids } },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], take: 201,
    }) : manualBank ? [manualBank] : []
    const rows = accountRows.slice(0, 200)
    const pinned = automatic ? terminal?.bankAccountId : null
    const selectedId = pinned ?? bankAccountId ?? rows[0]?.id
    if (bankAccountId !== undefined && (pinned && bankAccountId !== pinned || !rows.some(row => row.id === bankAccountId))) throw scopeError()
    const bank = rows.find(row => row.id === selectedId)
    result.accounts = rows.map(row => ({ id: row.id, bankName: row.bankName, cardLast4: row.cardNumber.slice(-4), active: row.active && !row.archivedAt, dedicated: row.collectionUse === 'MOBOCOM_PAY' }))
    result.truncated.accounts = accountRows.length > 200
    result.selection.bankAccountId = bank?.id ?? null
    const accountUrl = bank ? settingsUrl + `?bankAccountId=${bank.id}#pay-sms-sources` : '/admin/bank-accounts'
    const displayReady = bank && (config.autoVerify ? collectionDisplayReady(bank, config.autoDisplay, terminal?.bankAccountId) : Boolean(bank.cardNumber || bank.accountNumber || bank.sheba))
    const purposeReady = bank && (automatic ? Boolean(terminal) || bank.collectionUse === 'MOBOCOM_PAY' : bank.collectionUse === 'GENERAL')
    const bankReady = Boolean(bank?.active && !bank.archivedAt && purposeReady && displayReady)
    check('ACCOUNT', bankReady ? 'PASS' : 'BLOCKED', !bank ? 'حساب مقصدی در محدودهٔ این درگاه و پایانه پیدا نشد.' : !bank.active || bank.archivedAt ? 'حساب مقصد غیرفعال یا بایگانی شده است.' : !purposeReady ? automatic ? 'دریافت خودکار فاکتور عادی سایت به حساب اختصاصی نیاز دارد.' : 'پرداخت دستی به حساب عمومی نیاز دارد.' : !displayReady ? 'شناسهٔ قابل نمایش مقصد کامل نیست؛ مقصد تعیین‌شدهٔ پایانه به نمایش شماره کارت نیاز دارد.' : 'حساب مقصد در محدودهٔ تنظیم‌شده قرار دارد و قابل نمایش است.', '/admin/bank-accounts')
    const poolCount = await tx.bankAccount.count({ where: { id: { in: ids }, active: true, archivedAt: null, ...(!terminal && { collectionUse: 'MOBOCOM_PAY' }) } })
    if (bank) {
      const sourceRows = await tx.paySmsSource.findMany({ where: { bankAccountId: bank.id }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 21 })
      result.truncated.sources = sourceRows.length > 20
      result.sources = await Promise.all(sourceRows.slice(0, 20).map(async source => {
        const inspection = await inspectCollectionSmsSource(tx, source, bank, bank.collectionUse === 'GENERAL' || poolCount > 1)
        const requiresTime = inspection.owner && terminal?.merchant.creditCurrency === 'USDT' && smsSourceConfig(JSON.parse(source.templateJson)).format !== 'EXTENDED_V1'
        return { id: source.id, label: source.label, active: source.active, verified: source.verified, canEdit: full || source.ownerUserId === actor.id, code: requiresTime ? 'SOURCE_TIME_PROOF_REQUIRED' : inspection.code }
      }))
    }
    let context: Awaited<ReturnType<typeof baleCollectionContext>> | undefined, failure = ''
    try { if (automatic && bank) {
      context = await baleCollectionContext(tx, gateway.id, undefined, terminal ? {} : undefined, { assignedBankAccountId: terminal?.bankAccountId, ...(bank && { fixedBankAccountId: bank.id }) })
    } } catch (error) { if (!(error instanceof PayError)) throw error; failure = error.message }
    let automaticConfigured = Boolean(config.autoVerify && context?.sms.length)
    if (automaticConfigured && terminal?.merchant.creditCurrency === 'USDT') {
      automaticConfigured = context!.sms.some(source => smsSourceConfig(JSON.parse(source.templateJson)).format === 'EXTENDED_V1')
    }
    const sourcePathOpen = settings.bale.enabled && gateway.active && bankReady
    check('SOURCE', !config.autoVerify ? 'INFO' : automaticConfigured ? 'PASS' : !sourcePathOpen ? 'NOT_RUN' : 'BLOCKED', !config.autoVerify ? 'این درگاه تأیید پیامکی ندارد؛ پیامک به‌تنهایی این روش را خودکار نمی‌کند.' : automaticConfigured ? 'منبع معتبر برای حساب و کاربرد انتخاب‌شده در قواعد سرور پیدا شد.' : !sourcePathOpen ? 'پس از رفع مانع سیاست مشترک، درگاه یا حساب مقصد، آمادگی پیامک در این مسیر بررسی می‌شود.' : terminal?.merchant.creditCurrency === 'USDT' && context?.sms.length ? 'پرداخت تتر به منبع زمان‌دار نیاز دارد؛ قالب سادهٔ SMS Forwarder کافی نیست.' : 'منبع فعال، بررسی‌شده و معتبر برای این مقصد آماده نیست؛ وضعیت منابع زیر را بررسی کنید.', accountUrl)
    let terminalReady = true
    if (terminal) {
      const merchant = terminal.merchant
      const policy = applyGatewayPolicy(applyGatewayPolicy([{ ref: `db:${gateway.id}` }], storedGatewayPolicy(merchant.gatewayPolicy)), storedGatewayPolicy(terminal.gatewayPolicy))
      const ownerAvailable = merchant.user.status === 'ACTIVE' && !await globalAuthenticationDenied(merchant.userId, new Date(), tx)
      const reason = !settings.incomingEnabled ? 'دریافت پرداخت‌های جدید در تنظیمات مشترک متوقف است.'
        : merchant.status !== 'ACTIVE' ? 'پذیرندگی فعال نیست.' : !terminal.active ? 'پایانه غیرفعال است.'
        : !ownerAvailable ? 'حساب کاربری پذیرنده در دسترس نیست.' : !policy.length ? 'این درگاه در سیاست پذیرنده یا پایانه مجاز نیست.'
        : automatic && !merchant.baleAllowed ? 'روش خودکار برای این پذیرنده مجاز نیست.'
        : automatic && !terminal.baleEnabled ? 'روش خودکار برای این پایانه فعال نیست.' : ''
      terminalReady = !reason
      check('TERMINAL', terminalReady ? 'PASS' : 'BLOCKED', reason || 'پذیرنده، پایانه و مجوز این درگاه فعال‌اند. محدودیت مبلغ در خود پرداخت بررسی می‌شود.', !settings.incomingEnabled ? settingsUrl + '#pay-receive-settings' : merchantsUrl)
    } else check('TERMINAL', 'INFO', 'فاکتور عادی سایت انتخاب شده است؛ تنظیمات پذیرنده و پایانه در این حالت دخالت ندارند.', merchantsUrl)
    const catalog = await listCheckoutGateways('IRR', tx, settings, terminal ? 'pay' : 'site', terminal?.bankAccountId)
    const available = terminal ? eligiblePayGateways(catalog, { merchant: terminal.merchant, terminal }, { creditCurrency: terminal.merchant.creditCurrency, hasBankAccount: Boolean(await payCollectionBank(tx, settings.bankAccountIds)) }) : eligiblePayGateways(catalog)
    const checkoutAvailable = Boolean(bankReady && terminalReady && available.some(item => item.ref === `db:${gateway.id}`) && (!automatic || context))
    const manualFallback = Boolean(checkoutAvailable && !automaticConfigured)
    result.outcome = {
      checkoutAvailable, automaticConfigured: checkoutAvailable && automaticConfigured, manualFallback,
      message: !checkoutAvailable ? failure || 'دریافت با این تنظیمات آماده نیست؛ موارد مسدود را اصلاح کنید.' : automaticConfigured ? 'پیکربندی دریافت و منبع پیامک آماده است؛ تأیید مالی به شواهد هر پرداخت وابسته است.' : 'شروع دریافت ممکن است، ولی مسیر تأیید خودکار آماده نیست؛ رسید باید دستی بررسی شود.',
    }
    return result
  })
}
