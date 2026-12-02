import { PayError } from '@/modules/billing/domain/pay'
import { botWalletCapability, botWalletProfiles, botWalletUrl, type BotWalletProfile } from '@/modules/billing/domain/pay-bot-wallet'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { merchantFor, payTransaction, type PayActor } from '../context'
import { queryBotWalletCapability } from './wallet-transport'

/** Read-only receiver probe after ownership checks, outside the financial transaction. */
export async function prepareBotWalletCapability(actor: PayActor, input: Record<string, unknown>, callbackUrl: string) {
  const selected = await payTransaction(async tx => {
    const merchant = await merchantFor(actor, tx, true)
    const terminal = await tx.payTerminal.findFirst({ where: { id: String(input.terminalId), merchantId: merchant.id, archivedAt: null } })
    if (!terminal) throw new PayError('پایانه پیدا نشد', 404)
    const previous = await tx.payBotIntegration.findUnique({ where: { terminalId: terminal.id } })
    if ((previous?.version ?? 0) !== input.version) throw new PayError('اتصال تغییر کرده است؛ صفحه را تازه کنید', 409)
    const profile = input.walletProfile ?? previous?.walletProfile ?? 'NONE'
    if (!botWalletProfiles.includes(profile as BotWalletProfile)) throw new PayError('نوع اتصال کیف پول معتبر نیست', 422)
    if (profile !== 'NONE' && terminal.channelType !== 'BOT') throw new PayError('شارژ کیف پول به پایانهٔ ربات نیاز دارد', 422)
    return { profile: profile as BotWalletProfile, token: profile === 'NONE' ? '' : input.callbackToken ? String(input.callbackToken) : previous?.callbackTokenCiphertext ? decryptPanelCredential(previous.callbackTokenCiphertext) : '' }
  })
  if (selected.profile === 'NONE') return { walletProfile: selected.profile, walletReadyVersion: null }
  let valid = false
  try {
    const response = await queryBotWalletCapability(botWalletUrl(callbackUrl), selected.token, selected.profile.endsWith('_V2') ? 2 : 1)
    valid = botWalletCapability(response.status, response.body, selected.profile)
  } catch { /* No remote body, credentials or transport errors enter logs or the UI. */ }
  if (!valid) throw new PayError('پل کیف پول ربات آماده نیست؛ نصب نسخهٔ سازگار، جلوگیری از تحویل سرویس و شارژ یکتا باید تأیید شوند.', 409, 'BOT_WALLET_CAPABILITY_REQUIRED')
  return { walletProfile: selected.profile, walletReadyVersion: Number(input.version) + 1 }
}
