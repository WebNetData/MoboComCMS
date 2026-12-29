import { postsWithRules } from '@/modules/membership/server/rules'
import { directlyPricedIds } from '@/modules/paywall/server/paywall'

/** Apply the owners' extra access rules to a bounded set of public article candidates. */
export async function unrestrictedPostIds(ids: number[]) {
  const [paid, restricted] = await Promise.all([directlyPricedIds('post', ids), postsWithRules(ids)])
  return new Set(ids.filter(id => !paid.has(id) && !restricted.has(id)))
}
