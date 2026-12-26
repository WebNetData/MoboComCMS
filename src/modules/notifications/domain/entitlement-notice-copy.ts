import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { entitlementNoticeTranslations } from './entitlement-notice-translations'
import { repositoryRenewalNoticeCopy, repositoryRenewalTemplates } from './repository-renewal-notice-copy'

const id = '[1-9][0-9]{0,9}'
const iso = '[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z'
const digits = '[0-9۰-۹]+'
const amount = '[0-9۰-۹٬,]+'
const segment = "(?:[A-Za-z0-9._~!'()*-]|%[0-9A-Fa-f]{2})+"
const balanceAmount = '[\u200e\u200f−-]*' + amount
const orderBody = '^بابت سفارش #(' + id + ')\\. موجودی امتیاز: (' + balanceAmount + ')$'
const refund = 'مبلغ پرداختی به کیف پول شما برگشت.'
const vip = '^/vip/account$'
const fixed = (text: string) => '^' + text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'

const templates = [
  { type: 'grant', kind: 'MEMBERSHIP', key: '^membership:' + id + '$', path: vip,
    title: '^(اشتراک ویژه هدیه گرفتید|اشتراک ویژهٔ شما فعال شد)$',
    body: '^(?:اشتراک ویژهٔ شما مادام‌العمر فعال شد\\.|عضویت ویژهٔ شما تا (' + digits + '/' + digits + '/' + digits + ') معتبر است\\.)$' },
  { type: 'gift', kind: 'MEMBERSHIP', key: '^membership:gift:' + id + '$', path: vip,
    title: fixed('هدیهٔ شما آماده است'), body: fixed('کد هدیه را در صفحهٔ اشتراک من ببینید و برای گیرنده بفرستید.') },
  { type: 'application', kind: 'MEMBERSHIP', key: '^membership:application:' + id + '$', path: vip,
    title: fixed('درخواست عضویت شما ثبت شد'), body: fixed('پس از تأیید تیم، اشتراک شما فعال می‌شود.') },
  { type: 'approved', kind: 'MEMBERSHIP', key: '^membership:decision:' + id + '$', path: vip,
    title: fixed('درخواست عضویت شما تأیید شد'), body: fixed('اشتراک شما فعال است.') },
  { type: 'declined', kind: 'MEMBERSHIP', key: '^membership:decision:' + id + '$', path: vip,
    title: fixed('درخواست عضویت شما پذیرفته نشد'), body: '^.*$' },
  { type: 'renew-failed', kind: 'MEMBERSHIP', key: '^membership:renew-failed:' + id + ':' + iso + '$', path: vip,
    title: fixed('تمدید خودکار انجام نشد'), body: '^(.+) می‌توانید پیش از پایان اشتراک، دستی تمدید کنید\\.$' },
  { type: 'expiring', kind: 'MEMBERSHIP', key: '^membership:expiring:' + id + ':' + id + ':' + iso + '$', path: vip,
    title: fixed('اشتراک ویژهٔ شما رو به پایان است'), body: '^(' + amount + ') روز تا پایان اشتراک باقی مانده است\\.( از کیف پول تمدید می‌شود؛ موجودی را بررسی کنید\\.)?$' },
  { type: 'expired', kind: 'MEMBERSHIP', key: '^membership:expired:' + id + ':' + iso + '$', path: '^/vip$',
    title: fixed('اشتراک ویژهٔ شما تمام شد'), body: fixed('برای ادامهٔ دسترسی، اشتراک را تمدید کنید.') },
  { type: 'winback', kind: 'MEMBERSHIP', key: '^membership:winback:' + id + ':' + iso + '$', path: '^/vip$',
    title: fixed('جایتان در اعضای ویژه خالی است'), body: fixed('هر وقت خواستید می‌توانید اشتراک ویژه را دوباره فعال کنید.') },
  { type: 'tier', kind: 'LOYALTY', key: '^loyalty:order:' + id + '$', path: '^/dashboard/club$',
    title: '^تبریک! به سطح (.+) باشگاه مشتریان رسیدید$', body: orderBody },
  { type: 'points', kind: 'LOYALTY', key: '^loyalty:order:' + id + '$', path: '^/dashboard/club$',
    title: '^(' + amount + ') امتیاز باشگاه مشتریان گرفتید$', body: orderBody },
  { type: 'purchase', kind: 'CONTENT_PURCHASE', key: '^content:order:' + id + '$', path: '^/' + segment + '(?:/' + segment + ')*/?(?:\\?[A-Za-z0-9/_?=&.%-]*)?$',
    title: '^خرید «(.*)» انجام شد$', body: fixed('دسترسی دائمی شما فعال شد؛ همیشه از «خریدهای من» در دسترس است.') },
] as const

export const entitlementNotice = { templates: [...templates, ...repositoryRenewalTemplates] } as const

const patterns = templates.map(template => ({
  ...template, keyPattern: new RegExp(template.key), pathPattern: new RegExp(template.path),
  titlePattern: new RegExp(template.title, 's'), bodyPattern: new RegExp(template.body, 's'),
}))

function matchWhole(pattern: RegExp, value: string) {
  const match = pattern.exec(value)
  return match?.[0] === value ? match : undefined
}

function format(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (placeholder, key: string) => values[key] ?? placeholder)
}

/** Translate only the producer's fixed copy, retaining dates, order IDs, names and staff text. */
export function entitlementNoticeCopy(
  notice: { kind: string; dedupeKey?: string; titleFa: string; bodyFa: string; href: string },
  locale: TranslationLocale,
  surface: 'inbox' | 'delivery' = 'inbox',
) {
  if (!notice.dedupeKey) return undefined
  if (notice.kind === 'REPOSITORY_PLATFORM_EXPIRING' || notice.kind === 'REPOSITORY_PLATFORM_EXPIRED') {
    return surface === 'inbox' ? repositoryRenewalNoticeCopy(notice, locale) : undefined
  }
  const [
    active, gift, validUntil, lifetime, giftReady, giftInstructions, applicationReceived, applicationPending,
    applicationApproved, applicationDeclined, refunded, renewFailed, renewHint, expiring, daysLeft, autoRenew,
    expired, renewAccess, winback, winbackHint, tier, points, balance, purchased, access,
  ] = entitlementNoticeTranslations[locale]
  const lang = languageTag(locale)
  const copy = (title: string, body: string, bodyLang = lang) => ({ title, body, lang, bodyLang })
  for (const template of patterns) {
    if (template.kind !== notice.kind || !matchWhole(template.keyPattern, notice.dedupeKey) || !matchWhole(template.pathPattern, notice.href)) continue
    const title = matchWhole(template.titlePattern, notice.titleFa)
    const body = matchWhole(template.bodyPattern, notice.bodyFa)
    if (!title || !body) continue
    switch (template.type) {
      case 'grant':
        return copy(title[1] === 'اشتراک ویژه هدیه گرفتید' ? gift : active, body[1] ? format(validUntil, { date: body[1] }) : lifetime)
      case 'gift': return copy(giftReady, giftInstructions)
      case 'application': return copy(applicationReceived, applicationPending)
      case 'approved': return copy(applicationApproved, active + '.')
      case 'declined':
        // Historical copy may mention a refund without recording that it occurred.
        if (surface === 'delivery') return copy(applicationDeclined, '')
        if (notice.bodyFa === refund) return copy(applicationDeclined, refunded)
        if (notice.bodyFa.endsWith(' ' + refund)) return copy(applicationDeclined, notice.bodyFa.slice(0, -refund.length) + refunded)
        return copy(applicationDeclined, notice.bodyFa, 'fa')
      case 'renew-failed': return copy(renewFailed, surface === 'delivery' ? renewHint : body[1] + ' ' + renewHint)
      case 'expiring': return copy(expiring, format(daysLeft, { days: body[1] }) + (body[2] ? ' ' + autoRenew : ''))
      case 'expired': return copy(expired, renewAccess)
      case 'winback': return copy(winback, winbackHint)
      case 'tier':
      case 'points':
        if (body[1] !== notice.dedupeKey.split(':')[2]) return undefined
        return copy(
          template.type === 'tier' ? format(tier, { tier: title[1] }) : format(points, { points: title[1] }),
          format(balance, { order: body[1], balance: body[2] }),
        )
      case 'purchase': return copy(format(purchased, { name: title[1] }), access)
    }
  }
}
