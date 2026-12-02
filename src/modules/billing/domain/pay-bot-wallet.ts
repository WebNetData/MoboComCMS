import { PayError } from './pay'
import { uniqueSmsJson } from './pay-sms-json'

export const botWalletProfiles = ['NONE', 'MIRZA_WALLET_V1', 'CIRO_WALLET_V1'] as const
export type BotWalletProfile = typeof botWalletProfiles[number]
export type BotWalletCredit = {
  version: 1; actions: 'wallet_credit_v1'; delivery_id: string; order_id: string; user_id: string
  requested_amount_rial: string; received_amount_rial: string; credit_amount_rial: string; currency: 'IRR'
}
const keys = ['version', 'actions', 'delivery_id', 'order_id', 'user_id', 'requested_amount_rial', 'received_amount_rial', 'credit_amount_rial', 'currency']
const positive = (value: unknown): value is string => typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n

/** Fixed receiver address; never let a wallet action reach the purchase verifier. */
export function botWalletUrl(value: string) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || (url.port && url.port !== '443')) throw new PayError('نشانی اتصال کیف پول معتبر نیست', 422)
  url.pathname = '/api/mobocom-pay-wallet.php'
  return url.toString()
}

export function parseBotWalletCredit(raw: string): BotWalletCredit {
  const data = uniqueSmsJson(raw)
  if (Object.keys(data).length !== keys.length || keys.some(key => !Object.hasOwn(data, key)) || data.version !== 1 || data.actions !== 'wallet_credit_v1' || data.currency !== 'IRR'
    || typeof data.delivery_id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(data.delivery_id)
    || typeof data.order_id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(data.order_id)
    || !positive(data.user_id) || BigInt(data.user_id) > BigInt(Number.MAX_SAFE_INTEGER)
    || !positive(data.requested_amount_rial) || !positive(data.received_amount_rial) || !positive(data.credit_amount_rial)
    || BigInt(data.received_amount_rial) >= BigInt(data.requested_amount_rial)
    || BigInt(data.credit_amount_rial) > BigInt(data.received_amount_rial) || BigInt(data.credit_amount_rial) % 10n !== 0n) throw new PayError('قرارداد شارژ کیف پول معتبر نیست', 409)
  return data as BotWalletCredit
}

function walletProof(status: number, body: string, expected: BotWalletCredit, result: 'credited' | 'not_found') {
  if (!Number.isInteger(status) || status < 200 || status >= 300) return false
  try {
    const data = uniqueSmsJson(body)
    const fields = ['version','delivery_id','order_id','user_id','credit_amount_rial','currency','status','service_delivered']
    return Object.keys(data).length === fields.length && fields.every(key => Object.hasOwn(data, key))
      && data.version === 1 && data.delivery_id === expected.delivery_id && data.order_id === expected.order_id
      && data.user_id === expected.user_id && data.credit_amount_rial === expected.credit_amount_rial
      && data.currency === 'IRR' && data.status === result && data.service_delivered === false
  } catch { return false }
}

export const botWalletAcknowledged = (status: number, body: string, expected: BotWalletCredit) => walletProof(status, body, expected, 'credited')
export const botWalletNotFound = (status: number, body: string, expected: BotWalletCredit) => walletProof(status, body, expected, 'not_found')

export function botWalletCapability(status: number, body: string, profile: BotWalletProfile) {
  if (profile === 'NONE' || status < 200 || status >= 300) return false
  try {
    const data = uniqueSmsJson(body)
    return Object.keys(data).length === 7 && data.version === 1 && data.profile === profile && data.wallet_only === true
      && data.idempotency === true && data.status_query === true && data.currency === 'IRR' && data.service_guard === true
  } catch { return false }
}
