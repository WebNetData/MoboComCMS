/** Admin navigation points to the named extension's own route or one of its subroutes. */
export function ownsExtensionAdminDestination(extensionId: string, href: unknown): boolean {
  if (typeof href !== 'string') return false
  const [path] = href.split(/[?#]/, 1)
  const owner = `/admin/extensions/${extensionId}`
  if (path !== owner && !path.startsWith(owner + '/')) return false
  const canonicalPath = new URL(path, 'https://extension.invalid').pathname
  return canonicalPath === path
}
