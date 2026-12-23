import { Prisma } from '@prisma/client'

/** Compare instants with the UTC values Prisma stores in zone-free timestamp columns. */
export const payUtcTimestamp = (date: Date) => Prisma.sql`(${date}::timestamptz AT TIME ZONE 'UTC')`
