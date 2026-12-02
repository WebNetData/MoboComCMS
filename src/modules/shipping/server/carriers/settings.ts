import type { Prisma } from '@prisma/client'
import { createSectionSettingsHistory, sectionSettingsRevision, type SectionSettingsContext } from '@/modules/settings/server/section-history'
import { normalizeCarrierSettings, parseCarrierSettings } from '@/modules/shipping/domain/carriers'

const history = () => createSectionSettingsHistory('shipping.carriers.v1', 'settings-shipping-carriers', normalizeCarrierSettings, value => ({ enabled: value.enabled, carrierCount: value.carriers.length, areaCount: value.areas.length }), { action: 'shipping.carriers.update', targetId: 'shipping.carriers.v1' })
export const getCarrierSettings = (tx?: Prisma.TransactionClient) => history().read(tx)
export const carrierSettingsRevision = sectionSettingsRevision
export async function saveCarrierSettings(input: unknown, context?: SectionSettingsContext) { return history().save(parseCarrierSettings(input), context) }
