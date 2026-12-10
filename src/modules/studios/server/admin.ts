import { db } from '@/platform/database/prisma'
import { validateCover } from '@/shared/content/cover'
import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { latinDigits } from '@/shared/text/digits'
import { live } from './queries'

export async function adminStudios(input: { q?: string; page?: number; desk?: boolean; info?: string; catalog?: string; sort?: string }) {
  const q = String(input.q || '').trim().slice(0, 80)
  const requested = Math.max(1, Math.min(100_000, Math.trunc(Number(input.page)) || 1))
  const filters: Prisma.StudioWhereInput[] = []
  if (q) {
    const digits = latinDigits(q).replace(/^#/, ''), id = Number(digits)
    const text = q.replace(/[\\%_]/g, '\\$&')
    if (input.desk && /^\d+$/.test(digits) && id > 0 && id <= 2_147_483_647) filters.push({ id })
    else filters.push({ name: { contains: input.desk ? text : q, ...(input.desk && { mode: 'insensitive' }) } })
  }
  if (input.info === 'complete') filters.push({ logo: { not: '' }, summary: { not: '' }, website: { not: '' } })
  if (input.info === 'logo' || input.info === 'summary' || input.info === 'website') filters.push({ [input.info]: '' })

  const title = live(new Date())
  const [games, software] = input.desk
    ? await Promise.all([isModuleEnabled('games'), isModuleEnabled('software')]) : [false, false]
  const gamesFilter: Prisma.StudioWhereInput[] = games ? [{ gamesDeveloped: { some: title } }, { gamesPublished: { some: title } }] : []
  const softwareFilter: Prisma.StudioWhereInput[] = software ? [{ softwareDeveloped: { some: title } }, { softwarePublished: { some: title } }] : []
  if (input.catalog === 'games') filters.push(games ? { OR: gamesFilter } : { id: { in: [] } })
  if (input.catalog === 'software') filters.push(software ? { OR: softwareFilter } : { id: { in: [] } })
  if (input.catalog === 'unlinked') filters.push({ NOT: [...gamesFilter, ...softwareFilter] })
  const where = { AND: filters }
  const orderBy: Prisma.StudioOrderByWithRelationInput[] = input.sort === 'recent'
    ? [{ updatedAt: 'desc' }, { id: 'desc' }] : [{ name: 'asc' }, { id: 'asc' }]
  const gameCredits = { where: games ? title : { id: { in: [] } } }
  const softwareCredits = { where: software ? title : { id: { in: [] } } }
  return db.$transaction(async tx => {
    const total = await tx.studio.count({ where })
    const pages = Math.max(1, Math.ceil(total / 20))
    const page = Math.min(requested, pages)
    const studios = await tx.studio.findMany({
      where, orderBy, skip: (page - 1) * 20, take: 20,
      select: { id: true, name: true, summary: true, logo: true, website: true, ...(input.desk && {
        _count: { select: { gamesDeveloped: gameCredits, gamesPublished: gameCredits, softwareDeveloped: softwareCredits, softwarePublished: softwareCredits } },
      }) },
    })
    return { studios, total, page, pages }
  }, { isolationLevel: 'RepeatableRead' })
}

export async function updateStudio(id: number, input: Record<string, unknown>) {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('شناسه نامعتبر است')
  const logo = validateCover(input.logo || '')
  const website = String(input.website || '').trim().slice(0, 2000)
  if (website) {
    let url: URL
    try { url = new URL(website) } catch { throw new Error('نشانی وب‌سایت معتبر نیست') }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('وب‌سایت باید نشانی http یا https باشد')
  }
  return db.studio.update({ where: { id }, data: { logo, website, summary: String(input.summary || '').trim().slice(0, 3000) }, select: { id: true, name: true, summary: true, logo: true, website: true } })
}

/**
 * Studios whose name holds the typed text, for the developer and publisher fields of a game or software form: the
 * name as its profile writes it, the logo, and how many titles it already made or published (to tell twins apart).
 */
export async function suggestStudios(q: unknown) {
  const query = String(q ?? '').trim().replace(/\s+/g, ' ').slice(0, 80).toLowerCase()
  if (query.length < 2) return { studios: [] }
  const rows = await db.studio.findMany({
    where: { normalizedName: { contains: query } }, orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 30,
    select: { id: true, name: true, normalizedName: true, logo: true, _count: { select: { gamesDeveloped: true, gamesPublished: true, softwareDeveloped: true, softwarePublished: true } } },
  })
  // The exact name first, then names that start with it, then the rest.
  const rank = (name: string) => (name === query ? 0 : name.startsWith(query) ? 1 : 2)
  return {
    studios: rows.sort((a, b) => rank(a.normalizedName) - rank(b.normalizedName)).slice(0, 8).map((row) => ({
      id: row.id, name: row.name, logo: row.logo,
      games: row._count.gamesDeveloped + row._count.gamesPublished, software: row._count.softwareDeveloped + row._count.softwarePublished,
    })),
  }
}
