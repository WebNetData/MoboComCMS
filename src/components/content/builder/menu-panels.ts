import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import { menuKey, menuLinks, menuPanels, menuSelection, panelTargets, type MenuPanel } from '@/modules/site/domain/builder-menu'
import type { BuilderDoc, BuilderWidget } from '@/modules/site/domain/builder'

export type BranchPanels = (widget: BuilderWidget) => readonly MenuPanel[]

/** Filter before fetching embedded feeds or serializing any content for the client. */
export async function resolveBranchPanels(doc: BuilderDoc, templates: Map<string, BuilderDoc> | null, locale: string): Promise<BranchPanels> {
  const hasPanels = (design: BuilderDoc) => design.sections.some(section => section.columns.some(column =>
    column.widgets.some(widget => widget.type === 'nav' && widget.props.menuPanels)))
  if (!hasPanels(doc) && ![...templates?.values() ?? []].some(hasPanels)) return () => []
  const sources = await Promise.all([getPublicSiteConfig(), getPublicExtensionRuntime()]).catch(() => null)
  if (!sources) return () => []
  const [site, runtime] = sources
  const allowed = new Map<string, Set<string>>()
  return ({ props }) => {
    const rows = menuPanels(props)
    if (!rows.length) return []
    const key = JSON.stringify([props.menuSource, props.menuRoot])
    let targets = allowed.get(key)
    if (!targets) {
      const links = menuLinks(site, props.menuSource, runtime, locale)
      targets = new Set(panelTargets(menuSelection(links, props.menuRoot, [])).map(menuKey))
      allowed.set(key, targets)
    }
    return rows.filter(row => targets.has(row.target))
  }
}
