import { Prisma } from '@prisma/client'
import { IRANIAN_BANKS } from '@/modules/billing/domain/card-transfer'

const bankNameAffixes = '(^بانک[[:space:]]*|[[:space:]]+ایران$)'
const knownBankKeys = IRANIAN_BANKS.map(name => name.replace(/(^بانک\s*|\s+ایران$)/gu, ''))

/** Include earlier registrations even when an intermediate record changed identifiers. */
export async function bankReferenceScope(tx: Prisma.TransactionClient, bankAccountId: number) {
  const rows = await tx.$queryRaw<{ id: number }[]>`
    WITH RECURSIVE normalized AS (
      SELECT "id", "archivedAt" IS NOT NULL AS archived, "collectionUse" = 'MOBOCOM_PAY' AS dedicated,
        lower(regexp_replace(trim(translate("bankName", 'كي', 'کی')), ${bankNameAffixes}, '', 'g')) AS bank,
        NULLIF(mobocom_bank_digits("cardNumber"), '') AS card,
        NULLIF(mobocom_bank_digits("sheba"), '') AS iban,
        NULLIF(mobocom_bank_digits("accountNumber"), '') AS account
      FROM "BankAccount"
    ), destinations AS (
      SELECT *, bank IN (${Prisma.join(knownBankKeys)}) AS known_bank FROM normalized
    ), root AS (
      SELECT * FROM destinations WHERE "id" = ${bankAccountId}
    ), related AS (
      SELECT * FROM root
      UNION
      SELECT candidate.*
      FROM related prior
      CROSS JOIN root
      JOIN destinations candidate ON (
        prior.card = candidate.card OR prior.iban = candidate.iban
        OR (prior.account = candidate.account
          AND (prior.bank = candidate.bank OR (
            (prior.archived OR candidate.archived OR prior.dedicated OR candidate.dedicated)
            AND NOT (prior.known_bank AND candidate.known_bank)
          ))
          AND NOT (root.known_bank AND candidate.known_bank AND root.bank <> candidate.bank)
        )
      )
    )
    SELECT "id" FROM related`
  return { in: rows.map(row => row.id) }
}
