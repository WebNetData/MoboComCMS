import { latinDigits } from '@/shared/text/digits'
import type { MiniAppDiscover } from './miniapp-feed'

const fold = (text: string) => latinDigits(text).toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
  .replace(/[\u064b-\u065f\u0640]/g, '').replace(/[\s\u200c]+/g, ' ').trim()

/** Search only the already authorized, bounded public feed. Never persist search terms. */
export function searchMiniApp(data: MiniAppDiscover, query: string): MiniAppDiscover {
  const phrase = fold(query.slice(0, 100))
  if (!phrase) return data
  const terms = phrase.split(' ')
  const matches = (...fields: string[]) => {
    const text = fold(fields.join(' '))
    return terms.every(term => text.includes(term))
  }
  return {
    sections: data.sections.filter(item => matches(item.label)),
    products: data.products.filter(item => matches(item.name, item.category)),
    posts: data.posts.filter(item => matches(item.title, item.excerpt)),
    showcase: data.showcase.filter(item => matches(item.title, item.meta)),
  }
}
