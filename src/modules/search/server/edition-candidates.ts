import { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type { ItemType } from '@/modules/content/domain/items'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { PERSIAN_SEARCH_LETTERS } from '@/shared/text/persian'
import { typoCandidateTerms } from '@/modules/search/domain/typo-correction'
import { formEditionCandidates } from '@/modules/forms/server/search-editions'

const letters = PERSIAN_SEARCH_LETTERS.from + '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩ًٌٍَُِّْٰٕٖٜٟٓٔٗ٘ٙٚٛٝٞـ'
const replacements = PERSIAN_SEARCH_LETTERS.to + '01234567890123456789'
// PostgreSQL's locale can classify Indic vowel signs as alphanumeric. The ranker
// separates them as Unicode marks, so the SQL prefilter must use the same boundaries.
const combiningMarks = Array.from({ length: 0x2000 - 0x300 }, (_, offset) => String.fromCharCode(offset + 0x300))
  .filter(char => /\p{M}/u.test(char)).join('')
// Match the Unicode marks and the other separators in one run. A second translate()
// would scan the entire mark alphabet for every character, even in ASCII text.
const separators = `(?:[^[:alnum:]]|[${combiningMarks}])+`

export type EditionCandidate = { source: 'publication' | 'catalog' | 'form'; type: string; id: number }

function titleTypoMatch(tokens: string[]) {
  const options = tokens.flatMap((token, index) => {
    const terms = typoCandidateTerms([token])
    if (!terms.length) return []
    const originalWords = tokens.filter((_, wordIndex) => index !== wordIndex)
      .map(word => Prisma.sql`strpos(' ' || trim(normalized.title) || ' ', ${' ' + word + ' '}) > 0`)
    const overlap = Prisma.join(terms.map(term => Prisma.sql`(strpos(normalized.title, ${term}) > 0)::int`), ' + ')
    // Swapping adjacent letters can change up to four trigrams.
    return [Prisma.sql`(${Prisma.join([...originalWords, Prisma.sql`(${overlap}) >= ${Math.max(1, terms.length - 4)}`], ' AND ')})`]
  })
  return options.length ? Prisma.join(options, ' OR ') : Prisma.sql`false`
}

/** Select from live fields only. Both publication owners recheck every candidate before it is returned. */
export async function editionCandidates(options: {
  locale: TranslationLocale
  tokens: string[]
  catalogTypes: ItemType[]
  includePosts: boolean
  includePages: boolean
  includeForms: boolean
  now: Date
  since: Date | null
  limit: number
  match?: 'title-typo'
}) {
  const { locale, tokens, catalogTypes, includePosts, includePages, includeForms, now, since, limit, match } = options
  const titleOnly = match === 'title-typo'
  const publishedThrough = now.toISOString()
  const matches = (text: Prisma.Sql) => Prisma.join(tokens.map(term => term.length < 3 && !/\d/.test(term)
    ? Prisma.sql`strpos(' ' || ${text}, ${' ' + term}) > 0`
    : Prisma.sql`(strpos(${text}, ${term}) > 0 OR strpos(replace(normalized.title, ' ', ''), ${term}) > 0)`), ' AND ')
  const normalize = (value: Prisma.Sql) => Prisma.sql`regexp_replace(
    translate(lower(${value}), ${letters}, ${replacements}), ${separators}, ' ', 'g'
  )`
  // Plain ASCII words separated by single spaces already have canonical boundaries.
  // Leave other whitespace, punctuation and non-ASCII input to the full normalizer.
  const title = Prisma.sql`CASE WHEN candidate.title COLLATE "C" ~ '^[A-Za-z0-9]+( [A-Za-z0-9]+)*$'
    THEN lower(candidate.title) ELSE ${normalize(Prisma.sql`candidate.title`)} END`
  const publicationRules: Prisma.Sql[] = []
  if (includePages) publicationRules.push(Prisma.sql`edition.kind = 'pages' AND page.status = 'PUBLISHED'`)
  if (includePosts) publicationRules.push(Prisma.sql`edition.kind = 'posts' AND post.status = 'PUBLISHED'
    AND post."publishedAt" <= ${publishedThrough}::timestamp AND post.access = 'PUBLIC' AND post."audienceGroups" = ''`)
  const sources: Prisma.Sql[] = []
  if (publicationRules.length) sources.push(Prisma.sql`
    SELECT 'publication' AS source, CASE WHEN edition.kind = 'pages' THEN 'page' ELSE 'post' END AS type,
      edition.id, edition."liveTitle" AS title, edition."liveSummary" AS summary,
      ${titleOnly ? Prisma.sql`''` : Prisma.sql`COALESCE(edition."liveSearchText", ${normalize(Prisma.sql`edition."liveDocument"`)})`} AS body,
      edition."publishedAt" AS published
    FROM "ContentTranslation" AS edition
    LEFT JOIN "Page" AS page ON page.id = edition."pageId"
    LEFT JOIN "Post" AS post ON post.id = edition."postId"
    WHERE edition.locale = ${locale} AND edition."publishedAt" <= ${publishedThrough}::timestamp
      AND edition."publicationUpdated" IS NOT NULL
      AND (${Prisma.join(publicationRules, ' OR ')})
      AND EXISTS (
        SELECT 1 FROM "ContentTranslationPath" AS path
        WHERE path.kind = edition.kind AND path.locale = edition.locale
          AND path.slug = edition."liveSlug" AND path."translationId" = edition.id
      )
  `)
  const catalogBody = Prisma.sql`
    regexp_replace(
      regexp_replace(edition."liveBody", '</(p|div|li|h[1-6]|blockquote|tr|td|th|pre|section|article|figcaption|caption)\\s*>|<\\s*br\\s*/?>', ' ', 'gi'),
      '<[^>]*>', '', 'g'
    )
  `
  if (catalogTypes.length) sources.push(Prisma.sql`
    SELECT 'catalog' AS source, edition.type, edition."itemId" AS id,
      edition."liveTitle", edition."liveSummary",
      ${titleOnly ? Prisma.sql`''` : Prisma.sql`COALESCE(edition."liveSearchText", ${normalize(catalogBody)})`}, edition."publishedAt"
    FROM "CatalogEdition" AS edition
    WHERE edition.locale = ${locale} AND edition."publishedAt" <= ${publishedThrough}::timestamp
      AND edition.type IN (${Prisma.join(catalogTypes)})
  `)
  if (includeForms) sources.push(formEditionCandidates(locale, now))
  if (!tokens.length || !sources.length) return []
  return db.$queryRaw<EditionCandidate[]>`
    SELECT candidate.source, candidate.type, candidate.id
    FROM (${Prisma.join(sources, ' UNION ALL ')}) AS candidate(source, type, id, title, summary, body, published)
    CROSS JOIN LATERAL (
      SELECT ${title} AS title,
        ${titleOnly ? Prisma.sql`''` : normalize(Prisma.sql`concat_ws(' ', candidate.title, candidate.summary)`)} AS metadata
      -- Keep the projection intact. Flattening repeats Unicode normalization
      -- for every trigram of a typo, and for both metadata and body matches.
      OFFSET 0
    ) AS normalized
    WHERE (${titleOnly ? titleTypoMatch(tokens) : Prisma.sql`CASE WHEN ${matches(Prisma.sql`normalized.metadata`)} THEN true
      ELSE ${matches(Prisma.sql`concat_ws(' ', normalized.metadata, candidate.body)`)}
    END`})
      ${since ? Prisma.sql`AND candidate.published >= ${since.toISOString()}::timestamp` : Prisma.empty}
    ORDER BY candidate.published DESC, candidate.type ASC, candidate.id DESC
    LIMIT ${limit}
  `
}
