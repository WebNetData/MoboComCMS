const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const loadSource = require('./connected-source-loader.cjs')

const db = new PrismaClient()
const seed = `library-watch-${randomUUID()}`
const userIds = []
const titleIds = []
let cinemaEnabled = true
let cinemaOpen = true
let underMaintenance = false

const load = loadSource({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': {
    isModuleEnabled: async (id) => id === 'download-guard' || (id === 'cinema' && cinemaEnabled),
    getModuleSettings: async () => ({ enforceTokens: true }),
  },
  '@/modules/account/server/section-access': { userOpensSection: async (section, userId) => section === 'cinema' && userIds.includes(userId) && cinemaOpen },
  '@/modules/account/server/maintenance-access': { sectionClosedFor: async (section) => section === 'cinema' && underMaintenance },
})

async function title(name, attributes = {}) {
  const row = await db.cinemaTitle.create({ data: { slug: `${seed}-${name}`, title: name, status: 'PUBLISHED', ...attributes } })
  titleIds.push(row.id)
  return row.id
}

async function link(ownerType, ownerId, disabled = false) {
  return db.mediaLink.create({ data: { ownerType, ownerId, disabled, kind: 'STREAM', url: 'https://example.invalid/video.mp4' } })
}

async function progress(userId, ownerType, ownerId, data = {}) {
  await db.cinemaWatchProgress.create({ data: { userId, ownerType, ownerId, positionSeconds: 90, durationSeconds: 360, ...data } })
}

async function main() {
  process.env.NEXTAUTH_SECRET ??= 'isolated-library-test-signing-key'
  const { libraryCinemaProgress } = load('src/modules/cinema/server/library-progress.ts')
  const { checkPageToken } = load('src/modules/downloads/server/guard.ts')
  for (const suffix of ['owner', 'other']) {
    const user = await db.user.create({ data: { email: `${seed}-${suffix}@example.invalid`, passwordHash: 'test-only' } })
    userIds.push(user.id)
  }
  const [owner, other] = userIds
  const film = await title('Continue film')
  const series = await title('Continue series')
  const season = await db.cinemaSeason.create({ data: { titleId: series, number: 2 } })
  const episode = await db.cinemaEpisode.create({ data: { seasonId: season.id, number: 3 } })
  const filmLink = await link('title', film)
  await link('episode', episode.id)
  const finished = await title('Finished film')
  await link('title', finished)
  const draft = await title('Draft film', { status: 'DRAFT' })
  await link('title', draft)
  const removed = await title('Unavailable film')
  await link('title', removed, true)
  await progress(owner, 'title', film, { updatedAt: new Date('2026-11-01') })
  await progress(owner, 'episode', episode.id, { updatedAt: new Date('2026-11-02') })
  await progress(owner, 'title', finished, { completedAt: new Date() })
  await progress(owner, 'title', draft)
  await progress(owner, 'title', removed)

  const library = await libraryCinemaProgress(owner)
  assert.equal(library.historyCount, 5)
  assert.deepEqual(library.items.map(({ title, percent }) => [title, percent]), [['Continue series', 25], ['Continue film', 25]])
  assert.match(library.items[0].subtitle, /S2E3/)
  const resume = new URL(library.items[1].href, 'https://example.invalid')
  assert.equal(resume.pathname, `/watch/${filmLink.id}`)
  assert.equal(checkPageToken(resume.searchParams.get('t'), `l${filmLink.id}`, owner), 'ok')
  assert.equal(checkPageToken(resume.searchParams.get('t'), `l${filmLink.id}`, other), 'invalid')
  assert.deepEqual(await libraryCinemaProgress(other), { historyCount: 0, items: [] })
  cinemaOpen = false
  assert.equal(await libraryCinemaProgress(owner), null)
  cinemaOpen = true
  underMaintenance = true
  assert.equal(await libraryCinemaProgress(owner), null)
  underMaintenance = false
  cinemaEnabled = false
  assert.equal(await libraryCinemaProgress(owner), null)
  console.log('Library cinema progress, account isolation, signed links and closed sections passed.')
}

main().finally(async () => {
  const episodes = await db.cinemaEpisode.findMany({ where: { season: { titleId: { in: titleIds } } }, select: { id: true } })
  await db.mediaLink.deleteMany({ where: { OR: [
    { ownerType: 'title', ownerId: { in: titleIds } },
    { ownerType: 'episode', ownerId: { in: episodes.map(({ id }) => id) } },
  ] } })
  await db.cinemaTitle.deleteMany({ where: { id: { in: titleIds } } })
  await db.user.deleteMany({ where: { id: { in: userIds } } })
  await db.$disconnect()
}).catch((error) => { console.error(error); process.exitCode = 1 })
