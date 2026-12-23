const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')

const db = new PrismaClient()
const codes = ['en', 'ar', 'tr']
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, getModuleStates: async () => ({}) },
  '@/modules/site/server/maintenance': { closedSectionPlugins: async () => new Set() },
  './editions': { siteEditions: async () => ({ codes }) },
  react: { ...require('react'), cache: fn => fn },
})
const { catalogDigest, catalogDetail, catalogPath, catalogPublicationCards } = load('src/modules/content/server/translations/catalog.ts')
const { catalogProfileRoutes } = load('src/modules/content/server/translations/catalog-profile.ts')
const { catalogSitemapRows, nextCatalogSitemapId } = load('src/modules/content/server/translations/catalog-sitemap.ts')

async function main() {
  const slug = 'seo-profile-' + randomUUID()
  const publishedAt = new Date(Date.now() - 1500)
  const publication = { status: 'PUBLISHED', publishedAt }
  const { person, artist, film, album, celebrity } = await db.$transaction(async tx => {
    const person = await tx.cinemaPerson.create({ data: { name: slug, normalizedName: slug } })
    const artist = await tx.musicArtist.create({ data: { name: slug, slug } })
    const film = await tx.cinemaTitle.create({ data: { title: slug, slug, ...publication } })
    await tx.cinemaCredit.create({ data: { titleId: film.id, personId: person.id, role: 'CAST' } })
    const album = await tx.musicAlbum.create({ data: { title: slug, slug, artistId: artist.id, ...publication } })
    const celebrity = await tx.celebrity.create({ data: { name: slug, normalizedName: slug, slug,
      cinemaPersonId: person.id, musicArtistId: artist.id } })
    return { person, artist, film, album, celebrity }
  })
  const refs = [{ type: 'person', id: person.id }, { type: 'artist', id: artist.id }]
  try {
    const cards = await catalogPublicationCards(refs)
    for (const ref of refs) {
      const card = cards.get(`${ref.type}:${ref.id}`)
      assert.equal(card?.access, 'PUBLIC')
      const hash = catalogDigest(card)
      await db.catalogEdition.createMany({ data: ['en', ref.type === 'person' ? 'ar' : 'tr'].map(locale => ({
        type: ref.type, itemId: ref.id, locale, editedBy: 1, title: slug, summary: '', body: '',
        sourceHash: hash, liveHash: hash, liveTitle: `${slug} ${locale}`, publishedAt, publishedBy: 1,
      })) })
    }
    const [cinema, music] = refs
    const defaultPath = '/celebrities/' + slug
    const links = { en: catalogPath('en', cinema), ar: catalogPath('ar', cinema), tr: catalogPath('tr', music) }
    for (const ref of refs) assert.deepEqual(await catalogProfileRoutes(ref.type, ref.id), { defaultPath, links })
    // Both editions remain stored, but only one URL for that language is published in XML.
    assert.equal((await catalogDetail('artist', artist.id, 'en')).path, catalogPath('en', music))
    const sitemap = (locale, ref) => catalogSitemapRows(locale, ref.type, ref.id - 1, ref.id)
    for (const [locale, ref] of [['en', cinema], ['ar', cinema], ['tr', music]]) {
      const rows = await sitemap(locale, ref)
      assert.equal(rows.length, 1)
      assert.deepEqual({ path: rows[0].path, defaultPath: rows[0].defaultPath, links: rows[0].links },
        { path: links[locale], defaultPath, links })
    }
    assert.deepEqual(await sitemap('en', music), [])
    assert.notEqual(await nextCatalogSitemapId('en', 'artist', artist.id - 1), artist.id)
    assert.equal(await nextCatalogSitemapId('en', 'person', person.id - 1), person.id)

    await db.catalogEdition.update({ where: { type_itemId_locale: { type: 'person', itemId: person.id, locale: 'en' } },
      data: { publishedAt: null } })
    const fallback = { ...links, en: catalogPath('en', music) }
    assert.deepEqual(await catalogProfileRoutes('artist', artist.id), { defaultPath, links: fallback })
    assert.equal((await sitemap('en', music))[0].path, fallback.en)
    assert.deepEqual(await sitemap('en', cinema), [])
    console.log('Profile alternates, duplicate sitemap exclusion and fallback passed')
  } finally {
    await db.$transaction([
      db.catalogEdition.deleteMany({ where: { OR: refs.map(({ type, id }) => ({ type, itemId: id })) } }),
      db.celebrity.delete({ where: { id: celebrity.id } }),
      db.cinemaCredit.deleteMany({ where: { titleId: film.id, personId: person.id } }),
      db.cinemaTitle.delete({ where: { id: film.id } }),
      db.cinemaPerson.delete({ where: { id: person.id } }),
      db.musicAlbum.delete({ where: { id: album.id } }),
      db.musicArtist.delete({ where: { id: artist.id } }),
    ])
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
