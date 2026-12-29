import type { ReactNode } from 'react'
import type { DeckOptions } from '@/modules/site/domain/builder-deck'
import BuilderDeck from './BuilderDeck'

type Card = { id: number; title: string; card: ReactNode }

/** Use only the authorized cards on this result page. A new result set starts at its first card. */
export default function FeedCarousel({ rows, label, fa, options, start = 0 }: {
  start?: number
  rows: Card[]
  label: string
  fa: boolean
  options: DeckOptions
}) {
  if (!rows.length) return null
  const entries = rows.map(({ id, title, card }) => ({
    id, title: title || label, body: card, className: 'br-feed-slide',
  }))
  return <BuilderDeck key={rows.map(row => row.id).join(',')} entries={entries} feed
    initial={start < rows.length ? start : 0} label={label} fa={fa} options={options} />
}
