import type { Prisma } from '@prisma/client'

/** Whether the member has sent a valid response through a published site form. */
export async function hasPublicFormSubmission(reader: Prisma.TransactionClient, userId: number) {
  const submission = await reader.formSubmission.findFirst({
    where: {
      userId,
      source: '',
      status: { in: ['NEW', 'READ', 'STARRED', 'ARCHIVED'] },
      stage: { not: 'REJECTED' },
      payStatus: { in: ['', 'PAID'] },
      form: { published: true },
    },
    select: { id: true },
  })
  return submission !== null
}
