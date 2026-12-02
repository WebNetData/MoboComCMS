import { PayError } from '@/modules/billing/domain/pay'
import type { FxConfig } from '@/modules/fx/domain/fx'
import { FX_ADMIN_PERMS, FX_LAST_RUN_KEY, getFxConfig } from '@/modules/fx/server/fx'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { runtimeOwnsBackgroundWork } from '@/modules/operations/server/runtime'
import { usdtRate } from './assets'
import { payContext, payTransaction, type PayActor } from './context'

type AutomaticSource = 'DISABLED' | 'LOCKED' | 'MANUAL' | 'URL_MISSING' | 'URL_UNSUPPORTED' | 'USDT_PATH_MISSING' | 'KEY_MISSING' | 'CONFIGURED'

function automaticSource(config: FxConfig, locked: boolean): AutomaticSource {
  if (!config.currencies.includes('USDT')) return 'DISABLED'
  if (locked) return 'LOCKED'
  if (config.provider === 'manual') return 'MANUAL'
  if (config.provider === 'custom') {
    if (!config.customUrl) return 'URL_MISSING'
    if (!/^https:\/\//i.test(config.customUrl) && process.env.FX_ALLOW_HTTP !== '1') return 'URL_UNSUPPORTED'
    if (!config.customMap.USDT) return 'USDT_PATH_MISSING'
    if (config.customUrl.includes('{key}') && !config.apiKey) return 'KEY_MISSING'
  } else if (!config.apiKey) return 'KEY_MISSING'
  return 'CONFIGURED'
}

function displayRateSource(value: string): 'navasan' | 'brsapi' | 'custom' | 'cross' | 'MANUAL' | 'UNKNOWN' {
  switch (value) {
    case 'navasan': case 'brsapi': case 'custom': case 'cross': case 'MANUAL': return value
    default: return 'UNKNOWN'
  }
}

/** Read the saved FX and Pay state. This never tests a source or refreshes rates. */
export async function payFxReadiness(actor: PayActor) {
  if (actor.machine) throw new PayError('گزارش نرخ تتر به نشست مدیر نیاز دارد', 403)
  const saved = await payTransaction(async tx => {
    const { settings } = await payContext(actor, tx, 'mobocom-pay.manage')
    const [savedRate, latest, rate] = await Promise.all([
      tx.currencyRate.findUnique({
        where: { code: 'USDT' },
        select: { locked: true, pendingRate: true, pendingAt: true },
      }),
      tx.setting.findUnique({ where: { key: FX_LAST_RUN_KEY }, select: { value: true } }),
      usdtRate(tx, settings.usdtRateMaxAgeMinutes),
    ])
    const lastRun = latest?.value ? new Date(latest.value) : null
    return {
      locked: !!savedRate?.locked,
      maxAgeMinutes: settings.usdtRateMaxAgeMinutes,
      lastRunAt: lastRun && Number.isFinite(lastRun.getTime()) ? lastRun.toISOString() : null,
      rate: {
        status: rate.status,
        rial: rate.at ? rate.rateRial : null,
        fetchedAt: rate.at?.toISOString() ?? null,
        source: displayRateSource(rate.source),
      },
      held: savedRate?.pendingRate && savedRate.pendingAt
        ? { toman: savedRate.pendingRate, at: savedRate.pendingAt.toISOString() }
        : null,
    }
  })
  const [config, fxAccess] = await Promise.all([getFxConfig(), adminGuard(actor.req, 'store', FX_ADMIN_PERMS)])
  return {
    ...saved,
    canConfigure: 'admin' in fxAccess && fxAccess.admin.id === actor.id,
    provider: config.provider,
    enabled: config.currencies.includes('USDT'),
    crossRates: config.crossRates,
    automaticSource: automaticSource(config, saved.locked),
    intervalMinutes: config.intervalMinutes,
    schedulerEnabled: process.env.BACKGROUND_JOBS !== 'false' && runtimeOwnsBackgroundWork(),
  }
}

export type PayFxReadiness = Awaited<ReturnType<typeof payFxReadiness>>
