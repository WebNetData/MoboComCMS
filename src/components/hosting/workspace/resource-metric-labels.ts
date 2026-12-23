import type { ResourceMetric } from '@/modules/hosting/domain/resource-usage'

export const metricLabel: Record<ResourceMetric, string> = {
  cpuPercent: 'مصرف پردازنده', memoryBytes: 'حافظهٔ مصرف‌شده', diskBytes: 'فضای مصرف‌شدهٔ دیسک',
  diskMegabytes: 'فضای مصرف‌شدهٔ دیسک حساب', accountTrafficBytes: 'ترافیک ماهانهٔ حساب',
  receivedBytes: 'ترافیک ورودی', sentBytes: 'ترافیک خروجی',
  receivedMbps: 'میانگین سرعت دریافت', sentMbps: 'میانگین سرعت ارسال',
}
const quantity = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 })
const bandwidth = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })
const units = ['بایت', 'کیبی‌بایت', 'مبی‌بایت', 'گیبی‌بایت', 'تبی‌بایت', 'پبی‌بایت']

export function metricValue(metric: ResourceMetric, number: number) {
  if (metric === 'cpuPercent') return quantity.format(number) + '٪'
  if (metric === 'diskMegabytes') return quantity.format(number) + ' مگابایت'
  if (metric === 'receivedMbps' || metric === 'sentMbps') return bandwidth.format(number) + ' مگابیت‌برثانیه'
  const unit = Math.min(units.length - 1, Math.floor(Math.log2(Math.max(number, 1)) / 10))
  return quantity.format(number / 1024 ** unit) + ' ' + units[unit]
}
