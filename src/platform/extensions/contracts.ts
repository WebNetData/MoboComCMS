import { compatibilityIssue, isCompatibilityRange } from './compatibility'
import { ownsExtensionAdminDestination } from './admin-navigation'

export const EXTENSION_API_VERSION = 1 as const

export type ExtensionKind = 'plugin' | 'module' | 'theme' | 'integration'
export type ExtensionCapability = 'ui' | 'admin' | 'api' | 'events' | 'jobs' | 'settings' | 'storage'
export type ExtensionUiSlot =
  | 'site.before-header'
  | 'site.after-header'
  /** Inside the header's own row of buttons (language, appearance, account); a theme without it simply omits it. */
  | 'site.header-actions'
  | 'site.before-footer'
  | 'site.after-footer'
  | 'home.before-main'
  | 'home.after-main'
  | 'dashboard.top'
  | 'dashboard.bottom'
  | 'miniapp.home'

export type ExtensionSettingType = 'text' | 'textarea' | 'boolean' | 'number' | 'select' | 'secret'
export interface ExtensionSettingDefinition {
  key: string
  label: string
  labelEn?: string
  description?: string
  descriptionEn?: string
  type: ExtensionSettingType
  required?: boolean
  public?: boolean
  default?: string | number | boolean
  options?: readonly { label: string; value: string }[]
}

export interface ExtensionPermissionDefinition { id: string; label: string; description?: string }
export interface ExtensionAdminNavigation { href: string; label: string; labelEn?: string; icon?: string; permission?: string
  /** A core admin menu group this link joins; without it the link sits under Extensions. */
  group?: string
}
/** A module's own group in the admin sidebar (dashboard, items, settings …). */
export interface ExtensionAdminMenuItem { href: string; label: string; labelEn?: string; icon?: string; permissions?: readonly string[]; exact?: boolean
  /** Starts a titled run of links inside a long group. */
  heading?: string
}
/** The areas of the admin, by the job they serve. A module names its own; without one it sits under system. */
export const EXTENSION_ADMIN_AREAS = ['content', 'ai', 'community', 'commerce', 'finance', 'people', 'marketing', 'website', 'system'] as const
export type ExtensionAdminArea = typeof EXTENSION_ADMIN_AREAS[number]
export interface ExtensionAdminMenu { title?: string; titleEn?: string; icon?: string; order?: number; area?: ExtensionAdminArea; items: readonly ExtensionAdminMenuItem[] }

export interface ExtensionPublicState {
  enabled: boolean
  settings: Readonly<Record<string, unknown>>
  /** Modules only: public URL prefixes owned by the module (hidden from menus when disabled). */
  paths?: readonly string[]
}

export type ExtensionLocalText = { fa: string; en: string; readonly [locale: string]: string }
export interface ExtensionSiteContext {
  brand: string
  tagline: ExtensionLocalText
  announcement: { enabled: boolean; text: ExtensionLocalText; link: { label: ExtensionLocalText; href: string } }
}

export interface ExtensionManifest {
  id: string
  name: string
  nameEn?: string
  description?: string
  descriptionEn?: string
  version: string
  kind: ExtensionKind
  apiVersion: typeof EXTENSION_API_VERSION
  capabilities?: readonly ExtensionCapability[]
  requiresCore?: string
  defaultEnabled?: boolean
  permissions?: readonly ExtensionPermissionDefinition[]
  adminNavigation?: readonly ExtensionAdminNavigation[]
  settings?: readonly ExtensionSettingDefinition[]
  // ---- feature modules (kind: 'module') -------------------------------
  /** Modules that must be enabled for this module or plugin to work; it counts as off while one of them is off. */
  requires?: readonly string[]
  dependencyVersions?: Readonly<Record<string, string>>
  requiresCapabilities?: Readonly<Record<string, readonly ExtensionCapability[]>>
  /** Public URL prefixes owned by the module; they 404 and leave menus while it is off. */
  publicPaths?: readonly string[]
  /** Core admin routes owned by the module; hidden from the admin menu while it is off. */
  adminPaths?: readonly string[]
  /** Modules only: the module's own admin menu group; items live under adminPaths or /admin/sections/<id>. */
  adminMenu?: ExtensionAdminMenu
  /** Legacy setting that mirrors the enabled flag (e.g. `storeEnabled`). */
  stateSetting?: string
  /** Display group in the module manager. */
  category?: 'core' | 'commerce' | 'content' | 'engagement' | 'design'
  icon?: string
}

const EXTENSION_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SETTING_KEY = /^[a-z][a-z0-9._-]{0,79}$/
const PERMISSION_ID = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/
const CAPABILITIES = new Set(['ui', 'admin', 'api', 'events', 'jobs', 'settings', 'storage'])
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

export function assertValidExtensionManifest(manifest: ExtensionManifest) {
  if (!EXTENSION_ID.test(manifest.id)) throw new Error(`Invalid extension id "${manifest.id}". Use lowercase kebab-case.`)
  if (!manifest.name.trim()) throw new Error(`Extension "${manifest.id}" has no name.`)
  if (!/^\d+\.\d+\.\d+(?:[-+].+)?$/.test(manifest.version)) throw new Error(`Extension "${manifest.id}" must use a semantic version.`)
  if (manifest.apiVersion !== EXTENSION_API_VERSION) throw new Error(`Extension "${manifest.id}" targets unsupported API version ${manifest.apiVersion}.`)
  if (manifest.capabilities !== undefined && (!Array.isArray(manifest.capabilities) || manifest.capabilities.length > CAPABILITIES.size || !manifest.capabilities.every(capability => CAPABILITIES.has(capability)))) throw new Error(`Extension "${manifest.id}" has invalid capabilities.`)
  if (manifest.requiresCore !== undefined && !isCompatibilityRange(manifest.requiresCore)) throw new Error(`Extension "${manifest.id}" has invalid requiresCore.`)
  if (manifest.requires !== undefined && (!Array.isArray(manifest.requires) || manifest.requires.length > 100 || !manifest.requires.every(id => typeof id === 'string' && id.length <= 50 && EXTENSION_ID.test(id)))) throw new Error(`Extension "${manifest.id}" has invalid requires.`)
  if (manifest.dependencyVersions !== undefined && (!record(manifest.dependencyVersions) || Object.keys(manifest.dependencyVersions).length > 100 || !Object.entries(manifest.dependencyVersions).every(([id, range]) => manifest.requires?.includes(id) && isCompatibilityRange(range)))) throw new Error(`Extension "${manifest.id}" has invalid dependencyVersions.`)
  if (manifest.requiresCapabilities !== undefined && (!record(manifest.requiresCapabilities) || Object.keys(manifest.requiresCapabilities).length > 100 || !Object.entries(manifest.requiresCapabilities).every(([id, capabilities]) => manifest.requires?.includes(id) && Array.isArray(capabilities) && capabilities.length <= CAPABILITIES.size && capabilities.every(capability => typeof capability === 'string' && CAPABILITIES.has(capability))))) throw new Error(`Extension "${manifest.id}" has invalid requiresCapabilities.`)
  const settingKeys = new Set<string>()
  for (const setting of manifest.settings || []) {
    if (!SETTING_KEY.test(setting.key)) throw new Error(`Extension "${manifest.id}" has invalid setting key "${setting.key}".`)
    if (settingKeys.has(setting.key)) throw new Error(`Extension "${manifest.id}" has duplicate setting key "${setting.key}".`)
    settingKeys.add(setting.key)
    if (setting.type === 'select' && (!setting.options || setting.options.length === 0)) throw new Error(`Select setting "${setting.key}" must define options.`)
  }
  for (const permission of manifest.permissions || []) {
    if (!PERMISSION_ID.test(permission.id)) throw new Error(`Extension "${manifest.id}" has invalid permission "${permission.id}".`)
  }
  for (const nav of manifest.adminNavigation || []) {
    if (!ownsExtensionAdminDestination(manifest.id, nav.href)) {
      throw new Error(`Extension admin navigation must live under /admin/extensions/${manifest.id}`)
    }
  }
  if (manifest.kind !== 'module' && (manifest.publicPaths?.length || manifest.adminPaths?.length || manifest.stateSetting)) {
    throw new Error(`Only feature modules may declare publicPaths/adminPaths/stateSetting: ${manifest.id}`)
  }
  for (const path of [...(manifest.publicPaths || []), ...(manifest.adminPaths || [])]) {
    if (!/^\/[a-z0-9/_-]*$/.test(path)) throw new Error(`Extension "${manifest.id}" has an invalid path "${path}".`)
  }
  if (manifest.adminMenu) {
    if (manifest.kind !== 'module') throw new Error(`Only feature modules may declare adminMenu: ${manifest.id}`)
    if (manifest.adminMenu.area && !EXTENSION_ADMIN_AREAS.includes(manifest.adminMenu.area)) throw new Error(`Extension "${manifest.id}" names an unknown admin area "${manifest.adminMenu.area}".`)
    // Shared core pages a section may link to: its settings page and its taxonomy.
    const own = [...(manifest.adminPaths || []), `/admin/sections/${manifest.id}`, '/admin/taxonomy']
    for (const item of manifest.adminMenu.items) {
      const path = item.href.split(/[?#]/)[0]
      if (!own.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) throw new Error(`Extension "${manifest.id}" admin menu item "${item.href}" is outside its admin paths.`)
      if (!item.label.trim()) throw new Error(`Extension "${manifest.id}" has an admin menu item without a label.`)
    }
  }
}

/** True when `href` points into a public area owned by a disabled module. */
export function pathDisabled(href: string, runtime: Readonly<Record<string, ExtensionPublicState>>): boolean {
  const path = href.split(/[?#]/)[0] || '/'
  return Object.values(runtime).some((state) => !state.enabled && (state.paths || []).some((prefix) => path === prefix || path.startsWith(`${prefix}/`)))
}

export function assertUniqueExtensionIds(manifests: readonly ExtensionManifest[], coreVersion?: string) {
  const seen = new Set<string>()
  const permissions = new Set<string>()
  for (const manifest of manifests) {
    assertValidExtensionManifest(manifest)
    if (seen.has(manifest.id)) throw new Error(`Duplicate extension id: ${manifest.id}`)
    seen.add(manifest.id)
    for (const dependency of manifest.requires || []) {
      if (dependency === manifest.id) throw new Error(`Extension dependency cycle: ${manifest.id} -> ${manifest.id}`)
      if (!manifests.some(other => other.id === dependency && other.kind === 'module')) throw new Error(`Extension "${manifest.id}" requires missing module "${dependency}"`)
    }
    const issue = compatibilityIssue(coreVersion === undefined ? { ...manifest, requiresCore: undefined } : manifest, manifests, coreVersion || '')
    if (issue) throw new Error(issue)
    for (const permission of manifest.permissions || []) {
      if (permissions.has(permission.id)) throw new Error(`Duplicate extension permission: ${permission.id}`)
      permissions.add(permission.id)
    }
  }
  const visited = new Set<string>(), visiting = new Set<string>()
  const visit = (id: string) => {
    if (visiting.has(id)) throw new Error(`Extension dependency cycle: ${[...visiting, id].join(' -> ')}`)
    if (visited.has(id)) return
    visiting.add(id)
    for (const dependency of manifests.find(manifest => manifest.id === id)?.requires || []) visit(dependency)
    visiting.delete(id); visited.add(id)
  }
  for (const manifest of manifests) visit(manifest.id)
}
