import { botWalletUrl, parseBotWalletCredit } from '@/modules/billing/domain/pay-bot-wallet'
import { publicHttpsPost } from '../outbound'

async function post(destination: string, token: string, body: Record<string, unknown>, id?: string) {
  if (botWalletUrl(destination) !== destination || !token || token.length > 512 || /[\r\n\u0000]/.test(token)) throw new Error('BOT_WALLET_DESTINATION_INVALID')
  return publicHttpsPost(destination, JSON.stringify(body), { Token: token, ...(id ? { 'Idempotency-Key': id } : {}) }, true)
}

export function sendBotWalletCredit(destination: string, token: string, raw: string, status = false) {
  const body = parseBotWalletCredit(raw)
  return post(destination, token, { ...body, actions: status ? `wallet_credit_status_v${body.version}` : body.actions }, body.delivery_id)
}

export function queryBotWalletCapability(destination: string, token: string, version: 1 | 2 = 1) {
  return post(destination, token, { version, actions: `wallet_credit_capabilities_v${version}` })
}
