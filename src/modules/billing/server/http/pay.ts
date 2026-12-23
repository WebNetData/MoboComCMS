import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { apiOk, apiErr } from '@/modules/public-api/server/v1'
import { loadMaintenance } from '@/modules/site/server/maintenance'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { linkPaySupportTicket } from '../pay/support-ticket'
import { payFinancialRefundRows, payFinancialTransactionRows, payLedgerDiscrepancies } from '../pay/financial-report'
import { changeMerchantPaymentLifecycle } from '../pay/payment-lifecycle'
import { payRefundQueue, reviewPayRefund } from '../pay/refunds'
import { executePayRefund } from '../pay/refund-execution'
import { readInternalPayOrder, saveInternalPayOrder } from '../pay/internal-order'
import { saveTerminalCheckoutBrand } from '../pay/checkout-presentation'
import { checkoutFunnel } from '../pay/checkout-funnel'
import { payGatewayHealth } from '../pay/gateway-health'
import { changeMerchantPayPeriod, merchantPayPeriod } from '../pay/merchant-period'
import { adminReceivingUsage, readReceivingUsage, saveReceivingLimit } from '../pay/receiving-limit'
import { bankReplacementSchedules, cancelBankReplacement, scheduleBankReplacement } from '../pay/bank-replacement-schedule'
import { diagnosePayForwarder } from '../pay/sms/diagnostic'
import { configureSmsHeartbeat } from '../pay/sms/heartbeat'
import { adminPayCustomerHistory } from '../pay/admin-customer-history'
import { payReceiptRetentionStatus } from '../pay/receipt-retention'
import { updateJsonSetting, sectionSettingsRevision } from '@/modules/settings/server'
import { auditAdminStrict } from '@/platform/audit/server'
import { recordRevision } from '@/modules/content/server/revisions'
import { normalizePaySettings, text } from '@/modules/billing/domain/pay-policy'
import { PayError, type PayPaymentView } from '@/modules/billing/domain/pay'
import { listCheckoutGateways } from '@/modules/billing/server/gateways'
import { requirePayPayer, payReceipts, reviewPayReceipt, previewPayStatement, statementAccounts } from '@/modules/billing/server/pay'
import { previewWalletResolution, confirmWalletResolution } from '@/modules/billing/server/pay'
import { payFxReadiness } from '@/modules/billing/server/pay'
import { bankReplacementPreview, replacePayBankAccount, payActionAlerts, receivingReadiness, payFinancialPeriod, changePayFinancialPeriod, readDiscrepancyCases, saveDiscrepancyCase } from '@/modules/billing/server/pay'
import { payCenterGet, payCenterWrite } from './pay-center'
import {
  applyPayMerchant,
  enrollMerchant,
  merchantDirectory, merchantAdminDetail, manageMerchant,
  createTerminal,
  changeTerminal,
  changeMerchant,
  saveMerchantFeeShare,
  createPayPayment,
  reportPayReference,
  acceptBankEvent,
  createPayQuote,
  requestPaySettlement,
  decidePaySettlement,
  checkoutView,
  payOverview,
  payList,
  payPaymentById,
  adminPayOverview,
  adminPayPayments,
  adminPayPaymentDetails,
  smsSettingsImpact,
  terminalSettingsImpact,
  payFinancialReport,
  settlementView,
  merchantView,
  terminalView,
  payActor,
  payContext,
  isPaySerializationConflict,
  bankFeedReady,
  paySettings,
  botIntegrations, saveBotIntegration, botDeliveries, recoverBotDelivery, saveBotRouting, botOperations, botOperationDetail, payGatewayOptions,
  adminGatewayAccess, saveGatewayAccess, terminalGatewayOptions,
  adminTerminalKeys, changeAdminTerminalKey,
  smsSources, saveSmsSource,
  transferMonitor, transferReviewQueue, transferReviewDetail, transferReviewSearch, transferCollectionReview, decideTransferReview,
} from '@/modules/billing/server/pay'

export function payHttpFailure(error: unknown) {
  if (error instanceof PayError || error instanceof JsonBodyError)
    return apiErr(error.message, error.status, error instanceof PayError ? error.code : 'INVALID_BODY')
  if ((error as { code?: string })?.code === 'P2002')
    return apiErr('این داده قبلاً ثبت شده است', 409, 'PAY_CONFLICT')
  if (isPaySerializationConflict(error))
    return apiErr('درخواست هم‌زمان تغییر کرده؛ با همان کلید تکرار کنید', 409, 'PAY_RETRY')
  return apiErr('سرویس در دسترس نیست؛ کمی بعد دوباره تلاش کنید', 503, 'PAY_UNAVAILABLE')
}
async function limited(key: string, count = 120) {
  if (!(await rateLimitStrict(key, count, 60000)).ok)
    throw new PayError('تعداد درخواست زیاد است؛ کمی بعد دوباره تلاش کنید', 429)
}
function csv(items: unknown[], total: number, options?: { filename: string; columns?: string[] }) {
  const columns = options?.columns ?? (items.length ? Object.keys(items[0] as object) : ['id'])
  const cell = (v: unknown) =>
    '"' +
    (v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''))
      .replace(/^[=+\-@\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"'
  const content =
    '\ufeff' +
    [
      columns.map(cell).join(','),
      ...items.map((row) => columns.map((key) => cell((row as Record<string, unknown>)[key])).join(',')),
    ].join('\r\n')
  return new NextResponse(content, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${options?.filename ?? 'mobocom-pay.csv'}"`,
      'cache-control': 'no-store',
      'x-total-count': String(total),
      'x-export-limit': '1000',
    },
  })
}
async function financialReportResponse(req: NextRequest, actor: Awaited<ReturnType<typeof payActor>>, scope: 'admin' | 'merchant') {
  const params = req.nextUrl.searchParams
  if (params.get('section') === 'checkout-funnel') {
    const report = await checkoutFunnel(actor, scope, params)
    if (params.get('format') === 'csv') {
      return csv([{ from: report.from, to: report.to, ...report.counts }], 1, {
        filename: `mobocom-pay-funnel-${report.from}-${report.to}.csv`,
        columns: ['from', 'to', 'issued', 'opened', 'observedOpened', 'verified', 'started', 'paid', 'awaiting'],
      })
    }
    return apiOk(report)
  }
  if (params.get('section') === 'ledger-discrepancies') {
    const report = await payLedgerDiscrepancies(actor, scope, params)
    if (params.get('format') !== 'csv') return apiOk(report)
    return csv(report.items, report.total, {
      filename: `mobocom-pay-ledger-discrepancies-${report.from}-${report.to}.csv`,
      columns: ['paymentId', 'order', 'invoice', 'expectedRial', 'walletTxId', 'invoiceMismatch', 'paymentProofMissing', 'walletMismatch'],
    })
  }
  if (params.get('format') === 'csv' && params.get('section') === 'refunds') {
    const report = await payFinancialRefundRows(actor, scope, params)
    return csv(report.items, report.total, {
      filename: `mobocom-pay-refunds-${report.from}-${report.to}.csv`,
      columns: ['refundId', 'paymentId', 'order', 'invoice', 'completedAt', 'amountRial', 'walletTxId', 'reference'],
    })
  }
  if (params.get('format') === 'csv' && params.get('section') === 'transactions') {
    const report = await payFinancialTransactionRows(actor, scope, params)
    return csv(report.items, report.total, {
      filename: `mobocom-pay-transactions-${report.from}-${report.to}.csv`,
      columns: ['paymentId', 'invoice', 'order', 'terminal', 'paidAt', 'grossRial', 'feeRial', 'netRial', 'walletCredit', 'walletCurrency', 'url'],
    })
  }
  const report = await payFinancialReport(actor, scope, params)
  if (params.get('format') === 'csv') {
    const section = params.get('section')
    if (section === 'closing' || section === 'settlements') {
      const closing = section === 'closing'
      const rows = (closing ? report.closing : report.settlements).map(row => ({ from: report.from, to: report.to, ...row }))
      const columns = closing
        ? ['from', 'to', 'currency', 'credited', 'paid', 'difference']
        : ['from', 'to', 'currency', 'status', 'count', 'sourceAmount']
      return csv(rows, rows.length, { filename: `mobocom-pay-${section}-${report.from}-${report.to}.csv`, columns })
    }
    const rows = report.terminalId ? report.days.map(row => ({ terminalId: report.terminalId, ...row })) : report.days
    return csv(rows, rows.length, { filename: `mobocom-pay-daily-${report.from}-${report.to}.csv` })
  }
  return apiOk(report)
}
function machinePayment(row: PayPaymentView): PayPaymentView {
  if (row.status === 'UNDER_REVIEW') return { ...row, status: 'PENDING', reviewStatus: 'UNDER_REVIEW' }
  if (row.status === 'CANCELLED') return { ...row, status: 'EXPIRED' }
  return row
}
export async function payHttp(req: NextRequest, context: { params: Promise<{ resource: string[] }> }) {
  try {
    const parts = (await context.params).resource,
      resource = parts[0],
      legacyMachine = req.nextUrl.pathname.startsWith('/api/v1/'),
      machine = legacyMachine || req.nextUrl.pathname.startsWith('/api/v2/')
    const actor = await payActor(req, machine)
    if ((await loadMaintenance())['mobocom-pay']?.enabled && !(await requirePerm(req, 'mobocom-pay.manage')))
      throw new PayError('این بخش در حال به‌روزرسانی است', 503)
    await limited(actor.terminalKey ? 'pay-terminal-key:' + actor.terminalKey.id : 'pay:' + actor.id)
    if (actor.terminalKey) {
      const payment = resource === 'payments' && (req.method === 'POST' && parts.length === 1 || req.method === 'GET' && parts.length === 2)
      const catalogue = req.method === 'GET' && resource === 'terminals' && parts.length === 3 && parts[2] === 'gateways'
      if (!payment && !catalogue) throw new PayError('این عملیات در دسترسی کلید پایانه نیست', 403, 'PAY_TERMINAL_KEY_SCOPE')
    }
    if (req.method === 'GET') { const center = await payCenterGet(req, actor, resource); if (center) return center }
    if (!machine && parts.length === 1 && resource === 'financial-periods') {
      if (req.method === 'GET') {
        const params = req.nextUrl.searchParams
        const result = await merchantPayPeriod(actor, params)
        if (params.get('format') !== 'snapshot') return apiOk(result)
        const snapshot = params.has('revision') ? result.selectedSnapshot : result.period?.snapshot
        if (!snapshot || !result.period) throw new PayError('نسخهٔ بسته‌شدهٔ گزارش پیدا نشد', 404)
        const version = params.get('revision') ?? String(result.period.version)
        return new Response(JSON.stringify({ version: Number(version), report: snapshot }, null, 2), {
          headers: {
            'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store',
            'Content-Disposition': `attachment; filename="mobocom-pay-period-${snapshot.from}-${snapshot.to}-v${Number(version)}.json"`,
            'X-Content-Type-Options': 'nosniff',
          },
        })
      }
      if (req.method === 'POST') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        return apiOk(await changeMerchantPayPeriod(actor, await readJsonObject(req, 4096)))
      }
    }
    if (parts.length === 3 && resource === 'terminals' && parts[2] === 'gateways' && !legacyMachine && req.method === 'GET') {
      const amounts = req.nextUrl.searchParams.getAll('amountRial')
      if (amounts.length > 1) throw new PayError('مبلغ فقط یک‌بار قابل ارسال است', 422)
      return apiOk(await terminalGatewayOptions(actor, parts[1], amounts[0]))
    }
    if (parts.length === 2 && resource === 'payments' && req.method === 'GET') {
      const payment = await payPaymentById(actor, parts[1])
      return apiOk(machine ? machinePayment(payment) : payment)
    }
    if (!machine && parts.length === 2 && resource === 'internal-orders') {
      if (!/^[A-Za-z0-9_-]{32}$/.test(parts[1])) throw new PayError('شناسهٔ پرداخت معتبر نیست', 422)
      if (req.method === 'GET') return apiOk(await readInternalPayOrder(actor, parts[1]))
      if (req.method === 'PATCH') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        return apiOk(await saveInternalPayOrder(actor, parts[1], await readJsonObject(req, 8192)))
      }
    }
    if (!machine && parts.length === 2 && resource === 'payments' && req.method === 'PATCH') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      const { action } = await readJsonObject(req, 1024)
      if (!/^[A-Za-z0-9_-]{32}$/.test(parts[1]) || action !== 'cancel' && action !== 'replace')
        throw new PayError('پرداخت یا اقدام معتبر نیست', 422)
      const changed = await changeMerchantPaymentLifecycle(actor, parts[1], action)
      return apiOk(await payPaymentById(actor, changed.id))
    }
    if (parts.length !== 1) return apiErr('پیدا نشد', 404)
    if (req.method === 'GET') {
      if (!machine && resource === 'receiving-usage') {
        const usage = await readReceivingUsage(actor)
        return req.nextUrl.searchParams.get('format') === 'csv'
          ? csv([usage], 1, { filename: `mobocom-pay-receiving-${usage.day}.csv` })
          : apiOk(usage)
      }
      if (!machine && resource === 'reports') return await financialReportResponse(req, actor, 'merchant')
      if (!machine && resource === 'bot-integrations') return apiOk({ items: await botIntegrations(actor), gateways: await payGatewayOptions() })
      if (!machine && resource === 'bot-operations') return apiOk(req.nextUrl.searchParams.get('id') ? await botOperationDetail(actor, req.nextUrl.searchParams.get('id')!) : await botOperations(actor, Object.fromEntries(req.nextUrl.searchParams)))
      if (!machine && resource === 'bot-deliveries') return apiOk({ items: await botDeliveries(actor) })
      if (resource === 'overview') {
        const overview = await payOverview(actor)
        const versioned = { ...overview, payments: overview.payments.map(machinePayment) }
        return apiOk(legacyMachine ? { ...versioned, rails: overview.rails.filter(r => ['IRR_BANK','TRX_TRON','USDT_TRON'].includes(r.id)) } : machine ? versioned : overview)
      }
      if (resource === 'terminals') return apiOk({ items: (await payOverview(actor)).terminals })
      if (resource === 'payments' || resource === 'settlements') {
        const page = await payList(actor, resource, req.nextUrl.searchParams)
        const items = machine && resource === 'payments' ? (page.items as PayPaymentView[]).map(machinePayment) : page.items
        return req.nextUrl.searchParams.get('format') === 'csv' ? csv(items, page.total) : apiOk({ ...page, items })
      }
    }
    const input = await readJsonObject(req, 12000)
    const center = await payCenterWrite(actor, resource, req.method, input)
    if (center) return center
    if (!machine && req.method === 'POST' && resource === 'bot-routing') return apiOk(await saveBotRouting(actor, input))
    if (!machine && req.method === 'POST' && resource === 'bot-integrations') return apiOk(await saveBotIntegration(actor, input))
    if (!machine && req.method === 'POST' && resource === 'bot-deliveries') return apiOk(await recoverBotDelivery(actor, input))
    if (req.method === 'POST') {
      if (resource === 'merchant' && !machine) {
        if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host'))) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        await limited('pay-application:' + actor.id, 5)
        return apiOk(await applyPayMerchant(actor, input))
      }
      if (resource === 'terminals') return apiOk(terminalView(await createTerminal(actor, input)), 201)
      if (resource === 'payments') {
        if (legacyMachine && Object.hasOwn(input, 'gatewayRef')) throw new PayError('انتخاب درگاه در نسخهٔ ۲ API ارائه می‌شود', 422, 'PAY_API_V2_REQUIRED')
        const created = await createPayPayment(actor, input, req.headers.get('idempotency-key') || '')
        const payment = await payPaymentById(actor, created.id)
        return apiOk(machine ? machinePayment(payment) : payment, 201)
      }
      if (resource === 'quotes') {
        if (legacyMachine && (!['IRR_BANK','TRX_TRON','USDT_TRON'].includes(String(input.railId)) || input.sourceCurrency !== undefined && input.sourceCurrency !== 'IRR')) throw new PayError('برای شبکه‌ها یا موجودی تتر از نسخهٔ ۲ API استفاده کنید', 422, 'PAY_API_V2_REQUIRED')
        return apiOk(await createPayQuote(actor, input), 201)
      }
      if (resource === 'settlements')
        return apiOk(
          settlementView(await requestPaySettlement(actor, input, req.headers.get('idempotency-key') || '')),
          201,
        )
    }
    if (req.method === 'PATCH' && resource === 'terminals')
      return apiOk(terminalView(await changeTerminal(actor, input)))
    if (!machine && req.method === 'PATCH' && resource === 'fee-share') {
      if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host')))
        throw new PayError('مبدأ درخواست معتبر نیست', 403)
      return apiOk(await saveMerchantFeeShare(actor, input))
    }
    if (!machine && req.method === 'PATCH' && resource === 'checkout-brand') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      return apiOk(await saveTerminalCheckoutBrand(actor, input))
    }
    return apiErr('عملیات پشتیبانی نمی‌شود', 405)
  } catch (error) {
    return payHttpFailure(error)
  }
}
export async function payCheckoutHttp(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    await limited('pay-checkout:' + id, 60)
    if (req.method === 'POST') {
      await requirePayPayer(req, id)
      await reportPayReference(id, (await readJsonObject(req, 2000)).transferReference)
    }
    return apiOk(await checkoutView(id, req))
  } catch (error) {
    return payHttpFailure(error)
  }
}
export async function payAdminHttp(req: NextRequest, context: { params: Promise<{ resource: string }> }) {
  try {
    const actor = await payActor(req),
      { resource } = await context.params
    await limited('pay-admin:' + actor.id)
    if (req.method === 'GET') { const center = await payCenterGet(req, actor, resource, true); if (center) return center }
    if (resource === 'bank-replacement') {
      const params = req.nextUrl.searchParams
      if (req.method === 'GET') return apiOk(await bankReplacementPreview(actor, params.get('from'), params.get('to')))
      if (req.method === 'POST') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        return apiOk(await replacePayBankAccount(actor, await readJsonObject(req, 2048)))
      }
    }
    if (resource === 'bank-replacement-schedules') {
      if (req.method === 'GET') return apiOk(await bankReplacementSchedules(actor))
      if (req.method === 'POST' || req.method === 'PATCH') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        const input = await readJsonObject(req, 2048)
        return apiOk(await (req.method === 'POST' ? scheduleBankReplacement(actor, input) : cancelBankReplacement(actor, input.id)))
      }
    }
    if (req.method === 'GET' && resource === 'action-alerts') return apiOk(await payActionAlerts(actor))
    if (req.method === 'GET' && resource === 'fx-readiness') return apiOk(await payFxReadiness(actor))
    if (req.method === 'GET' && resource === 'receiving-readiness') {
      const params = req.nextUrl.searchParams
      return apiOk(await receivingReadiness(actor, { gatewayId: params.get('gatewayId'), terminalId: params.get('terminalId'), bankAccountId: params.get('bankAccountId') }))
    }
    if (resource === 'receiving-usage') {
      const id = req.nextUrl.searchParams.get('id')
      if (req.method === 'GET') {
        const usage = await adminReceivingUsage(actor, id)
        if (req.nextUrl.searchParams.get('format') !== 'csv') return apiOk(usage)
        const { version: _, ...row } = usage
        return csv([row], 1, { filename: `mobocom-pay-receiving-${usage.day}.csv` })
      }
      if (req.method === 'PATCH') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        return apiOk(await saveReceivingLimit(actor, await readJsonObject(req, 4096)))
      }
    }
    if (resource === 'refunds') {
      if (req.method === 'GET') return apiOk(await payRefundQueue(actor, req.nextUrl.searchParams))
      if (req.method === 'PATCH') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        const input = await readJsonObject(req, 4096)
        return apiOk(await (input.action === 'fund' || input.action === 'complete' || input.action === 'release' ? executePayRefund(actor, input) : reviewPayRefund(actor, input)))
      }
    }
    if (req.method === 'GET' && resource === 'overview') return apiOk(await adminPayOverview(actor))
    if (req.method === 'GET' && resource === 'payments') return apiOk(await adminPayPayments(actor, req.nextUrl.searchParams))
    if (req.method === 'POST' && resource === 'payments') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      await limited('pay-admin-phone-search:' + actor.id, 25)
      const input = await readJsonObject(req, 1024)
      if (typeof input.phone !== 'string' || input.phone.length > 32) throw new PayError('شمارهٔ موبایل معتبر نیست', 422)
      return apiOk(await adminPayPayments(actor, req.nextUrl.searchParams, input.phone))
    }
    if (req.method === 'POST' && resource === 'payment-details') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      const input = await readJsonObject(req, 1024)
      if (typeof input.id !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(input.id)) throw new PayError('شناسهٔ پرداخت معتبر نیست', 422)
      return apiOk(await adminPayPaymentDetails(actor, input.id))
    }
    if (req.method === 'POST' && resource === 'payment-dossier') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      await limited('pay-admin-payment-dossier:' + actor.id, 20)
      const input = await readJsonObject(req, 1024)
      if (typeof input.id !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(input.id))
        throw new PayError('شناسهٔ پرداخت معتبر نیست', 422)
      const detail = await adminPayPaymentDetails(actor, input.id, 'export')
      const { payerPhone: _phone, payerPhoneLast4: _last4, payerVerifiedAt: _verified, botCustomer: _bot, canReadCustomerHistory: _history, ...dossier } = detail
      return new Response(JSON.stringify({ paymentId: input.id, exportedAt: new Date().toISOString(), ...dossier }, null, 2), {
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="mobocom-pay-dossier.json"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
      })
    }
    if (req.method === 'POST' && resource === 'payment-ticket') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      await limited('pay-admin-payment-ticket:' + actor.id, 20)
      const { id, ticketId } = await readJsonObject(req, 1024)
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(id) || typeof ticketId !== 'number' || !Number.isSafeInteger(ticketId) ||
        ticketId < 1 || ticketId > 2147483647) throw new PayError('شناسهٔ پرداخت یا تیکت معتبر نیست', 422)
      return apiOk(await linkPaySupportTicket(actor, id, ticketId))
    }
    if (req.method === 'POST' && (resource === 'wallet-resolution-preview' || resource === 'wallet-resolution')) {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      await limited('pay-admin-wallet-resolution:' + actor.id, 20)
      const input = await readJsonObject(req, 2048)
      return apiOk(await (resource === 'wallet-resolution-preview' ? previewWalletResolution(actor, input) : confirmWalletResolution(actor, input)))
    }
    if (req.method === 'POST' && (resource === 'payment-customer-history' || resource === 'sms-forwarder-test')) {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      await limited('pay-admin-' + resource + ':' + actor.id, 20)
      const input = await readJsonObject(req, resource === 'sms-forwarder-test' ? 32_000 : 1024)
      if (resource === 'sms-forwarder-test') return apiOk(await diagnosePayForwarder(actor, input))
      if (typeof input.id !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(input.id)) throw new PayError('شناسهٔ پرداخت معتبر نیست', 422)
      return apiOk(await adminPayCustomerHistory(actor, input.id))
    }
    if (req.method === 'GET' && resource === 'receipt-retention') return apiOk(await payReceiptRetentionStatus(actor))
    if (req.method === 'PATCH' && resource === 'sms-heartbeat') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.headers.get('host'))) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      await limited('pay-admin-sms-heartbeat:' + actor.id, 30)
      return apiOk(await configureSmsHeartbeat(actor, await readJsonObject(req, 1024)))
    }
    if (req.method === 'GET' && resource === 'reports') return await financialReportResponse(req, actor, 'admin')
    if (resource === 'discrepancy-cases') {
      if (req.method === 'GET') {
        const response = apiOk(await readDiscrepancyCases(actor, req.nextUrl.searchParams))
        response.headers.set('Cache-Control', 'private, no-store')
        return response
      }
      if (req.method === 'POST') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        return apiOk(await saveDiscrepancyCase(actor, await readJsonObject(req, 4096)))
      }
    }
    if (resource === 'financial-periods') {
      if (req.method === 'GET') return apiOk(await payFinancialPeriod(actor, req.nextUrl.searchParams))
      if (req.method === 'POST') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        return apiOk(await changePayFinancialPeriod(actor, await readJsonObject(req, 4096)))
      }
    }
    if (req.method === 'GET' && resource === 'gateway-access') return apiOk(await adminGatewayAccess(actor, req.nextUrl.searchParams.get('id')))
    if (req.method === 'GET' && resource === 'terminal-keys') return apiOk(await adminTerminalKeys(actor, req.nextUrl.searchParams.get('id')))
    if (req.method === 'GET' && resource === 'merchant-directory') return apiOk(req.nextUrl.searchParams.get('id') ? await merchantAdminDetail(actor, req.nextUrl.searchParams.get('id')!) : await merchantDirectory(actor, req.nextUrl.searchParams))
    if (req.method === 'GET' && resource === 'settings-impact') {
      const params = req.nextUrl.searchParams
      const kind = params.get('kind'), id = params.get('id') ?? '', next = params.get('next')
      if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) throw new PayError('شناسه معتبر نیست', 422)
      if (kind === 'sms') return apiOk(await smsSettingsImpact(actor, id))
      if (kind !== 'terminal' || next === null || (next !== '' && (!/^[1-9]\d{0,9}$/.test(next) || Number(next) > 2147483647)))
        throw new PayError('تغییر پیشنهادی معتبر نیست', 422)
      return apiOk(await terminalSettingsImpact(actor, id, next === '' ? null : Number(next)))
    }
    if (req.method === 'GET' && resource === 'sms-sources') return apiOk(await smsSources(actor, req.nextUrl.searchParams.get('bankAccountId')))
    if (req.method === 'GET' && resource === 'receipts') {
      const ids = req.nextUrl.searchParams.get('ids')
      if (ids !== null && (!/^[1-9]\d{0,9}(?:,[1-9]\d{0,9}){0,249}$/.test(ids) || ids.split(',').some(value => Number(value) > 2147483647)))
        throw new PayError('شناسه‌های رسید معتبر نیستند', 422)
      const status = req.nextUrl.searchParams.get('status')
      const page = req.nextUrl.searchParams.get('page')
      if ((status !== null && !['ALL', 'PENDING', 'APPROVED', 'REJECTED'].includes(status)) ||
          (page !== null && !/^[1-9]\d{0,7}$/.test(page)))
        throw new PayError('وضعیت یا شماره صفحه رسید معتبر نیست', 422)
      return apiOk(await payReceipts(actor, ids?.split(',').map(Number),
        ids === null && (status !== null || page !== null) ? { status: status && status !== 'ALL' ? status : undefined, page: Number(page ?? 1) } : undefined))
    }
    if (resource === 'statement-preview') {
      if (req.method === 'GET') return apiOk({ accounts: await statementAccounts(actor) })
      if (req.method === 'POST') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
        await limited('pay-statement-preview:' + actor.id, 10)
        return apiOk(await previewPayStatement(actor, await readJsonObject(req, 65_536)))
      }
    }
    if (req.method === 'GET' && resource === 'gateway-health') return apiOk(await payGatewayHealth(actor))
    if (req.method === 'GET' && resource === 'transfer-operations') return apiOk(await transferMonitor(actor, req.nextUrl.searchParams.get('noticeId')))
    if (req.method === 'GET' && resource === 'transfer-reviews') {
      const collection = req.nextUrl.searchParams.get('collection')
      if (collection) return apiOk(await transferCollectionReview(actor, collection))
      const id = req.nextUrl.searchParams.get('id'), number = req.nextUrl.searchParams.get('invoice')
      return apiOk(id ? number ? await transferReviewSearch(actor, id, number) : await transferReviewDetail(actor, id) : await transferReviewQueue(actor, req.nextUrl.searchParams))
    }
    const input = await readJsonObject(req, 16000)
    if (resource === 'terminal-keys' && (req.method === 'POST' || req.method === 'PATCH')) {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      return apiOk(await changeAdminTerminalKey(actor, req.method, input), req.method === 'POST' ? 201 : 200)
    }
    if (req.method === 'PATCH' && resource === 'gateway-access') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      return apiOk(await saveGatewayAccess(actor, input))
    }
    const center = await payCenterWrite(actor, resource, req.method, input, true)
    if (center) return center
    if (req.method === 'POST' && resource === 'merchant-directory') return apiOk({ id: (await enrollMerchant(actor, input)).id }, 201)
    if (req.method === 'PATCH' && resource === 'merchant-directory') {
      if (input.action === 'terminal-account') {
        const origin = req.headers.get('origin')
        if (!origin || !originIsThisSite(origin, req.headers.get('host'))) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      }
      return apiOk(await manageMerchant(actor, input))
    }
    if (req.method === 'PATCH' && resource === 'transfer-reviews') return apiOk(await decideTransferReview(actor, input))
    if (['POST','PATCH'].includes(req.method) && resource === 'sms-sources') return apiOk(await saveSmsSource(actor, input))
    if (req.method === 'PATCH' && resource === 'merchants')
      return apiOk(merchantView(await changeMerchant(actor, input), 0n, await paySettings.read()))
    if (req.method === 'PATCH' && resource === 'settlements')
      return apiOk(settlementView(await decidePaySettlement(actor, input)))
    if (req.method === 'PATCH' && resource === 'receipts') return apiOk(await reviewPayReceipt(actor, input))
    if (req.method === 'PATCH' && resource === 'settings') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) throw new PayError('مبدأ درخواست معتبر نیست', 403)
      const expected = text(input.settingsRevision, 64)
      await updateJsonSetting('billing.mobocom-pay.v1', async (stored, tx) => {
        await payContext(actor, tx, 'mobocom-pay.manage')
        const before = normalizePaySettings(stored)
        if (sectionSettingsRevision(before) !== expected)
          throw new PayError('تنظیمات تغییر کرده؛ صفحه را تازه کنید', 409)
        const next = normalizePaySettings({
          receiptRetentionDays: before.receiptRetentionDays,
          preferHealthySms: before.preferHealthySms,
          balanceOpenQuotes: before.balanceOpenQuotes,
          bankOpenQuoteLimits: before.bankOpenQuoteLimits,
          ...input,
        })
        if (next.receiptRetentionDays !== before.receiptRetentionDays) {
          const admin = await requirePerm(req, 'mobocom-pay.manage', tx)
          if (!admin || admin.id !== actor.id || actor.machine || !actorHasFullAccess(admin))
            throw new PayError('تغییر دورهٔ نگهداری رسید به دسترسی مدیر کل نیاز دارد', 403)
        }
        const previousAccounts = new Set(before.bankAccountIds)
        const addedAccounts = next.bankAccountIds.filter(id => !previousAccounts.has(id))
        if (addedAccounts.length && (await tx.bankAccount.count({
          where: { id: { in: addedAccounts }, active: true, archivedAt: null },
        })) !== addedAccounts.length)
          throw new PayError('برای افزودن به فهرست دریافت، حساب بانکی فعال انتخاب کنید', 409)
        if (!before.incomingEnabled && next.incomingEnabled && !(await listCheckoutGateways('IRR', tx, next, 'pay')).length)
          throw new PayError('با این حساب‌ها روش دریافت ریالی آماده نیست. یک حساب فعال برای کارت‌به‌کارت یا یک درگاه ریالی دیگر تنظیم کنید.', 409)
        Object.assign(stored, next)
        await recordRevision({
          entityType: 'settings-mobocom-pay',
          entityId: 1,
          before: { value: JSON.stringify(before) },
          after: { value: JSON.stringify(next) },
          actor,
          client: tx,
          strict: true,
        })
        await auditAdminStrict(
          {
            req,
            actor,
            action: 'mobocom-pay.settings',
            targetType: 'setting',
            targetId: 'billing.mobocom-pay.v1',
            metadata: { providerId: next.providerId, incomingEnabled: next.incomingEnabled },
          },
          tx,
        )
      })
      return apiOk({ saved: true })
    }
    return apiErr('عملیات پشتیبانی نمی‌شود', 405)
  } catch (error) {
    return payHttpFailure(error)
  }
}
export async function payBankHttp(req: NextRequest) {
  try {
    const timestamp = req.headers.get('x-pay-timestamp') || '',
      signature = req.headers.get('x-pay-signature') || ''
    const secret = process.env.MOBOCOM_PAY_BANK_SECRET || ''
    if (
      secret.length < 32 ||
      !/^\d{10}$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
      !/^[a-f0-9]{64}$/.test(signature)
    )
      throw new PayError('امضای بانکی معتبر نیست', 401)
    const bytes: Uint8Array[] = []
    let length = 0
    const reader = req.body?.getReader()
    if (!reader) throw new PayError('داده دریافت نشد')
    while (true) {
      const part = await reader.read()
      if (part.done) break
      length += part.value.length
      if (length > 8000) {
        await reader.cancel()
        throw new PayError('داده بیش از حد بزرگ است', 413)
      }
      bytes.push(part.value)
    }
    const raw = Buffer.concat(bytes),
      expected = createHmac('sha256', secret)
        .update(timestamp + '.')
        .update(raw)
        .digest()
    if (!timingSafeEqual(expected, Buffer.from(signature, 'hex')))
      throw new PayError('امضای بانکی معتبر نیست', 401)
    await limited('pay-bank-feed:' + (process.env.MOBOCOM_PAY_BANK_PROVIDER || ''), 240)
    let input: unknown
    try {
      input = JSON.parse(raw.toString('utf8'))
    } catch {
      throw new PayError('دادهٔ بانکی معتبر نیست')
    }
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new PayError('دادهٔ بانکی معتبر نیست')
    const result = await acceptBankEvent(
      input as Record<string, unknown>,
      createHash('sha256').update(raw).digest('hex'),
    )
    return apiOk({ id: result.id, status: result.status, paymentId: result.paymentId })
  } catch (error) {
    return payHttpFailure(error)
  }
}
