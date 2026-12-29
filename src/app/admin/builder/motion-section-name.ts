import type { BuilderSection } from '@/modules/site/domain/builder'

type L = (en: string, fa: string) => string

export function sectionName(section: BuilderSection, position: number, L: L) {
  const number = position.toLocaleString(L('en-US', 'fa-IR'))
  const heading = section.columns.flatMap(column => column.widgets).find(widget => widget.type === 'heading'
    && (widget.props.text?.trim() || widget.props.textEn?.trim()))?.props
  const raw = heading && L(heading.textEn?.trim() || heading.text || '', heading.text?.trim() || heading.textEn || '')
  const title = raw?.trim().replace(/\s+/g, ' ').slice(0, 60)
  const anchor = section.anchor ? '\u2066#' + section.anchor + '\u2069' : ''
  return [L(`Section ${number}`, `بخش ${number}`), title, anchor].filter(Boolean).join(' · ')
}
