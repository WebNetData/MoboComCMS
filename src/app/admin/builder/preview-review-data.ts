import type { BuilderDoc } from '@/modules/site/domain/builder'
import type { DisplayAudience } from '@/modules/site/domain/builder-visibility'

export type ReviewLimits = { elements: number; images: number }
export const DEFAULT_REVIEW_LIMITS: ReviewLimits = { elements: 1000, images: 20 }
const preference = (id: string) => 'mobocom.builder.review.v1.' + id

function valid(value: ReviewLimits) {
  return Number.isInteger(value.elements) && value.elements >= 1 && value.elements <= 100000
    && Number.isInteger(value.images) && value.images >= 0 && value.images <= 10000
}

export function readReviewLimits(pageId: string): ReviewLimits {
  try {
    const value = JSON.parse(localStorage.getItem(preference(pageId)) ?? 'null')
    if (value && valid(value)) return { elements: value.elements, images: value.images }
  } catch { /* A private window can deny storage. */ }
  return { ...DEFAULT_REVIEW_LIMITS }
}

export function saveReviewLimits(pageId: string, limits: ReviewLimits | null) {
  try {
    if (!limits) localStorage.removeItem(preference(pageId))
    else if (valid(limits)) {
      localStorage.setItem(preference(pageId), JSON.stringify({ elements: limits.elements, images: limits.images }))
    } else return false
    return true
  } catch { return false }
}

type Block = { widgetId: string; position: number }
type Finding = 'missingAlt' | 'brokenImage' | 'emptyHeading' | 'skippedHeading' | 'multipleTitles'
type Snapshot = { pageId: string; sample: string; audience: DisplayAudience | ''; displayAt: string; revision: string; version: string }
export type PreviewReviewReport = ReviewLimits & {
  width: number
  overflow: number
  issues: (Block & { kind: Finding })[]
  largest: (Block & { elements: number })[]
}

// Check the actual server snapshot. A successful draft write can precede the
// router refresh, and preview navigation can replace the frame at any time.
function matchingDocument(frame: HTMLIFrameElement | null, expected: Snapshot) {
  const doc = frame?.contentDocument
  if (!doc || doc.readyState !== 'complete') return null
  const url = new URL(doc.URL)
  const marker = doc.querySelector<HTMLElement>('span[hidden][data-preview-page]')?.dataset
  if (url.origin !== window.location.origin || url.pathname !== '/builder-preview/' + encodeURIComponent(expected.pageId)
    || (url.searchParams.get('sample') ?? '') !== expected.sample || url.searchParams.has('savedOnly')
    || (url.searchParams.get('audience') ?? '') !== expected.audience
    || (url.searchParams.get('displayAt') ?? '') !== expected.displayAt || marker?.previewTime !== expected.displayAt
    || marker?.previewPage !== expected.pageId || marker.previewRevision !== expected.revision
    || marker.previewVersion !== expected.version || marker.previewAudience !== expected.audience) return null
  return doc
}

function editableBlocks(doc: Document, design: BuilderDoc) {
  const available = new Map<string, { section: string; column: string; position: number }>()
  for (const section of design.sections) {
    for (const column of section.columns) {
      for (const block of column.widgets) {
        available.set(block.id, { section: section.id, column: column.id, position: available.size + 1 })
      }
    }
  }
  const nodes = new Map<string, { root: HTMLElement; block: Block }>()
  for (const root of doc.querySelectorAll<HTMLElement>('.br-doc > .br-section[data-sid] [data-cid] [data-bid]')) {
    const widgetId = root.dataset.bid ?? ''
    const ref = available.get(widgetId)
    if (!ref || root.parentElement?.closest('[data-bid]') || root.closest('[data-cid]')?.getAttribute('data-cid') !== ref.column
      || root.closest('[data-sid]')?.getAttribute('data-sid') !== ref.section) continue
    if (nodes.has(widgetId)) return null
    nodes.set(widgetId, { root, block: { widgetId, position: ref.position } })
  }
  return nodes.size ? nodes : null
}

/** Reuse review's exact-frame and ownership checks without walking headings,
 * images or the rest of the audit on every canvas edit. */
export function editablePreviewRoot(frame: HTMLIFrameElement | null, design: BuilderDoc, expected: Snapshot, id: string) {
  const doc = matchingDocument(frame, expected)
  return doc ? editableBlocks(doc, design)?.get(id)?.root : undefined
}

function hasHeadingName(heading: HTMLElement) {
  if (heading.textContent?.trim() || heading.getAttribute('aria-label')?.trim()) return true
  const ids = heading.getAttribute('aria-labelledby')?.split(/\s+/) ?? []
  if (ids.some(id => heading.ownerDocument.getElementById(id)?.textContent?.trim())) return true
  return Array.from(heading.querySelectorAll('img')).some(image => image.alt.trim())
}

/** Read only rendered widget subtrees. Return numbers and editor identities,
 * never copied page text, markup or URLs. Group repeated findings per block. */
export function reviewPreview(frame: HTMLIFrameElement | null, design: BuilderDoc, expected: Snapshot) {
  const doc = matchingDocument(frame, expected)
  if (!doc || !doc.defaultView) return null
  const widgets = editableBlocks(doc, design)
  if (!widgets) return null
  const report: PreviewReviewReport = {
    width: doc.defaultView.innerWidth, elements: 0, images: 0, largest: [], issues: [],
    overflow: Math.max(0, doc.documentElement.scrollWidth - doc.documentElement.clientWidth),
  }
  let lastLevel = 0, titles = 0
  for (const { root, block } of widgets.values()) {
    const findings = new Set<Finding>()
    const elements = root.getElementsByTagName('*').length + 1
    report.elements += elements
    report.largest.push({ ...block, elements })
    for (const image of root.querySelectorAll('img')) {
      report.images++
      if (image.complete && !image.naturalWidth && (image.currentSrc || image.getAttribute('src'))) findings.add('brokenImage')
      if (!image.hasAttribute('alt') && !image.closest('[aria-hidden="true"],[role="presentation"],[role="none"]')) findings.add('missingAlt')
    }
    for (const heading of root.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')) {
      if (heading.closest('[hidden],[aria-hidden="true"]') || !heading.getClientRects().length) continue
      const level = Number(heading.tagName[1])
      if (!hasHeadingName(heading)) findings.add('emptyHeading')
      if (level === 1 && ++titles > 1) findings.add('multipleTitles')
      if (lastLevel && level > lastLevel + 1) findings.add('skippedHeading')
      lastLevel = level
    }
    for (const kind of findings) report.issues.push({ ...block, kind })
  }
  report.largest.sort((a, b) => b.elements - a.elements)
  report.largest.length = Math.min(report.largest.length, 5)
  return { report, widgets }
}
