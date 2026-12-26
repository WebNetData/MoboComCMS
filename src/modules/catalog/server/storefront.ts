import { cache } from 'react'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'

/** The storefront is opt-in; plan subscriptions remain available independently. Asked once per server render. */
export async function storefrontEnabledFrom(reader?: Prisma.TransactionClient) {
  const setting = await (reader ?? db).setting.findUnique({ where: { key: 'storeEnabled' } })
  return setting?.value === 'true' && await isModuleEnabled('store', reader)
}

export const isStoreEnabled = cache(() => storefrontEnabledFrom())
