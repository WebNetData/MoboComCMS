import { decryptPanelCredential, encryptPanelCredential } from '@/modules/providers/server/panel-credentials'

type TransferCodeBinding = { userId: number; domainId: number; actionId: number }
const bindingKey = ({ userId, domainId, actionId }: TransferCodeBinding) => `transfer-code:v1:${userId}:${domainId}:${actionId}:`

export const validTransferCode = (code: unknown): code is string =>
  typeof code === 'string' && code.length >= 4 && code.length <= 200 && !/[\x00-\x1f\x7f]/.test(code)

export function sealTransferCode(code: string, binding: TransferCodeBinding) {
  const key = bindingKey(binding)
  const plain = JSON.stringify({ key, code })
  try {
    const sealed = encryptPanelCredential(plain)
    return sealed === plain ? null : key + sealed
  } catch {
    return null
  }
}

export function hasTransferCode(detail: string, binding: TransferCodeBinding) {
  return detail.startsWith(bindingKey(binding))
}

export function openTransferCode(detail: string, binding: TransferCodeBinding) {
  const key = bindingKey(binding)
  if (!detail.startsWith(key)) return null
  try {
    const sealed = detail.slice(key.length)
    const plain = decryptPanelCredential(sealed)
    if (plain === sealed) return null
    const result = JSON.parse(plain) as { key?: unknown; code?: unknown } | null
    return result?.key === key && validTransferCode(result.code) ? result.code : null
  } catch {
    return null
  }
}
