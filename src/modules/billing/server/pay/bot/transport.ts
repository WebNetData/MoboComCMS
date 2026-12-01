import { botCallbackUrl, isBotDeliveryId } from '@/modules/billing/domain/pay-bot'
import { publicHttpsPost } from '../outbound'
export { publicBotAddress } from '../outbound'

async function postBotAction(destination: string, token: string, action: Record<string, string>, deliveryId?: string) {
  const url = botCallbackUrl(destination)
  if (!token || token.length > 512 || /[\r\n\u0000]/.test(token)) throw new Error('BOT_TOKEN_INVALID')
  const headers: Record<string, string> = { Token: token }
  if (deliveryId !== undefined) {
    if (!isBotDeliveryId(deliveryId)) throw new Error('BOT_DELIVERY_ID_INVALID')
    headers['Idempotency-Key'] = deliveryId
  }
  return publicHttpsPost(url, JSON.stringify(action), headers, true)
}

export async function sendBotVerification(destination: string, token: string, orderId: string, deliveryId?: string) {
  return postBotAction(destination, token, { order_id: orderId, actions: 'custom_payment_verify' }, deliveryId)
}

export async function queryBotDeliveryStatus(destination: string, token: string, orderId: string, deliveryId: string) {
  if (!isBotDeliveryId(deliveryId)) throw new Error('BOT_DELIVERY_ID_INVALID')
  return postBotAction(destination, token, { order_id: orderId, actions: 'custom_payment_status_v1', delivery_id: deliveryId }, deliveryId)
}
