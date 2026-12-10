import { keylessAi } from '../domain/ai'
import { effectiveModel, effectiveBaseUrl } from '../domain/ai'
import { AI_PURPOSES, allowsPersonalAi } from '../domain/routing'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { getAiConfig } from './client'
import { publicAiRoutes, readAiRoutes, resolveAiRoute } from './routing'
import { readState } from './chatgpt/store'
import { credentialRouteEvidence } from './credentials'
import { db } from '@/platform/database/prisma'
import type { AiPurpose } from '../domain/routing'

async function lastApiExecution(purpose: AiPurpose, provider: string, model: string, routeEvidence: string) {
  return db.aiInvocation.findFirst({
    where: { purpose, provider, model, routeEvidence, transport: 'api', attempts: { gt: 0 }, status: { in: ['SUCCEEDED', 'FAILED'] } },
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    select: { status: true, startedAt: true, durationMs: true, errorKind: true, errorStatus: true, totalTokens: true },
  }).then(row => row && { ...row, startedAt: row.startedAt.toISOString() }).catch(() => undefined)
}

/** Configuration diagnostics only: never spends quota or refreshes a personal grant. */
export async function aiReadiness(actorId: number) {
  const routes = await readAiRoutes(), projection = publicAiRoutes(routes)
  const [base, personal] = await Promise.allSettled([getAiConfig(), readState(actorId)])
  return Promise.all(projection.map(async (route, index) => {
    try {
      const purpose = AI_PURPOSES[index].id, resolved = resolveAiRoute(routes, purpose)
      // Only an explicit personal choice uses the admin's ChatGPT; inherit is the site's configured provider.
      const selectedPersonal = allowsPersonalAi(purpose) && resolved.source === 'personal'
      if (selectedPersonal) {
        if (personal.status !== 'fulfilled') throw Error('personal settings')
        const s = personal.value, account = s.accounts.find(a => a.clientId === s.active), configured = s.enabled && !!s.model && !!account?.refresh
        return { ...route, readiness: { configured, source: 'personal', provider: 'chatgpt-personal', model: s.model, message: configured ? 'اتصال شخصی و مدل تنظیم شده‌اند؛ اعتبار و سهمیه با آزمایش مشخص می‌شود' : 'حساب شخصی و مدل را برای همین مدیر فعال کنید' } }
      }
      if (resolved.source === 'personal') throw Error('public personal route')
      if (resolved.source !== 'api' && base.status !== 'fulfilled') throw Error('default settings')
      const config = resolved.source === 'api' && resolved.config ? resolved.config : base.status === 'fulfilled' ? base.value : null
      if (!config) throw Error('missing config')
      const model = effectiveModel(config)
      if (config.provider === 'economy') {
        const configured = await (await import('./economy')).economyReady()
        return { ...route, readiness: { configured, source: 'api', provider: config.provider, model, message: configured ? 'مسیر اقتصادی بر اساس منابع فعال انتخاب می‌شود؛ اجراهای هر سرویس در پایش مصرف ثبت می‌شوند' : 'منابع فعال مسیر اقتصادی را تنظیم کنید' } }
      }
      const { pooled, evidence } = await credentialRouteEvidence(config)
      const configured = pooled === null ? keylessAi(config.provider) ? !!effectiveBaseUrl(config) : !!decryptPanelCredential(config.apiKey) : pooled
      const lastExecution = configured ? await lastApiExecution(purpose, config.provider, model, evidence) : undefined
      return { ...route, readiness: { configured, source: 'api', provider: config.provider, model, lastExecution, observationUnavailable: configured && lastExecution === undefined, message: configured ? 'سرویس و مدل تنظیم شده‌اند؛ اتصال فعلی را می‌توانید جداگانه بررسی کنید' : 'کلید API این کاربرد یا پیش‌فرض سایت را تنظیم کنید' } }
    } catch {
      return { ...route, readiness: { configured: false, source: route.effective.source, provider: '', model: '', message: 'تنظیمات این کاربرد قابل خواندن نیست؛ اتصال و کلید ذخیره‌شده را بررسی کنید' } }
    }
  }))
}
