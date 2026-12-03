import { expressTerms, type ExpressTerms } from './express-service'

export const EXPERT_PRESENCES = ['OFFLINE', 'AVAILABLE', 'BUSY'] as const
export type ExpertPresence = typeof EXPERT_PRESENCES[number]

export type ExpertStep = { key: string; label: string; skill: string }
export type ExpertTemplate = { productId: number; steps: ExpertStep[]; warrantyDays: number; warrantyTerms: string; showCapacity?: true; express?: ExpressTerms & { currency: string } }
export type ServiceCapacity = 'AVAILABLE' | 'QUEUED' | 'UNKNOWN'
export type ExpertOperationsPolicy = { autoAssign: boolean; autoAssignActorId: number | null; templates: ExpertTemplate[] }

export const DEFAULT_EXPERT_OPERATIONS_POLICY: ExpertOperationsPolicy = { autoAssign: false, autoAssignActorId: null, templates: [] }
export const MAX_EXPERT_CAPACITY = 50
export const MAX_EXPERT_STEPS = 20
export const MAX_EXPERT_TEMPLATES = 100
export const MAX_EXPERT_WARRANTY_DAYS = 3650
export const MAX_EXPERT_WARRANTY_TERMS = 4000

const clean = (value: unknown, max: number) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max)
  : ''

export function normalizeExpertStep(input: unknown): ExpertStep | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const row = input as Record<string, unknown>
  const key = clean(row.key, 64)
  const label = clean(row.label, 120)
  const skill = clean(row.skill, 64)
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(key) || !label || !skill) return null
  return { key, label, skill }
}

export function normalizeExpertTemplate(input: unknown): ExpertTemplate | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const row = input as Record<string, unknown>
  const productId = Number(row.productId)
  if (!Number.isSafeInteger(productId) || productId <= 0 || !Array.isArray(row.steps) || row.steps.length > MAX_EXPERT_STEPS) return null
  const warrantyDays = row.warrantyDays === undefined ? 0 : Number(row.warrantyDays)
  if (!Number.isInteger(warrantyDays) || warrantyDays < 0 || warrantyDays > MAX_EXPERT_WARRANTY_DAYS) return null
  const warrantyTerms = clean(row.warrantyTerms, MAX_EXPERT_WARRANTY_TERMS)
  if (row.warrantyTerms !== undefined && typeof row.warrantyTerms !== 'string') return null
  if (row.steps.length < 1 && warrantyDays === 0 && !warrantyTerms) return null
  const steps = row.steps.map(normalizeExpertStep)
  if (steps.some(step => !step) || new Set(steps.map(step => step!.key)).size !== steps.length) return null
  if (row.showCapacity !== undefined && typeof row.showCapacity !== 'boolean') return null
  let express: ExpertTemplate['express']
  if (row.express !== undefined) {
    if (!row.express || typeof row.express !== 'object' || Array.isArray(row.express) || !steps.length) return null
    const { currency, ...terms } = row.express as Record<string, unknown>
    if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) return null
    try { express = { ...expressTerms(terms), currency } } catch { return null }
  }
  return { productId, steps: steps as ExpertStep[], warrantyDays, warrantyTerms, ...(row.showCapacity === true && { showCapacity: true as const }), ...(express && { express }) }
}

export function normalizeExpertOperationsPolicy(input: unknown): ExpertOperationsPolicy {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return DEFAULT_EXPERT_OPERATIONS_POLICY
  const row = input as Record<string, unknown>
  const templatesInput = Array.isArray(row.templates) ? row.templates.slice(0, MAX_EXPERT_TEMPLATES) : []
  const templates = templatesInput.map(normalizeExpertTemplate).filter((item): item is ExpertTemplate => item !== null)
  const byProduct = new Map<number, ExpertTemplate>()
  for (const template of templates) byProduct.set(template.productId, template)
  const rawActorId = Number(row.autoAssignActorId)
  return { autoAssign: row.autoAssign === true, autoAssignActorId: Number.isSafeInteger(rawActorId) && rawActorId > 0 ? rawActorId : null, templates: [...byProduct.values()] }
}

export function parseExpertOperationsPolicy(input: unknown): ExpertOperationsPolicy {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('تنظیمات روند کارشناس معتبر نیست')
  const row = input as Record<string, unknown>
  if (row.autoAssign !== undefined && typeof row.autoAssign !== 'boolean') throw new Error('وضعیت تخصیص خودکار معتبر نیست')
  if (row.templates !== undefined && (!Array.isArray(row.templates) || row.templates.length > MAX_EXPERT_TEMPLATES)) throw new Error('فهرست روندهای محصولات معتبر نیست')
  const source = Array.isArray(row.templates) ? row.templates : []
  const templates = source.map(normalizeExpertTemplate)
  if (templates.some(template => !template)) throw new Error('قالب روند یا ضمانت یکی از محصولات معتبر نیست')
  if (new Set(templates.map(template => template!.productId)).size !== templates.length) throw new Error('برای هر محصول فقط یک روند تعریف کنید')
  return { autoAssign: row.autoAssign === true, autoAssignActorId: null, templates: templates as ExpertTemplate[] }
}

export function parseExpertJson(value: string | null | undefined): string[] {
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return [...new Set(parsed.map(item => clean(item, 64)).filter(Boolean))].slice(0, 100)
  } catch { return [] }
}

export function parseExpertProductIds(value: string | null | undefined): number[] {
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return [...new Set(parsed.map(Number).filter(item => Number.isSafeInteger(item) && item > 0))].slice(0, 500)
  } catch { return [] }
}

export function normalizeExpertProfile(input: { presence?: unknown; availableUntil?: unknown; capacity?: unknown; skills?: unknown; productIds?: unknown }, now = new Date()) {
  const presence = EXPERT_PRESENCES.includes(input.presence as ExpertPresence) ? input.presence as ExpertPresence : null
  if (!presence) throw new Error('وضعیت حضور کارشناس معتبر نیست')
  const capacity = input.capacity === undefined ? undefined : Number(input.capacity)
  if (capacity !== undefined && (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_EXPERT_CAPACITY)) throw new Error(`ظرفیت باید بین ۱ تا ${MAX_EXPERT_CAPACITY} باشد`)
  const untilRaw = input.availableUntil
  const availableUntil = untilRaw === undefined || untilRaw === null || untilRaw === '' ? null : new Date(String(untilRaw))
  if (availableUntil && (!Number.isFinite(availableUntil.getTime()) || availableUntil <= now || availableUntil.getTime() > now.getTime() + 24 * 60 * 60_000)) throw new Error('مهلت حضور باید حداکثر تا ۲۴ ساعت آینده باشد')
  if (presence === 'AVAILABLE' && !availableUntil) throw new Error('برای وضعیت در دسترس، مهلت حضور تعیین کنید')
  const skills = input.skills === undefined ? undefined : Array.isArray(input.skills) && input.skills.length <= 100 && input.skills.every(value => typeof value === 'string' && value.trim().length <= 64) ? [...new Set(input.skills.map(value => clean(value, 64)).filter(Boolean))] : null
  const productIds = input.productIds === undefined ? undefined : Array.isArray(input.productIds) && input.productIds.length <= 500 && input.productIds.every(value => Number.isSafeInteger(Number(value)) && Number(value) > 0) ? [...new Set(input.productIds.map(Number))] : null
  if (skills === null || productIds === null) throw new Error('مهارت‌ها یا محصولات کارشناس معتبر نیستند')
  return { presence, availableUntil, ...(capacity !== undefined ? { capacity } : {}), ...(skills ? { skills } : {}), ...(productIds ? { productIds } : {}) }
}
