/** Escape SQL LIKE wildcards in literal text passed to Prisma contains filters. */
export const containsLiteral = (text: string) => text.replace(/[\\%_]/g, '\\$&')
