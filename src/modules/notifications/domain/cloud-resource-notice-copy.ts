import { languageTag } from '@/i18n/language-direction'
import { cloudResourceNoticeLocales, type ResourceNoticeLanguage } from './cloud-resource-notice-locales'

const metrics = { cpu: 0, memory: 1, rootDisk: 2, accountDisk: 3, accountQuota: 4, outgoingQuota: 5, bandwidth: 6 } as const
type Metric = keyof typeof metrics
const percent = '(۱۰۰|[۱-۹][۰-۹]?)'
const port = '([۱-۹][۰-۹]{0,2}(?:٬[۰-۹]{3}){0,5})'
const servicePath = '/cloud/dashboard/services/'
const noticeKey = (name: string, monthly = false) =>
  `^hosting:resource-${name}:[1-9][0-9]{0,9}:[a-f0-9]{64}:[0-9]{4}-[0-9]{2}${monthly ? '' : '-[0-9]{2}'}$`

function capacityNotice(key: string, metric: Metric, resource: string) {
  return {
    metric, key: noticeKey(key), title: `مصرف بالای ${resource} در سرویس`,
    body: `^مصرف ${resource} در دو استعلام دوره‌ای متوالی به ${percent}٪ یا بیشتر رسید[.]$`,
  }
}

export const cloudResourceNotice = {
  kind: 'HOSTING', servicePath,
  templates: [
    capacityNotice('cpu', 'cpu', 'پردازنده'),
    capacityNotice('memory', 'memory', 'حافظه'),
    capacityNotice('disk', 'rootDisk', 'فضای دیسک اصلی'),
    capacityNotice('disk', 'accountDisk', 'فضای دیسک حساب'),
    {
      metric: 'accountQuota', key: noticeKey('traffic', true), title: 'هشدار مصرف ترافیک حساب',
      body: `^ترافیک حساب در دو استعلام دوره‌ای متوالی به ${percent}٪ یا بیشتر از سهمیهٔ ماهانهٔ cPanel رسید[.]$`,
    },
    {
      metric: 'outgoingQuota', key: noticeKey('traffic', true), title: 'هشدار ترافیک خروجی سرویس',
      body: `^ترافیک خروجی در دو استعلام دوره‌ای متوالی به ${percent}٪ یا بیشتر از سهمیهٔ گزارش‌شدهٔ هتزنر رسید[.]$`,
    },
    {
      metric: 'bandwidth', key: noticeKey('bandwidth'), title: 'هشدار سرعت ارسال سرویس',
      body: `^میانگین سرعت ارسال در دو بازهٔ متوالی به ${percent}٪ یا بیشتر از سرعت پورت پلن [(]${port} مگابیت‌برثانیه[)] رسید[.]$`,
    },
  ] satisfies ReadonlyArray<{ metric: Metric; key: string; title: string; body: string }>,
} as const

const noticePatterns = cloudResourceNotice.templates.map(template => ({
  ...template, keyPattern: new RegExp(template.key), bodyPattern: new RegExp(template.body),
}))

const numberFromPersian = (source: string) => source.replaceAll('٬', '').replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x6f0))

export function cloudResourceNoticeCopy(notice: { kind: string; href: string; dedupeKey?: string; titleFa: string; bodyFa: string }, locale: ResourceNoticeLanguage) {
  const { dedupeKey } = notice
  if (notice.kind !== cloudResourceNotice.kind || !dedupeKey || notice.href !== servicePath + dedupeKey.split(':')[2]) return undefined
  const pattern = noticePatterns.find(template => template.title === notice.titleFa && template.keyPattern.exec(dedupeKey)?.[0] === dedupeKey)
  const bodyParts = pattern?.bodyPattern.exec(notice.bodyFa)
  if (!pattern || bodyParts?.[0] !== notice.bodyFa) return undefined
  const [heading, labels, readings, bandwidthReadings] = cloudResourceNoticeLocales[locale]
  const lang = languageTag(locale)
  const formattedPercent = new Intl.NumberFormat(lang, { style: 'percent' }).format(Number(numberFromPersian(bodyParts[1])) / 100)
  const body = bodyParts[2] ? bandwidthReadings.replace('{port}', BigInt(numberFromPersian(bodyParts[2])).toLocaleString(lang)) : readings
  return { title: `${heading} · ${labels[metrics[pattern.metric]]}`, body: body.replace('{percent}', formattedPercent), lang }
}
