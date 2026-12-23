import type { PluginServerModule } from './types'

/** API addresses are namespaced by plugin ID. Within that namespace the method
 * and path must identify exactly one handler, regardless of registration order. */
export function assertUniquePluginRoutes(plugins: Readonly<Record<string, PluginServerModule>>) {
  for (const [pluginId, plugin] of Object.entries(plugins)) {
    const addresses = new Set<string>()
    for (const route of plugin.api ?? []) {
      const address = `${route.method} ${route.path}`
      if (addresses.has(address)) {
        throw new Error(`Duplicate extension API route: ${pluginId} ${address}`)
      }
      addresses.add(address)
    }
  }
}
