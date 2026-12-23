export const incidentStatuses = ['INVESTIGATING', 'MAINTENANCE', 'RESOLVED'] as const
export const cloudIncidentAreas = ['GENERAL', 'HOSTING', 'SERVERS', 'DOMAINS'] as const
export const cloudIncidentStatuses = [...incidentStatuses, 'WITHDRAWN'] as const
export type CloudIncidentArea = typeof cloudIncidentAreas[number]
export const cloudIncidentAreaLabels: Record<CloudIncidentArea, [string, string]> = {
  GENERAL: ['همهٔ سرویس‌های ابر', 'All Cloud services'],
  HOSTING: ['میزبانی وب', 'Web hosting'],
  SERVERS: ['سرور و ابر', 'Servers and Cloud'],
  DOMAINS: ['دامنه', 'Domains'],
}
export const incidentStatusLabels = {
  INVESTIGATING: ['در حال بررسی', 'Investigating'],
  MAINTENANCE: ['تعمیر و نگهداری', 'Maintenance'],
  RESOLVED: ['رفع شده', 'Resolved'],
  WITHDRAWN: ['خارج از انتشار', 'Withdrawn'],
}
export const issueTypes = ['connection', 'slow', 'import', 'other'] as const
export const reportDevices = ['android', 'ios', 'windows', 'macos', 'linux', 'other'] as const
export function issueLabel(value: string, locale: 'en' | 'fa') {
  const labels: Record<string, [string, string]> = { connection: ['Cannot connect', 'اتصال برقرار نمی‌شود'], slow: ['Slow connection', 'کندی اتصال'], import: ['Subscription import error', 'خطای افزودن اشتراک'], other: ['Other issue', 'سایر مشکلات'] }
  return (labels[value] || labels.other)[locale === 'fa' ? 1 : 0]
}
export function deviceLabel(value: string, locale: 'en' | 'fa') {
  return value === 'other' ? (locale === 'fa' ? 'سایر' : 'Other') : value === 'ios' ? 'iOS' : value === 'macos' ? 'macOS' : value === 'android' ? 'Android' : value === 'windows' ? 'Windows' : value === 'linux' ? 'Linux' : value
}
export function validateIncident(value: unknown) {
  if (!value || typeof value !== 'object') throw Error('وضعیت معتبر نیست / Invalid status')
  const input = value as Record<string, unknown>
  const cloudArea = input.cloudArea == null ? null : cloudIncidentAreas.find(area => area === input.cloudArea)
  if (cloudArea === undefined) throw Error('محدودهٔ ابر معتبر نیست / Invalid Cloud area')
  const allowed = cloudArea ? cloudIncidentStatuses : incidentStatuses
  const status = allowed.find(item => item === input.status)
  if (!status) throw Error('وضعیت معتبر نیست / Invalid status')
  const panelId = input.panelId
  if (panelId !== null && (cloudArea || typeof panelId !== 'number' || !Number.isSafeInteger(panelId) || panelId <= 0)) {
    throw Error('سرویس معتبر نیست / Invalid service')
  }
  const text = (key: string, max: number) => {
    const field = input[key]
    if (typeof field !== 'string' || !field.trim() || field.length > max) throw Error('متن معتبر نیست / Invalid text')
    return field.trim()
  }
  return { panelId, cloudArea, status, titleFa: text('titleFa', 160), titleEn: text('titleEn', 160), messageFa: text('messageFa', 3000), messageEn: text('messageEn', 3000) }
}
