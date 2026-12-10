import { compactPersian, normalizePersian } from '@/shared/text/persian'
import type { TermNode, TreeNode } from './taxonomy'

type AdminTerm = TermNode & { inMenu: boolean; count: number; seoTitle: string; seoDescription: string }

/** Project a filtered view of the existing tree without changing parent links or sibling order. */
export function filterAdminTree<T extends AdminTerm>(
  tree: TreeNode<T>[],
  filters: { q: string; menu: string; seo: boolean; empty: boolean },
) {
  const raw = filters.q.trim().slice(0, 100)
  const needle = normalizePersian(raw)
  const compact = compactPersian(raw)
  const matchedIds = new Set<number>()
  const visit = (nodes: TreeNode<T>[]): TreeNode<T>[] => nodes.flatMap((node) => {
    const textMatches = !raw || [node.name, node.slug].some((value) => (
      needle ? normalizePersian(value).includes(needle) || compactPersian(value).includes(compact) : value.includes(raw)
    ))
    const menuMatches = !filters.menu || node.inMenu === (filters.menu === 'visible')
    const seoMatches = !filters.seo || !node.seoTitle.trim() || !node.seoDescription.trim()
    const countMatches = !filters.empty || node.count === 0
    const matches = textMatches && menuMatches && seoMatches && countMatches
    if (matches) matchedIds.add(node.id)
    const children = visit(node.children)
    return matches || children.length ? [{ ...node, children }] : []
  })
  return { tree: visit(tree), matchedIds }
}
