import type { Prisma } from '@prisma/client'
import { retiredTemplates, tabResolver, type TabResolver } from '../domain/builder-embeds'
import type { BuilderDoc } from '../domain/builder'
import { linkedTemplates } from '../domain/builder-content'
import { isLoopTemplate, loopCardIds } from '../domain/builder-loop'
import { BUNDLED_TEMPLATES } from '../domain/builder-templates'
import { portableWidget } from '../domain/builder-transfer'
import { docUsesScripts, listUserTemplates } from './builder'

// Resolve the same embedded designs as BuilderRenderer. Never transfer their contents inline.
export async function safeTransferLinks(doc: BuilderDoc, target: string, listing?: { tx: Prisma.TransactionClient }) {
  const pending = [doc]
  const seen = new Set<string>()
  let templates: Map<string, BuilderDoc> | undefined
  let resolveTab: TabResolver | undefined
  for (const design of pending) {
    if (design.mode !== 'builder' || docUsesScripts(design)) return false
    for (const section of design.sections) for (const column of section.columns) for (const widget of column.widgets) {
      // An entire listing can carry its own native placeholder. Embedded
      // designs and clipboard fragments still cannot carry owner slots.
      if (listing && design === doc && widget.type === 'surface-content') continue
      if (!portableWidget(widget, target)) return false
      const cards = loopCardIds(widget)
      const links = cards.length ? cards : linkedTemplates(widget)
      for (const id of links) {
        if (!templates) {
          const saved = await listUserTemplates(listing?.tx)
          templates = new Map([...BUNDLED_TEMPLATES, ...saved].map(item => [item.id, item.doc]))
          resolveTab = tabResolver(templates, retiredTemplates(saved))
        }
        if ((widget.type === 'tabs' || widget.type === 'nav') && !resolveTab?.(id, 0, widget.type === 'nav')) return false
        // A template already seen as a normal embed may still be unsafe inside a link.
        const child = templates.get(id)
        if (!child || (cards.length && !isLoopTemplate(child, widget.type === 'media'))) return false
        if (seen.has(id)) continue
        seen.add(id)
        pending.push(child)
      }
    }
  }
  return true
}
