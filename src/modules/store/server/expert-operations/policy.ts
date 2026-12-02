import { parseExpertOperationsPolicy, normalizeExpertOperationsPolicy } from '@/modules/store/domain/expert-operations'
import { StoreError } from '@/modules/store/domain/store'
import { createSectionSettingsHistory, sectionSettingsRevision } from '@/modules/settings/server/section-history'
import type { SectionSettingsContext } from '@/modules/settings/server/section-history'

const SETTING_KEY = 'store.expert-operations.v1'
const policyHistory = () => createSectionSettingsHistory(
  SETTING_KEY,
  'settings-store-expert-operations',
  normalizeExpertOperationsPolicy,
  policy => ({ autoAssign: policy.autoAssign, templates: policy.templates.length, steps: policy.templates.reduce((sum, template) => sum + template.steps.length, 0) }),
  { action: 'store.expert_operations.policy', targetId: SETTING_KEY },
)

export async function getExpertOperationsPolicy() {
  return policyHistory().read()
}

export async function getExpertOperationsPolicyRevision() {
  const policy = await getExpertOperationsPolicy()
  return sectionSettingsRevision(policy)
}

export async function saveExpertOperationsPolicy(input: unknown, context: SectionSettingsContext) {
  let normalized
  try { normalized = parseExpertOperationsPolicy(input) }
  catch (error) { throw new StoreError(error instanceof Error ? error.message : 'تنظیمات روند کارشناس معتبر نیست', 422) }
  normalized.autoAssignActorId = normalized.autoAssign ? context.actor.id : null
  const history = policyHistory()
  const before = await history.read()
  if (!context.expected) throw new StoreError('نسخه تنظیمات را دوباره دریافت کنید', 409, 'CONFLICT')
  if (context.expected && context.expected !== sectionSettingsRevision(before)) throw new StoreError('تنظیمات هم‌زمان تغییر کرده؛ صفحه را تازه کنید', 409, 'CONFLICT')
  return history.save(normalized, context)
}
