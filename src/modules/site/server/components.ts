import { cache } from 'react'
import { createSectionSettingsHistory } from '@/modules/settings/server'
import { COMPONENTS_KEY, normalizeLibrary, type ComponentDef, type ComponentLibrary } from '@/modules/site/domain/components'
import { packageComponentOwners } from '@/modules/packages/server/store'
import { getPackageComponentCatalog } from '@/modules/packages/server/components'
import { referencedBuilderComponentIds } from '@/modules/site/server/builder'
import { RevisionError } from '@/modules/content/server/revisions'
import type { Prisma } from '@prisma/client'

export { COMPONENTS_KEY }

const COMPONENTS_HISTORY = 'settings-site-components'
const PACKAGE_COMPONENT_ID = /^cc-p[a-z0-9]{7}$/

async function assertComponentLibraryIds(library: ComponentLibrary, reader: Prisma.TransactionClient) {
  const possibleConflicts = library.components.filter(component => PACKAGE_COMPONENT_ID.test(component.id))
  if (!possibleConflicts.length) return
  const claims = await packageComponentOwners(reader)
  for (const component of possibleConflicts) {
    const owner = claims.get(component.id)?.[0]
    if (owner) throw new RevisionError(`شناسهٔ کامپوننت ${component.id} با بستهٔ ${owner.packageId} تداخل دارد.`, 409)
  }

  const currentIds = new Set((await owner().read(reader)).components.map(component => component.id))
  const unclaimed = new Set(possibleConflicts.map(component => component.id).filter(id => !currentIds.has(id)))
  const references = await referencedBuilderComponentIds(reader, unclaimed)
  if (!references.size) return

  const revisions = await reader.contentRevision.findMany({
    where: {
      entityType: COMPONENTS_HISTORY, entityId: 1,
      OR: [...references].map(id => ({ snapshot: { contains: id } })),
    },
    select: { snapshot: true },
  })
  for (const { snapshot } of revisions) {
    const stored = JSON.parse(snapshot)
    if (typeof stored.components !== 'string') continue
    for (const component of normalizeLibrary({ components: JSON.parse(stored.components) }).components) {
      references.delete(component.id)
    }
  }
  const [unowned] = references
  if (unowned) throw new RevisionError(`شناسهٔ ${unowned} در یک طرح ذخیره‌شده به کامپوننتی با مالک نامشخص اشاره می‌کند.`, 409)
}
const owner = () => createSectionSettingsHistory(COMPONENTS_KEY, COMPONENTS_HISTORY, normalizeLibrary, (library: ComponentLibrary) => ({
  components: library.components.length, scripted: library.components.filter(c => c.js.trim()).length,
}), { action: 'site.components.settings', targetId: COMPONENTS_KEY }, assertComponentLibraryIds)
export const getComponentLibrary = () => owner().read()
export const saveComponentLibrary = (...args: Parameters<ReturnType<typeof owner>['save']>) => owner().save(...args)
export const componentLibraryState = () => owner().current()
export const restoreComponentLibrary = (...args: Parameters<ReturnType<typeof owner>['restore']>) => owner().restore(...args)
/** Page references store a bare ID, so a legacy collision cannot be assigned to either owner. */
export const componentRegistry = cache(async (locale: string) => {
  const [library, packages] = await Promise.all([
    getComponentLibrary().catch(() => null),
    getPackageComponentCatalog(locale).catch(() => null),
  ])
  const components = new Map<string, ComponentDef>()
  const conflicts = new Set<string>()
  for (const [id, claims] of packages?.owners ?? []) if (claims.length > 1) conflicts.add(id)
  for (const component of library?.components ?? []) {
    if (packages?.owners.has(component.id)) conflicts.add(component.id)
    if (!conflicts.has(component.id) && (packages || !PACKAGE_COMPONENT_ID.test(component.id))) {
      components.set(component.id, component)
    }
  }
  if (library) {
    for (const component of packages?.components ?? []) {
      if (!conflicts.has(component.id)) components.set(component.id, component)
    }
  }
  return { components, conflicts, available: Boolean(library && packages) }
})
