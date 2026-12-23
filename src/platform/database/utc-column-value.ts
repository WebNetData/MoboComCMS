import { Prisma } from '@prisma/client'

/** Bind an instant for a Prisma DateTime column when writing through raw SQL. */
export function utcColumnValue(date: Date | null) {
  if (!date || !/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? '')) return date
  // PostgreSQL otherwise casts to timestamp using the database session's timezone.
  return Prisma.sql`(${date}::timestamptz AT TIME ZONE 'UTC')`
}
