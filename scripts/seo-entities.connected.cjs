// Real PostgreSQL forums, topics, studios, film people, collections and categories through the sitemap's
// entity lists. The lists are read for the whole site; the assertions only look at this script's own rows.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript-api'), { PrismaClient } = require('@prisma/client')
const { generateKeyPairSync, verify } = require('node:crypto')
const { createServer } = require('node:http')
const { once } = require('node:events')
const prisma = new PrismaClient(), seed = `seoent${Date.now()}`
const fixtureRoutingKey = key => seed + '.' + key
const cache = new Map()
let publicSite = { navigation: [], footer: [] }
let editions = ['en', 'ar']
let seoPermission = false
const disabledModules = new Set()
let scheduledMarkupEnabled = false
let directoryStoreEnabled
let membershipIndexEnabled
let vendorEnabled = false
function load(file) {
  if (file.endsWith('.cjs')) return require(path.resolve(file))
  const full = path.resolve(file.endsWith('.ts') || file.endsWith('.tsx') ? file : fs.existsSync(`${file}.ts`) ? `${file}.ts` : fs.existsSync(`${file}.tsx`) ? `${file}.tsx` : path.join(file, 'index.ts'))
  if (cache.has(full)) return cache.get(full).exports
  const mod = { exports: {} }; cache.set(full, mod)
  const source = ts.transpileModule(fs.readFileSync(full, 'utf8'), { fileName: full, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText
  new Function('require', 'module', 'exports', source)(name => {
    if (name === '@/platform/database/prisma' && ['state.ts', 'hosts.ts'].some(file => full.endsWith(path.join('server', 'routes', file)))) {
      return { db: { setting: { findUnique: ({ where }) => prisma.setting.findUnique({ where: { key: fixtureRoutingKey(where.key) } }) } } }
    }
    if (name === '@/platform/database/prisma') return { db: prisma }
    if (name === 'next/headers' && path.basename(full) === 'sitemap.ts') return { headers: async () => new Headers() }
    if (name === '@/platform/observability/logger') return { logEvent: () => {} }
    if (name === '@/modules/site/server/seo' && path.basename(full) === 'search-console.ts') return { siteBase: async () => 'https://www.example.invalid' }
    if (name === '@/modules/settings/server' && path.basename(full) === 'sitemap.ts') {
      const settings = load('src/modules/settings/server.ts')
      return { ...settings, getSettings: async () => ({
        ...await settings.getSettings(),
        ...(directoryStoreEnabled === undefined ? {} : { storeEnabled: String(directoryStoreEnabled) }),
      }) }
    }
    if (name === '@/modules/settings/server' && full.endsWith(path.join('repository', 'server', 'vendor.ts'))) {
      return { readJsonSetting: async () => ({ enabled: vendorEnabled }) }
    }
    if (path.basename(full) === 'scheduled-markup.ts') {
      if (name === './config') return { getSeoConfig: async () => ({ scheduledMarkupCheck: scheduledMarkupEnabled }) }
      if (name === '@/modules/settings/server') {
        const settings = load('src/modules/settings/server.ts')
        return {
          acquireLease: (key, ttl) => settings.acquireLease(key + '.' + seed, ttl),
          readJsonSetting: (key, reader) => settings.readJsonSetting(key + '.' + seed, reader),
          writeJsonSetting: (key, report) => settings.writeJsonSetting(key + '.' + seed, report),
        }
      }
    }
    if (name === '@/extensions/server/modules') return { isModuleEnabled: async id => !disabledModules.has(id),
      moduleGuard: async id => disabledModules.has(id) ? new Response(null, { status: 404 }) : null, getModuleSettings: async () => ({}),
      getModuleStates: async () => Object.fromEntries([...disabledModules].map(id => [id, false])) }
    if (name === '@/extensions/server/state' && path.basename(full) === 'sitemap.ts') {
      const state = load('src/extensions/server/state.ts')
      return { ...state, getPublicExtensionRuntime: async () => {
        const runtime = await state.getPublicExtensionRuntime()
        return {
          ...runtime,
          businesses: { ...runtime.businesses, enabled: !disabledModules.has('businesses') && !disabledModules.has('reviews') },
          music: { ...runtime.music, enabled: runtime.music?.enabled !== false && !disabledModules.has('music') },
          games: { ...runtime.games, enabled: runtime.games?.enabled !== false && !disabledModules.has('games') },
          cinema: { ...runtime.cinema, enabled: runtime.cinema?.enabled !== false && !disabledModules.has('cinema') },
          community: { ...runtime.community, enabled: runtime.community?.enabled !== false && !disabledModules.has('community') },
          vpn: { ...runtime.vpn, enabled: !disabledModules.has('vpn') },
          forum: { ...runtime.forum, enabled: runtime.forum?.enabled !== false && !disabledModules.has('forum') },
          software: { ...runtime.software, enabled: runtime.software?.enabled !== false && !disabledModules.has('software') },
          'mobocom-pay': { ...runtime['mobocom-pay'], enabled: !disabledModules.has('mobocom-pay') },
          ...(directoryStoreEnabled === undefined ? {} : { store: { ...runtime.store, enabled: directoryStoreEnabled } }),
          ...(membershipIndexEnabled === undefined ? {} : { membership: { ...runtime.membership, enabled: membershipIndexEnabled } }),
        }
      } }
    }
    if (name === '@/modules/membership/server/membership') return { getViewer: async () => null, isMember: async () => false }
    if (name === '@/modules/notifications/server/inbox') return { createInboxEvent: async () => {} }
    if (name === '@/modules/content/server/translations/editions' || (name === './editions' && full.includes('translations'))) {
      return { siteEditions: async () => ({ codes: editions }) }
    }
    if (name === '@/modules/identity/server/access' && full.endsWith(path.join('seo', 'server', 'http', 'admin.ts'))) {
      return { requirePerm: async (_req, permission) => permission === 'settings.manage' && seoPermission ? { id: 1 } : null }
    }
    if (name === '@/modules/site/config/store' && path.basename(full) === 'link-audit.ts') return { getPublicSiteConfig: async () => publicSite }
    if (name === 'react') return { ...require('react'), cache: fn => fn }
    if (name.endsWith('.json')) return JSON.parse(fs.readFileSync(name.startsWith('@/') ? `src/${name.slice(2)}` : path.join(path.dirname(full), name), 'utf8'))
    if (name.startsWith('@/')) return load(`src/${name.slice(2)}`)
    if (name.startsWith('.')) return load(path.join(path.dirname(full), name))
    return require(name)
  }, mod, mod.exports)
  return mod.exports
}
const seo = load('src/modules/seo/server/sitemap-entities.ts'), rules = load('src/modules/seo/domain/seo.ts')
const live = { status: 'PUBLISHED', publishedAt: new Date(Date.now() - 60_000) }

async function checkCommunityTags(user) {
  const { homeFeed, hasPublicCommunityTag, trendingTags } = load('src/modules/community/server/community.ts')
  const { communityTagPath } = load('src/modules/community/domain/community.ts')
  const { publicSitemapSources } = load('src/modules/site/server/pages/sitemap.ts')
  const { scheduledEditionSamples } = load('src/modules/seo/server/edition-audit.ts')
  const { runSeoLinkStructure } = load('src/modules/seo/server/link-structure.ts')
  const tag = `${seed}_بازی`
  const prefixed = tag + '99'
  const hidden = seed + '_hidden'
  const followers = seed + '_followers'
  const privateTag = seed + '_private'
  const fragment = seed + '_fragment'
  const other = await prisma.user.create({ data: { email: `${seed}-private@example.invalid`, passwordHash: 'test-only' } })
  await prisma.userProfile.create({ data: { userId: other.id, username: seed, privacy: '{"profile":"PRIVATE"}' } })
  const post = data => prisma.communityPost.create({ data: { authorId: user.id, ...data } })
  const visible = await post({ content: `#${tag.toUpperCase()}` })
  await post({ content: `#${hidden}`, status: 'HIDDEN' })
  const own = await post({ content: `#${followers}`, visibility: 'FOLLOWERS' })
  await post({ authorId: other.id, content: `#${privateTag}` })
  await post({ content: `https://example.invalid/#${fragment}` })
  await prisma.communityPost.createMany({ data: Array.from({ length: 101 }, () => ({
    authorId: user.id, content: `#${prefixed}`, createdAt: new Date(visible.createdAt.getTime() + 1),
  })) })

  for (const excluded of [hidden, followers, privateTag, fragment, seed + '_missing']) {
    assert.equal(await hasPublicCommunityTag(excluded), false, excluded)
  }
  assert.equal(await hasPublicCommunityTag(tag), true)
  assert.deepEqual((await homeFeed(null, { tag })).posts.map(row => row.id), [visible.id])
  assert.deepEqual((await homeFeed(user.id, { tag: followers })).posts.map(row => row.id), [own.id])
  const trends = (await trendingTags(7, 100)).map(row => row.tag)
  assert.ok(trends.includes(tag))
  assert.ok([hidden, followers, privateTag, fragment].every(value => !trends.includes(value)))

  const paths = async () => (await publicSitemapSources()).sources.filter(row => row.section === 'community-tag')
    .map(row => new URL(row.url).search)
  assert.deepEqual((await paths()).filter(value => decodeURIComponent(value).includes(seed)).sort(),
    [communityTagPath(tag).slice(5), communityTagPath(prefixed).slice(5)].sort())
  const progress = { originals: {}, originalIds: {}, translations: {} }
  const first = await scheduledEditionSamples(null, progress)
  const second = await scheduledEditionSamples(null, first.progress)
  assert.deepEqual([first, second].flatMap(result => result.samples.filter(row => row.section === 'community-tag').map(row => row.path)),
    [communityTagPath(tag), communityTagPath(prefixed)].sort())
  const previousFetch = global.fetch
  const requests = []
  global.fetch = async (url, options) => {
    requests.push(url.pathname + url.search)
    assert.equal(options.credentials, 'omit')
    return new Response(null, { status: 404 })
  }
  try {
    const graph = path => runSeoLinkStructure(new URLSearchParams({ kind: 'community-tag', linkPath: path }))
    assert.equal((await graph(communityTagPath(tag))).linkPathUnavailable, true, 'the accepted path reaches the public reader')
    assert.equal((await graph(communityTagPath(tag) + '&mode=following')).invalidLinkPath, true)
    assert.deepEqual(requests, [communityTagPath(tag)])
  } finally { global.fetch = previousFetch }
  disabledModules.add('community')
  try {
    assert.deepEqual(await paths(), [])
    assert.ok(!(await scheduledEditionSamples(null, progress)).samples.some(row => row.section === 'community-tag'))
  } finally { disabledModules.delete('community') }
  await prisma.communityPost.deleteMany({ where: { authorId: { in: [user.id, other.id] } } })
  await prisma.user.delete({ where: { id: other.id } })
  console.log('Community tag SEO: exact public posts, privacy, sitemap, rotation, and module mode passed')
}

async function checkRepositorySeo() {
  const { publicListing, publicRepositorySeoRows } = load('src/modules/repository/server/vendor.ts')
  const { publicSitemapSources } = load('src/modules/site/server/pages/sitemap.ts')
  const { originalLinkSourceWindow, scheduledEditionSamples } = load('src/modules/seo/server/edition-audit.ts')
  const fixtures = []
  async function add(name, kind, active, published, storageState = 'READY') {
    const slug = seed + '-' + name
    const row = await prisma.repoProduct.create({ data: {
      slug, name: slug, kind, active,
      releases: { create: {
        version: '1.0.0', fileId: slug + '.zip', size: 12, sha256: 'a'.repeat(64), published, storageState,
        ...(storageState === 'STAGING' ? { uploadTokenHash: 'b'.repeat(64) } : {}),
      } },
    } })
    fixtures.push(row.id)
    return row
  }
  try {
    const plugin = await add('plugin', 'PLUGIN', true, true)
    const theme = await add('theme', 'THEME', true, true)
    await add('reserved', 'PLATFORM', true, true)
    await add('inactive', 'PLUGIN', false, true)
    await add('draft', 'THEME', true, false)
    await add('staging', 'PLUGIN', true, false, 'STAGING')
    const path = row => '/repository/' + row.slug
    const expected = [path(plugin), path(theme)]
    const repositorySources = async () => (await publicSitemapSources()).sources
      .filter(row => row.section === 'repository-index' || row.section === 'repository-package')
      .map(row => new URL(row.url).pathname)
    assert.equal(await publicRepositorySeoRows(0, 20), null)
    assert.deepEqual(await repositorySources(), [])
    vendorEnabled = true
    assert.deepEqual((await publicListing({ q: seed })).map(path).sort(), expected)
    const sources = await repositorySources()
    assert.ok(sources.includes('/repository'))
    assert.deepEqual(sources.filter(value => value.includes(seed)), expected)
    const first = await originalLinkSourceWindow('repository-package', plugin.id - 1, 1)
    assert.deepEqual(first, { entries: [{ path: path(plugin), title: '' }], next: plugin.id })
    assert.equal((await originalLinkSourceWindow('repository-package', first.next, 1)).entries[0].path, path(theme))
    const progress = { originals: {}, originalIds: { 'repository-package': plugin.id - 1 }, translations: {} }
    const round = await scheduledEditionSamples(null, progress)
    const following = await scheduledEditionSamples(round.locale, round.progress)
    assert.equal(round.samples.find(row => row.section === 'repository-index').path, '/repository')
    assert.deepEqual([round, following].map(result => result.samples.find(row => row.section === 'repository-package')?.path), expected)
    disabledModules.add('repository')
    assert.deepEqual(await repositorySources(), [])
    assert.deepEqual(await originalLinkSourceWindow('repository-package', 0, 1), { entries: [], next: null })
    const disabled = await scheduledEditionSamples(null, progress)
    assert.ok(disabled.samples.every(row => !row.section.startsWith('repository-')))
    console.log('Repository SEO: published package visibility, sitemap, stable ID cursor, scheduled sampling and both availability gates passed.')
  } finally {
    disabledModules.delete('repository')
    vendorEnabled = false
    await prisma.repoProduct.deleteMany({ where: { id: { in: fixtures } } })
  }
}

async function main() {
  await checkRepositorySeo()
  const { tehranDay } = load('src/shared/time/day.ts')
  const { analyticsDashboard } = load('src/modules/analytics/server/dashboard.ts')
  const { recordServerMissingDocument } = load('src/modules/analytics/server/collect.ts')
  const day = tehranDay(new Date())
  const missing = '/history/' + seed, bad = '/obsolete/' + seed, good = '/p/' + seed
  const otherMissing = Array.from({ length: 15 }, (_, index) => missing + '-other-' + index)
  try {
    await prisma.analyticsDaily.createMany({ data: [{ day, path: bad, views: 499 }, { day, path: good, views: 500 }] })
    await prisma.analyticsDimension.createMany({ data: [
      { day, dim: 'missing-page', value: missing, count: 500 },
      ...otherMissing.map((value, index) => ({ day, dim: 'missing-page', value, count: 490 - index })),
      { day, dim: 'server-missing-page', value: bad, count: 1 },
    ] })
    await recordServerMissingDocument(missing + '?campaign=fixture')
    await recordServerMissingDocument(missing)
    await recordServerMissingDocument(missing + '/123456')
    const report = await analyticsDashboard(7)
    assert.ok(report.pages.some(row => row.path === bad))
    assert.ok(!report.missingPages.some(row => row.value === bad), 'the wrong destination is below the visible missing-page list')
    assert.equal(report.missingPages.find(row => row.value === missing)?.replacement, good)
    assert.deepEqual(report.serverMissingPages.find(row => row.value === missing), {
      value: missing, count: 2, replacement: good,
    })
    assert.ok(report.serverMissingPages.some(row => row.value === missing + '/:id'))
    assert.ok(!report.missingPages.some(row => row.value === missing + '/:id'))
  } finally {
    await prisma.analyticsDaily.deleteMany({ where: { day, path: { in: [bad, good] } } })
    await prisma.analyticsDimension.deleteMany({ where: {
      day, dim: { in: ['missing-page', 'server-missing-page'] }, value: { in: [missing, bad, ...otherMissing, missing + '/:id'] },
    } })
  }

  // ---- forums: what a visitor may read, by the forum's own rule
  const user = await prisma.user.create({ data: { email: `${seed}@example.invalid`, passwordHash: 'test-only' } })
  await checkCommunityTags(user)
  const group = await prisma.forumGroup.create({ data: { slug: seed, name: seed } })
  const forum = (name, data = {}) => prisma.forumCategory.create({ data: { slug: `${seed}-${name}`, title: `${seed} ${name}`, sortOrder: 9500, ...data } })
  const open = await forum('open'), vip = await forum('vip', { access: 'MEMBERS' }), club = await forum('club', { permissions: { create: [{ groupId: group.id, level: 'CREATE' }] } })
  const topic = (cat, name, data = {}) => prisma.forumThread.create({ data: { categoryId: cat.id, userId: user.id, title: `${seed} ${name}`, ...data } })
  const seen = await topic(open, 'seen'), hidden = await topic(open, 'hidden', { status: 'HIDDEN' }), unlisted = await topic(open, 'unlisted', { listed: false }), inVip = await topic(vip, 'vip'), inClub = await topic(club, 'club')
  const forumTag = (suffix, thread) => prisma.forumTag.create({ data: {
    name: seed + suffix, topicCount: 1, threads: { create: { threadId: thread.id } },
  } })
  const tag = await forumTag('-برچسب', seen)
  const vipTag = await forumTag('-vip-tag', inVip)
  const unlistedTag = await forumTag('-unlisted-tag', unlisted)
  const hiddenTag = await forumTag('-hidden-tag', hidden)
  try {
    const path = row => '/forum/tag/' + encodeURIComponent(row.name)
    const { GUEST } = load('src/modules/forum/domain/community.ts')
    const { popularTags } = load('src/modules/forum/server/forum.ts')
    const { isPublicForumSeoTag } = load('src/modules/forum/server/seo-sources.ts')
    const { originalLinkSourceWindow, scheduledEditionSamples } = load('src/modules/seo/server/edition-audit.ts')
    const popular = (await popularTags(GUEST, 100)).map(row => row.name)
    assert.ok(popular.includes(tag.name))
    for (const excluded of [vipTag, unlistedTag, hiddenTag]) {
      assert.equal(await isPublicForumSeoTag(excluded.name), false)
      assert.ok(!popular.includes(excluded.name))
    }
    assert.equal(await isPublicForumSeoTag(tag.name), true)
    const entries = (await seo.forumSitemap()).filter(row => row.section === 'forum-tag')
    assert.ok(entries.some(row => row.path === path(tag)))
    assert.ok([vipTag, unlistedTag, hiddenTag].every(row => !entries.some(entry => entry.path === path(row))))
    const linkWindow = await originalLinkSourceWindow('forum-tag', tag.id - 1, 1)
    assert.deepEqual(linkWindow.entries.map(row => row.path), [path(tag)])
    const sample = async () => (await scheduledEditionSamples(null, {
      originals: {}, originalIds: { 'forum-tag': tag.id - 1 }, translations: {},
    })).samples.filter(row => row.section === 'forum-tag').map(row => row.path)
    assert.deepEqual(await sample(), [path(tag)])
    disabledModules.add('forum')
    assert.deepEqual(await sample(), [])
    assert.deepEqual(await originalLinkSourceWindow('forum-tag', 0, 1), { entries: [], next: null })
  } finally {
    disabledModules.delete('forum')
    await prisma.forumTag.deleteMany({ where: { id: { in: [tag.id, vipTag.id, unlistedTag.id, hiddenTag.id] } } })
  }
  const memberAuthors = []
  const profilePosts = []
  try {
    const makeAuthor = async (suffix, thread, identity, postNumber, status = 'VISIBLE') => {
      const username = `${seed}${suffix}`.slice(-20)
      const member = await prisma.user.create({ data: { email: `${username}@example.invalid`, passwordHash: 'test-only' } })
      memberAuthors.push(member.id)
      await prisma.forumProfile.create({ data: { userId: member.id, username, postCount: 1, bio: 'Fixture metadata only' } })
      if (identity) await prisma.userProfile.create({ data: { userId: member.id, username, privacy: JSON.stringify({ profile: identity }) } })
      profilePosts.push((await prisma.forumPost.create({ data: { userId: member.id, threadId: thread.id, postNumber, status, content: 'Fixture profile activity' } })).id)
      return { id: member.id, username }
    }
    const visibleAuthor = await makeAuthor('first', seen, null, 1)
    const privateActivity = await makeAuthor('only', inVip, null, 1)
    const privateIdentity = await makeAuthor('closed', seen, 'PRIVATE', 2)
    const canonicalMember = await makeAuthor('shared', seen, 'PUBLIC', 3)
    const unlistedAuthor = await makeAuthor('isolated', unlisted, null, 1)
    const hiddenAuthor = await makeAuthor('hidden', seen, null, 4, 'HIDDEN')
    const { forumProfileSeo, publicForumProfileSeoRows } = load('src/modules/forum/server/seo-sources.ts')
    const { originalLinkSourceWindow, scheduledEditionSamples } = load('src/modules/seo/server/edition-audit.ts')
    const canonicalPath = '/u/' + canonicalMember.username
    const legacyPath = '/forum/u/' + visibleAuthor.username
    disabledModules.delete('community')
    assert.equal((await forumProfileSeo(visibleAuthor.username)).indexable, true)
    assert.equal((await forumProfileSeo(visibleAuthor.username)).path, legacyPath)
    for (const author of [privateActivity, unlistedAuthor, hiddenAuthor]) {
      assert.equal((await forumProfileSeo(author.username)).indexable, false)
    }
    assert.equal((await forumProfileSeo(privateIdentity.username)).path, null)
    assert.equal((await forumProfileSeo(privateIdentity.username)).description, undefined)
    assert.deepEqual(await publicForumProfileSeoRows(visibleAuthor.id - 1, 6), [
      { id: visibleAuthor.id, path: legacyPath }, { id: privateIdentity.id, path: null }, { id: canonicalMember.id, path: canonicalPath },
    ])
    const first = await originalLinkSourceWindow('forum-profile', privateIdentity.id - 1, 1)
    assert.deepEqual(first, { entries: [], next: privateIdentity.id })
    const next = await originalLinkSourceWindow('forum-profile', first.next, 1)
    assert.deepEqual(next.entries, [{ path: canonicalPath, title: '' }])
    const scheduled = async after => (await scheduledEditionSamples(null, {
      originals: {}, originalIds: { 'forum-profile': after }, translations: {},
    })).samples.filter(row => row.section === 'forum-profile').map(row => row.path)
    assert.deepEqual(await scheduled(privateIdentity.id), [canonicalPath])
    const profiles = async after => (await scheduledEditionSamples(null, {
      originals: {}, originalIds: { 'community-profile': after }, translations: {},
    })).samples.filter(row => row.section === 'community-profile').map(row => row.path)
    assert.deepEqual(await profiles(privateIdentity.id - 1), [])
    assert.deepEqual(await profiles(privateIdentity.id), [canonicalPath])
    disabledModules.add('community')
    assert.deepEqual(await profiles(privateIdentity.id), [])
    disabledModules.delete('community')
    disabledModules.add('forum')
    assert.deepEqual(await scheduled(visibleAuthor.id - 1), [])
  } finally {
    disabledModules.delete('forum')
    await prisma.forumPost.deleteMany({ where: { id: { in: profilePosts } } })
    await prisma.user.deleteMany({ where: { id: { in: memberAuthors } } })
  }
  const { entityArchiveSeo, entityTopics, publicEntityArchiveRows } = load('src/modules/forum/server/related.ts')
  const archiveStudio = await prisma.studio.create({ data: { name: `${seed} archive studio`, normalizedName: `${seed}-archive-studio` } })
  const archiveGames = [], archiveThreads = []
  const softwareArchive = await prisma.softwareTitle.create({ data: {
    slug: `${seed}-archive-software`, title: 'Archive software', status: 'PUBLISHED', access: 'PUBLIC', publishedAt: new Date(0),
  } })
  try {
    const game = async (label, fields = {}) => {
      const row = await prisma.gameTitle.create({ data: { slug: `${seed}-archive-${label}`, title: `Archive ${label}`, status: 'PUBLISHED',
        access: 'PUBLIC', publishedAt: new Date(0), ...fields } })
      archiveGames.push(row.id)
      return { type: 'game', id: row.id }
    }
    const publicGame = await game('game', { developerStudioId: archiveStudio.id })
    const restrictedGame = await game('restricted', { audienceGroups: '[12345]' })
    const membersGame = await game('members', { access: 'MEMBERS' })
    const emptyGame = await game('empty')
    const software = { type: 'software', id: softwareArchive.id }
    const studio = { type: 'studio', id: archiveStudio.id }
    const thread = async (ref, kind, forum = open, fields = {}) => {
      const row = await prisma.forumThread.create({ data: { categoryId: forum.id, userId: user.id, itemType: ref.type,
        itemId: ref.id, title: `${ref.type} ${ref.id} ${kind}`, kind, listed: true, status: 'VISIBLE', ...fields } })
      archiveThreads.push(row.id)
      return row.id
    }
    const first = await thread(publicGame, 'QUESTION')
    const softwareThread = await thread(software, 'DISCUSSION')
    const studioThread = await thread(studio, 'QUESTION')
    const restrictedThread = await thread(restrictedGame, 'QUESTION')
    const membersThread = await thread(membersGame, 'QUESTION')
    await thread(publicGame, 'DISCUSSION')
    await thread(emptyGame, 'QUESTION', vip)
    await thread(emptyGame, 'DISCUSSION', open, { listed: false })
    await thread(emptyGame, 'QUESTION', open, { status: 'HIDDEN' })
    const path = ref => `/forum/related/${ref.type}/${ref.id}`
    assert.deepEqual(await publicEntityArchiveRows(first - 1, 25), [
      { id: first, path: path(publicGame) }, { id: softwareThread, path: path(software) }, { id: studioThread, path: path(studio) },
      { id: restrictedThread, path: null }, { id: membersThread, path: null },
    ])
    assert.deepEqual((await entityTopics(software, undefined)).topics.map(row => row.id), [softwareThread])
    assert.equal((await entityTopics(software, undefined)).kind, 'DISCUSSION')
    assert.equal((await entityTopics(software, undefined)).indexable, true)
    assert.equal((await entityTopics(software, 'QUESTION')).total, 0)
    assert.equal((await entityArchiveSeo(emptyGame)).indexable, false)
    assert.equal((await entityTopics(emptyGame, undefined)).indexable, false)
    assert.equal((await entityArchiveSeo(membersGame)).indexable, false)
    assert.equal(await entityArchiveSeo(restrictedGame), null)
    const paths = (await seo.forumSitemap()).filter(row => row.section === 'forum-related').map(row => row.path)
    for (const ref of [publicGame, software, studio]) assert.ok(paths.includes(path(ref)))
    for (const ref of [restrictedGame, membersGame, emptyGame]) assert.ok(!paths.includes(path(ref)))
    const { originalLinkSourceWindow, scheduledEditionSamples } = load('src/modules/seo/server/edition-audit.ts')
    const next = await originalLinkSourceWindow('forum-related', first, 1)
    assert.deepEqual(next, { entries: [{ path: path(software), title: '' }], next: softwareThread })
    const scheduled = await scheduledEditionSamples(null, { originals: {}, originalIds: { 'forum-related': first }, translations: {} })
    assert.ok(scheduled.samples.some(row => row.section === 'forum-related' && row.path === path(software)))
    disabledModules.add('forum')
    assert.deepEqual(await publicEntityArchiveRows(0, 25), [])
  } finally {
    disabledModules.delete('forum')
    await prisma.forumThread.deleteMany({ where: { id: { in: archiveThreads } } })
    await prisma.gameTitle.deleteMany({ where: { id: { in: archiveGames } } })
    await prisma.softwareTitle.delete({ where: { id: softwareArchive.id } })
    await prisma.studio.delete({ where: { id: archiveStudio.id } })
  }
  const memberGroup = await prisma.forumGroup.create({ data: { slug: seed + '-members', name: seed, visibility: 'MEMBERS' } })
  const clubGroup = await prisma.forumGroup.create({ data: { slug: seed + '-club-detail', name: seed, clubCategoryId: club.id } })
  const badge = (suffix, enabled) => prisma.forumBadge.create({ data: { slug: seed + suffix, name: seed, enabled } })
  const shownBadge = await badge('-shown', true), disabledBadge = await badge('-disabled', false)
  const forumPaths = (await seo.forumSitemap()).map(entry => entry.path)
  const has = (paths, value) => paths.includes(value)
  assert.deepEqual([has(forumPaths, `/forum/c/${open.slug}`), has(forumPaths, `/forum/t/${seen.id}`)], [true, true])
  assert.deepEqual([vip.slug, club.slug].map(slug => has(forumPaths, `/forum/c/${slug}`)), [false, false], 'a members-only forum and a forum of one group are not advertised')
  assert.deepEqual([hidden, unlisted, inVip, inClub].map(row => has(forumPaths, `/forum/t/${row.id}`)), [false, false, false, false], 'nor a hidden or unlisted topic, nor any topic inside those forums')
  assert.deepEqual([has(forumPaths, '/forum/g/' + group.slug), has(forumPaths, '/forum/badges/' + shownBadge.slug)], [true, true])
  assert.deepEqual([memberGroup, clubGroup].map(row => has(forumPaths, '/forum/g/' + row.slug)), [false, false])
  assert.equal(has(forumPaths, '/forum/badges/' + disabledBadge.slug), false)
  await prisma.forumBadge.deleteMany({ where: { id: { in: [shownBadge.id, disabledBadge.id] } } })
  await prisma.forumGroup.deleteMany({ where: { id: { in: [memberGroup.id, clubGroup.id] } } })

  // ---- entities: only those with something public behind them
  const studio = await prisma.studio.create({ data: { name: `${seed} studio`, normalizedName: `${seed} studio` } }), idle = await prisma.studio.create({ data: { name: `${seed} idle`, normalizedName: `${seed} idle` } })
  const drafts = await prisma.studio.create({ data: { name: `${seed} drafts`, normalizedName: `${seed} drafts` } })
  const studioGame = await prisma.gameTitle.create({ data: { slug: `${seed}-game`, title: `${seed} game`, developerStudioId: studio.id, ...live } })
  await prisma.gameTitle.create({ data: { slug: `${seed}-draft`, title: `${seed} draft`, developerStudioId: drafts.id, status: 'DRAFT' } })
  const film = await prisma.cinemaTitle.create({ data: { slug: `${seed}-film`, title: `${seed} film`, ...live } }), unreleased = await prisma.cinemaTitle.create({ data: { slug: `${seed}-unreleased`, title: `${seed} unreleased`, status: 'DRAFT' } })
  const person = name => prisma.cinemaPerson.create({ data: { name: `${seed} ${name}`, normalizedName: `${seed} ${name}` } })
  const known = await person('known'), unknown = await person('unknown'), nobody = await person('nobody')
  await prisma.cinemaCredit.createMany({ data: [{ titleId: film.id, personId: known.id, role: 'DIRECTOR' }, { titleId: unreleased.id, personId: unknown.id, role: 'CAST' }] })
  const collection = (name, visibility, items = 1) => prisma.userCollection.create({ data: { ownerId: user.id, title: `${seed} ${name}`, visibility, items: { create: Array.from({ length: items }, (_, i) => ({ itemType: 'title', itemId: film.id + i, position: i + 1 })) } } })
  const shared = await collection('public', 'PUBLIC'), editorial = await collection('editorial', 'EDITORIAL'), priv = await collection('private', 'PRIVATE'), unlistedList = await collection('unlisted', 'UNLISTED'), empty = await collection('empty', 'PUBLIC', 0)
  const term = (name, count) => prisma.taxonomyTerm.create({ data: { taxonomy: 'cinema', slug: `${seed}-${name}`, name: `${seed} ${name}`, count } })
  const used = await term('used', 3), unused = await term('unused', 0)
  let parent = used
  const termChain = [used]
  for (const suffix of ['child', 'grandchild', 'greatgrandchild']) {
    parent = await prisma.taxonomyTerm.create({ data: {
      taxonomy: 'cinema', slug: `${seed}-${suffix}`, name: suffix, parentId: parent.id, count: 1,
    } })
    termChain.push(parent)
  }
  const deepTermPath = '/cinema/category/' + termChain.map(row => row.slug).join('/')
  const paths = (await seo.entitySitemap()).map(entry => entry.path)
  assert.ok(paths.includes(deepTermPath), 'the deepest supported category is included in the sitemap')
  // The directory /cinema/people redirects to /celebrities since the merged launch SEO cleanup.
  assert.deepEqual([`/studios/${studio.id}`, `/cinema/people/${known.id}`, `/collections/${shared.id}`, `/collections/${editorial.id}`, '/studios', '/cinema/people', '/collections'].map(value => has(paths, value)), [true, true, true, true, true, false, true])
  assert.deepEqual([`/studios/${idle.id}`, `/studios/${drafts.id}`, `/cinema/people/${unknown.id}`, `/cinema/people/${nobody.id}`, `/collections/${priv.id}`, `/collections/${unlistedList.id}`, `/collections/${empty.id}`].map(value => has(paths, value)), [false, false, false, false, false, false, false], 'a studio or person with nothing published, a private or link-only collection, an empty collection')
  assert.deepEqual([paths.some(value => value.endsWith(`/${used.slug}`)), paths.some(value => value.endsWith(`/${unused.slug}`)), new Set(paths).size === paths.length], [true, false, true], 'a category page with something in it; every address once')

  const releaseTitles = await Promise.all(['public', 'members', 'audience'].map(scope => prisma.softwareTitle.create({ data: {
    ...live, slug: `${seed}-release-${scope}`, title: 'Release fixture ' + scope,
    access: scope === 'members' ? 'MEMBERS' : 'PUBLIC', audienceGroups: scope === 'audience' ? 'members-fixture' : '',
  } })))
  try {
    const [regular, members, audience] = releaseTitles
    const version = (parent, name, extra = {}) => prisma.softwareRelease.create({ data: {
      softwareId: parent.id, version: name, status: 'PUBLISHED', releasedAt: live.publishedAt, ...extra,
    } })
    const eligible = await version(regular, '1.0')
    const path = `/software/${regular.slug}/releases/${eligible.id}`
    const future = await version(regular, '2.0', { releasedAt: new Date(Date.now() + 86_400_000) })
    const draft = await version(regular, '3.0', { status: 'DRAFT' })
    const memberOnly = await version(members, '1.0')
    const groupOnly = await version(audience, '1.0')
    const withheld = [future, draft, memberOnly, groupOnly].map(row => row.id)
    const { publicSitemapSources } = load('src/modules/site/server/pages/sitemap.ts')
    const { originalLinkSourceWindow, scheduledEditionSamples } = load('src/modules/seo/server/edition-audit.ts')
    const report = async () => (await scheduledEditionSamples(null, {
      originals: {}, originalIds: { 'software-release': eligible.id - 1 }, translations: {},
    })).samples.filter(row => row.section === 'software-release').map(row => row.path)
    const sources = async () => (await publicSitemapSources()).sources.filter(row => row.section === 'software-release')
      .map(row => new URL(row.url).pathname)
    assert.ok((await sources()).includes(path), 'public historical release belongs in the sitemap')
    assert.ok((await sources()).every(route => !withheld.some(id => route.endsWith('/' + id))))
    assert.deepEqual(await report(), [path], 'public release is picked by the scheduled cursor')
    const window = await originalLinkSourceWindow('software-release', eligible.id - 1, 1)
    assert.deepEqual(window.entries.map(row => row.path), [path])
    disabledModules.add('software')
    assert.deepEqual(await report(), [])
    assert.deepEqual(await sources(), [])
  } finally {
    disabledModules.delete('software')
    await prisma.softwareTitle.deleteMany({ where: { id: { in: releaseTitles.map(row => row.id) } } })
  }

  const playlist = (scope, data = {}) => prisma.musicPlaylist.create({ data: {
    slug: `${seed}-playlist-${scope}`, title: 'Synthetic playlist ' + scope, ...data,
  } })
  const firstPlaylist = await playlist('first')
  const secondPlaylist = await playlist('second')
  const memberPlaylist = await playlist('member', { access: 'MEMBERS' })
  const draftPlaylist = await playlist('draft', { status: 'DRAFT' })
  try {
    const path = row => '/music/playlist/' + row.slug
    const { publicSitemapSources } = load('src/modules/site/server/pages/sitemap.ts')
    const { originalLinkSourceWindow, scheduledEditionSamples } = load('src/modules/seo/server/edition-audit.ts')
    const sources = async () => (await publicSitemapSources()).sources.filter(row => row.section === 'music-playlist')
      .map(row => new URL(row.url).pathname)
    const report = async after => (await scheduledEditionSamples(null, {
      originals: {}, originalIds: { 'music-playlist': after }, translations: {},
    })).samples.filter(row => row.section === 'music-playlist').map(row => row.path)
    const listed = await sources()
    assert.ok([firstPlaylist, secondPlaylist].every(row => listed.includes(path(row))))
    assert.ok([memberPlaylist, draftPlaylist].every(row => !listed.includes(path(row))))
    const window = await originalLinkSourceWindow('music-playlist', firstPlaylist.id - 1, 1)
    assert.deepEqual(window.entries.map(row => row.path), [path(firstPlaylist)])
    assert.equal(window.next, firstPlaylist.id)
    assert.deepEqual(await report(firstPlaylist.id), [path(secondPlaylist)])
    const start = await originalLinkSourceWindow('music-playlist', 0, 1)
    assert.deepEqual(await report(draftPlaylist.id), start.entries.map(row => row.path))
    disabledModules.add('music')
    assert.deepEqual(await sources(), [])
    assert.deepEqual(await report(firstPlaylist.id - 1), [])
    assert.deepEqual(await originalLinkSourceWindow('music-playlist', 0, 1), { entries: [], next: null })
  } finally {
    disabledModules.delete('music')
    await prisma.musicPlaylist.deleteMany({ where: {
      id: { in: [firstPlaylist, secondPlaylist, memberPlaylist, draftPlaylist].map(row => row.id) },
    } })
  }

  const unrelated = await prisma.gameTitle.create({ data: {
    ...live, slug: seed + '-studio-hidden-review', title: 'Audience-limited studio fixture',
    developerStudioId: studio.id, audienceGroups: '[991]',
  } })
  const reviewSoftware = await prisma.softwareTitle.create({ data: {
    ...live, slug: seed + '-studio-publisher-review', title: 'Publisher studio fixture', publisherStudioId: drafts.id,
  } })
  try {
    const review = (itemType, itemId, body, status = 'APPROVED') =>
      prisma.itemReview.create({ data: { itemType, itemId, userId: user.id, rating: 4, body, status } })
    const approved = await review('game', studioGame.id, 'Public studio review')
    await review('game', unrelated.id, 'Audience-limited review')
    const published = await review('software', reviewSoftware.id, 'Awaiting moderation', 'PENDING')
    const { studioProductReviews } = load('src/modules/studios/server/reviews.ts')
    const enabled = { games: true, software: true }
    const archive = await studioProductReviews(studio.id, enabled)
    assert.equal(archive.total, 1, 'audience-limited reviews must not affect the public list and count')
    assert.deepEqual(archive.items.map(row => row.id), [approved.id])
    const { publicSitemapSources } = load('src/modules/site/server/pages/sitemap.ts')
    const { originalLinkSourceWindow, scheduledEditionSamples } = load('src/modules/seo/server/edition-audit.ts')
    const path = row => `/studios/${row.id}/reviews`
    const sources = async () => (await publicSitemapSources()).sources.filter(row => row.section === 'studio-reviews')
      .map(row => new URL(row.url).pathname)
    const report = async after => (await scheduledEditionSamples(null, {
      originals: {}, originalIds: { 'studio-reviews': after }, translations: {},
    })).samples.filter(row => row.section === 'studio-reviews').map(row => row.path)
    assert.ok((await sources()).includes(path(studio)))
    assert.ok(!((await sources()).includes(path(idle))))
    assert.ok(!((await sources()).includes(path(drafts))))
    await prisma.itemReview.update({ where: { id: published.id }, data: { status: 'APPROVED' } })
    assert.ok((await sources()).includes(path(drafts)), 'publisher-only reviews are listed after approval')
    const window = await originalLinkSourceWindow('studio-reviews', studio.id - 1, 1)
    assert.deepEqual(window, { entries: [{ path: path(studio), title: '' }], next: studio.id })
    assert.deepEqual(await report(studio.id), [path(drafts)])
    disabledModules.add('games')
    assert.equal((await studioProductReviews(studio.id, enabled)).total, 0)
    assert.ok(!((await sources()).includes(path(studio))))
    disabledModules.add('reviews')
    assert.deepEqual(await sources(), [])
    assert.deepEqual(await report(0), [])
  } finally {
    disabledModules.delete('games')
    disabledModules.delete('reviews')
    await prisma.itemReview.deleteMany({ where: { userId: user.id, OR: [
      { itemType: 'game', itemId: { in: [studioGame.id, unrelated.id] } },
      { itemType: 'software', itemId: reviewSoftware.id },
    ] } })
    await prisma.gameTitle.delete({ where: { id: unrelated.id } })
    await prisma.softwareTitle.delete({ where: { id: reviewSoftware.id } })
  }

  // ---- listing pages: one address per list worth indexing
  const { runSeoLinkAudit } = load('src/modules/seo/server/link-audit.ts')
  const buildPage = (suffix, status, content = '') => prisma.page.create({ data: { slug: `${seed}-${suffix}`, title: `${seed} ${suffix}`, status, content } })
  const source = await buildPage('source', 'PUBLISHED',
    `<p><a href="/p/${seed}-ok">Public</a><a href="./${seed}-private">Private</a><a href="/p/${seed}-gone?checkout=synthetic#entry">Missing</a><a href="../p/${seed}-gone">Duplicate</a><a href="https://another.invalid/p/${seed}-external">External</a></p>`)
  const originalOnly = await buildPage('ok', 'PUBLISHED')
  await buildPage('private', 'DRAFT', `<a href="/p/${seed}-hidden">Do not inspect</a>`)
  const report = await runSeoLinkAudit(new URLSearchParams({ q: seed, kind: 'page' }))
  assert.deepEqual(report.issues.map(({ path, code, targets }) => ({ path, code, targets })), [
    { path: '/p/' + source.slug, code: 'link-private', targets: [`/p/${seed}-private`] },
    { path: '/p/' + source.slug, code: 'link-missing', targets: [`/p/${seed}-gone`] },
  ])
  const filtered = await runSeoLinkAudit(new URLSearchParams({ q: seed + '-gone', kind: 'page' }))
  assert.equal(filtered.issueTotal, 1)
  assert.doesNotMatch(JSON.stringify(filtered), /checkout|#entry|another\.invalid|external/)
  console.log('SEO links: published source only, public/private/missing, external skip, target filtering and stripped query strings passed')

  const { runSeoDuplicateBodyAudit } = load('src/modules/seo/server/link-audit.ts')
  const words = Array.from({ length: 130 }, (_, index) => `test-word-${index}-${seed}`)
  const bodyPage = await buildPage('body-page', 'PUBLISHED', '<p>' + words.join(' ') + '</p>')
  const bodyPost = await prisma.post.create({ data: { slug: `${seed}-body-post`, title: `${seed} story`, status: 'PUBLISHED', content: `<div>${words.slice(0, 65).join(' ')}</div><p>${words.slice(65).map(word => `<strong>${word}</strong>`).join(' ')}</p>` } })
  await buildPage('body-draft', 'DRAFT', bodyPage.content)
  await buildPage('body-short-first', 'PUBLISHED', words.slice(0, 20).join(' '))
  await buildPage('body-short-second', 'PUBLISHED', words.slice(0, 20).join(' '))
  const variedWords = words.map((word, index) => [28, 72].includes(index) ? 'نمونهٔ جایگزین' : word)
  const near = await buildPage('body-near', 'PUBLISHED', variedWords.join(' '))
  await buildPage('body-different', 'PUBLISHED', words.slice(0, 85).concat(words.slice(85).map(word => 'different-' + word)).join(' '))
  await buildPage('body-near-draft', 'DRAFT', variedWords.slice(1).join(' '))
  const bodies = await runSeoDuplicateBodyAudit(new URLSearchParams({ q: seed }))
  assert.deepEqual(bodies.issues.filter(issue => issue.code === 'body-duplicate').map(({ path, targets }) => [path, targets]), [
    [`/p/${bodyPage.slug}`, [`/blog/${bodyPost.slug}`]],
    [`/blog/${bodyPost.slug}`, [`/p/${bodyPage.slug}`]],
  ])
  const nearPaths = new Map(bodies.issues.filter(issue => issue.code === 'body-near-duplicate').map(({ path, targets }) => [path, targets]))
  assert.equal(nearPaths.size, 3)
  assert.deepEqual(nearPaths.get('/p/' + bodyPage.slug), ['/p/' + near.slug])
  assert.deepEqual(nearPaths.get('/blog/' + bodyPost.slug), ['/p/' + near.slug])
  assert.deepEqual(new Set(nearPaths.get('/p/' + near.slug)), new Set(['/p/' + bodyPage.slug, '/blog/' + bodyPost.slug]))
  const pagesOnly = await runSeoDuplicateBodyAudit(new URLSearchParams({ q: bodyPost.slug, kind: 'page' }))
  assert.deepEqual(pagesOnly.issues.map(({ path, code }) => [path, code]).sort(), [
    [`/p/${bodyPage.slug}`, 'body-duplicate'], [`/p/${near.slug}`, 'body-near-duplicate'],
  ].sort())
  console.log('SEO body audit: exact and near duplicate across public pages and articles, editorial exclusion and filtering passed')

  const windowBody = Array.from({ length: 130 }, (_, index) => `article${index}window${seed}`)
  const oldExact = await buildPage('body-window-old', 'PUBLISHED', windowBody.join(' '))
  const oldNear = await buildPage('body-window-near', 'PUBLISHED', windowBody.map((word, index) => index === 60 ? 'substitute' : word).join(' '))
  await buildPage('body-window-draft', 'DRAFT', windowBody.join(' '))
  await prisma.page.createMany({ data: Array.from({ length: 61 }, (_, index) => ({
    slug: `${seed}-body-window-padding-${index}`, title: 'Duplicate coverage filler', status: 'PUBLISHED',
  })) })
  const newExact = await buildPage('body-window-new', 'PUBLISHED', `<p>${windowBody.join(' ')}</p>`)
  const windowFilter = new URLSearchParams({ q: `${seed}-body-window-`, kind: 'page' })
  const recentBodies = await runSeoDuplicateBodyAudit(windowFilter)
  assert.ok(recentBodies.compared > 60)
  assert.deepEqual(recentBodies.issues.map(({ path, code, targets }) => [path, code, targets]), [
    [`/p/${newExact.slug}`, 'body-duplicate', [`/p/${oldExact.slug}`]],
    [`/p/${newExact.slug}`, 'body-near-duplicate', [`/p/${oldNear.slug}`]],
  ])
  const { nextBefore } = recentBodies.sourceWindows[0]
  assert.ok(nextBefore)
  windowFilter.set('sourceBefore', String(nextBefore))
  const olderBodies = await runSeoDuplicateBodyAudit(windowFilter)
  assert.deepEqual(olderBodies.issues.find(({ path, code }) => path === `/p/${oldExact.slug}` && code === 'body-duplicate')?.targets, [`/p/${newExact.slug}`])
  await prisma.page.deleteMany({ where: { slug: { startsWith: `${seed}-body-window-` } } })
  console.log('SEO body audit: older peers, reverse cursor comparison and draft exclusion passed')

  const { runSeoOrphanPageAudit: orphanAudit } = load('src/modules/seo/server/link-audit.ts')
  // The connected test has no HTTP server. Model public directory HTML only during an orphan scan.
  const orphanOriginalFetch = global.fetch
  const directoryHtml = new Map()
  let directoryScan = false
  global.fetch = async (input, init) => {
    if (!directoryScan) return orphanOriginalFetch(input, init)
    const url = new URL(input)
    assert.equal(url.hostname, '127.0.0.1')
    assert.equal(init.credentials, 'omit')
    const document = directoryHtml.get(url.pathname)
    if (document === null) return new Response('', { status: 503 })
    return new Response(document ?? '<main><h1>Public directory</h1></main>', { headers: { 'content-type': 'text/html' } })
  }
  const withDirectoryFixture = async scan => {
    directoryScan = true
    try { return await scan() } finally { directoryScan = false }
  }
  const runSeoOrphanPageAudit = filters => withDirectoryFixture(() => orphanAudit(filters))
  const directoryTarget = await buildPage('directory-inbound-target', 'PUBLISHED')
  const directoryOther = await buildPage('directory-inbound-other', 'PUBLISHED')
  await prisma.page.updateMany({ where: { id: { in: [directoryTarget.id, directoryOther.id] } }, data: { showInNav: false } })
  const directoryFilter = new URLSearchParams({ q: seed + '-directory-inbound-' })
  try {
    directoryHtml.set('/collections', `<main><a href="/p/${directoryTarget.slug}">Directory reference</a></main>`)
    const { GET } = load('src/modules/seo/server/http/admin.ts')
    const { NextRequest } = require('next/server')
    const request = new NextRequest('https://site.invalid/api/admin/seo?' +
      new URLSearchParams({ view: 'orphan-pages', q: directoryFilter.get('q') }))
    const denied = await GET(request)
    assert.equal(denied.status, 403)
    assert.equal(denied.headers.get('cache-control'), 'private, no-store')
    seoPermission = true
    const allowed = await withDirectoryFixture(() => GET(request))
    assert.equal(allowed.status, 200)
    assert.equal(allowed.headers.get('cache-control'), 'private, no-store')
    const { audit: result } = await allowed.json()
    assert.deepEqual(result.issues.map(row => row.path), ['/p/' + directoryOther.slug])
    directoryHtml.set('/collections', null)
    const unavailable = await runSeoOrphanPageAudit(directoryFilter)
    assert.equal(unavailable.orphanIndexUnavailable, true)
    assert.deepEqual(unavailable.issues, [])
  } finally {
    seoPermission = false
    directoryHtml.clear()
    await prisma.page.deleteMany({ where: { id: { in: [directoryTarget.id, directoryOther.id] } } })
  }
  const { runSeoLinkStructure } = load('src/modules/seo/server/link-structure.ts')
  const inspectLinkStructure = async (target, kind, after = 0) => {
    const fetch = global.fetch
    const linkPath = '/p/' + target.slug
    global.fetch = async (input, init) => {
      const { hostname, pathname } = new URL(input)
      assert.equal(hostname, '127.0.0.1')
      assert.equal(pathname, linkPath)
      assert.equal(init.credentials, 'omit')
      return new Response('<main><h1>Public link destination</h1></main>', { headers: { 'Content-Type': 'text/html' } })
    }
    try { return await runSeoLinkStructure(new URLSearchParams({ linkPath, kind, sourceBefore: String(after) })) }
    finally { global.fetch = fetch }
  }
  const forumPrefix = 'forum-inbound-'
  const missingForumPath = '/p/' + seed + '-forum-broken-late'
  const missingPrivateForumPath = '/p/' + seed + '-forum-broken-hidden'
  const auditForumHttp = async (kind, q, after, destinations = new Map()) => {
    const fetch = global.fetch
    const requests = []
    global.fetch = async (input, init) => {
      const { hostname, pathname } = new URL(input)
      assert.equal(hostname, '127.0.0.1')
      assert.equal(init.credentials, 'omit')
      requests.push(pathname)
      const target = destinations.get(pathname)
      return typeof target === 'string' ? new Response('', { status: 308, headers: { Location: target } }) : new Response('', { status: target ?? 503 })
    }
    try {
      const audit = await runSeoLinkAudit(new URLSearchParams({ kind, q, http: '1', sourceBefore: String(after) }))
      assert.deepEqual(requests, [...destinations.keys()])
      return audit
    } finally { global.fetch = fetch }
  }
  const forumTargets = await Promise.all(['reply', 'hidden-post', 'pending-post', 'hidden-thread', 'unlisted', 'vip', 'club', 'external']
    .map(suffix => buildPage(forumPrefix + suffix, 'PUBLISHED')))
  const [linkedFromReply, hiddenPost, pendingPost, hiddenThread, unlistedThread, vipThread, clubThread, externalPost] = forumTargets
  const firstForumPost = (await prisma.forumPost.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? 0
  const addForumPost = (target, thread, postNumber, status = 'VISIBLE', link = '/p/' + target.slug) =>
    prisma.forumPost.create({ data: { userId: user.id, threadId: thread.id, postNumber, content: `[راهنما](${link})`, status } })
  await prisma.forumPost.createMany({ data: Array.from({ length: 25 }, (_, index) => ({
    userId: user.id, threadId: seen.id, postNumber: index + 1, content: 'Synthetic public reply',
  })) })
  await addForumPost(linkedFromReply, seen, 26)
  await addForumPost(hiddenPost, seen, 27, 'HIDDEN')
  await addForumPost(pendingPost, seen, 28, 'PENDING')
  await addForumPost(hiddenThread, hidden, 1)
  await addForumPost(unlistedThread, unlisted, 1)
  await addForumPost(vipThread, inVip, 1)
  await addForumPost(clubThread, inClub, 1)
  await addForumPost(externalPost, seen, 29, 'VISIBLE', 'https://example.invalid/p/' + externalPost.slug)
  await addForumPost(linkedFromReply, seen, 30)
  for (const [postNumber, link] of [[26, missingForumPath], [27, missingPrivateForumPath], [30, missingForumPath]]) {
    const post = await prisma.forumPost.findFirstOrThrow({ where: { threadId: seen.id, postNumber, id: { gt: firstForumPost } } })
    await prisma.forumPost.update({ where: { id: post.id }, data: { content: `${post.content}\n\n[Broken reference](${link})` } })
  }
  const forumSettingsKey = 'forum.settings.v1'
  const priorForumSettings = await prisma.setting.findUnique({ where: { key: forumSettingsKey } })
  try {
    const value = JSON.stringify({ watchedWords: { censor: ['seen'] } })
    await prisma.setting.upsert({ where: { key: forumSettingsKey }, create: { key: forumSettingsKey, value }, update: { value } })
    const report = () => runSeoOrphanPageAudit(new URLSearchParams({ q: seed + '-' + forumPrefix }))
    const expected = pages => pages.map(row => '/p/' + row.slug).sort()
    assert.deepEqual((await report()).issues.map(row => row.path).sort(), expected(forumTargets.slice(1)))
    const firstWindow = await inspectLinkStructure(linkedFromReply, 'forum-posts', firstForumPost)
    assert.equal(firstWindow.linkStructure.inspected, 24)
    assert.deepEqual(firstWindow.linkStructure.incoming, [])
    assert.ok(firstWindow.editionWindow.next > firstForumPost)
    const cursor = firstWindow.editionWindow.next
    const secondWindow = await inspectLinkStructure(linkedFromReply, 'forum-posts', cursor)
    assert.equal(secondWindow.editionWindow.next, null)
    assert.deepEqual(secondWindow.linkStructure.incoming, [{
      path: '/forum/t/' + seen.id, title: `${seed} ■■■■`, via: ['/p/' + linkedFromReply.slug], posts: [26, 30],
    }])
    for (const target of forumTargets.slice(1)) {
      assert.deepEqual((await inspectLinkStructure(target, 'forum-posts', cursor)).linkStructure.incoming, [])
    }
    const query = seed + '-forum-broken-'
    const earlier = await auditForumHttp('forum-posts', query, firstForumPost)
    assert.equal(earlier.editionWindow.next, cursor)
    assert.deepEqual(earlier.issues, [])
    const broken = await auditForumHttp('forum-posts', query, cursor, new Map([[missingForumPath, 404]]))
    assert.deepEqual(broken.issues, [{ kind: 'forum-posts', title: `${seed} ■■■■`, path: '/forum/t/' + seen.id,
      severity: 'warning', code: 'http-missing', target: missingForumPath, trail: [missingForumPath], status: 404, posts: [26, 30] }])
    const fetch = global.fetch
    const topicPath = '/forum/t/' + seen.id
    global.fetch = async (input, init) => {
      assert.equal(new URL(input).pathname, topicPath)
      assert.equal(init.credentials, 'omit')
      return new Response('<main><h1>Public topic</h1></main>', { headers: { 'Content-Type': 'text/html' } })
    }
    try {
      const reportTopic = (targetBefore = 0) => runSeoLinkStructure(new URLSearchParams({ linkPath: topicPath,
        kind: 'forum-posts', sourceBefore: String(firstForumPost), targetBefore: String(targetBefore) }))
      const first = await reportTopic()
      assert.deepEqual(first.linkStructure.topicWindow, { next: cursor, inspected: 24, outgoing: [], bounded: false })
      const later = await reportTopic(cursor)
      assert.deepEqual(later.linkStructure.topicWindow, { next: null, inspected: 4, bounded: false,
        outgoing: [missingForumPath, '/p/' + linkedFromReply.slug].sort() })
      assert.equal(later.editionWindow.next, cursor)
    } finally { global.fetch = fetch }
    disabledModules.add('forum')
    try {
      assert.deepEqual((await report()).issues.map(row => row.path).sort(), expected(forumTargets))
      assert.equal((await inspectLinkStructure(linkedFromReply, 'forum-posts', cursor)).forumUnavailable, true)
      assert.equal((await auditForumHttp('forum-posts', query, cursor)).forumUnavailable, true)
    }
    finally { disabledModules.delete('forum') }
  } finally {
    if (priorForumSettings) await prisma.setting.update({ where: { key: forumSettingsKey }, data: { value: priorForumSettings.value } })
    else await prisma.setting.deleteMany({ where: { key: forumSettingsKey } })
    await prisma.forumPost.deleteMany({ where: { userId: user.id, id: { gt: firstForumPost } } })
    await prisma.page.deleteMany({ where: { id: { in: forumTargets.map(row => row.id) } } })
  }
  console.log('SEO forum inbound links: later public replies, moderated posts, group visibility, unlisted threads and disabled module passed')
  const forumGroupPrefix = 'forum-group-inbound-'
  const forumGroupTargets = await Promise.all(['public', 'members', 'staff']
    .map(suffix => buildPage(forumGroupPrefix + suffix, 'PUBLISHED')))
  const forumGroupSlug = suffix => seed + '-' + forumGroupPrefix + suffix
  const firstForumGroup = (await prisma.forumGroup.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? 0
  const missingGroupLink = '/forum/g/' + seed + '-broken-group-public'
  const privateGroupLink = '/forum/g/' + seed + '-broken-group-private'
  try {
    await prisma.forumGroup.createMany({ data: Array.from({ length: 25 }, (_, index) => ({
      slug: forumGroupSlug(index), name: 'Group without links', description: 'Public group overview',
    })) })
    await prisma.forumGroup.createMany({ data: forumGroupTargets.map((target, index) => ({
      slug: forumGroupSlug(['public', 'members', 'staff'][index]),
      name: target.title, visibility: ['PUBLIC', 'MEMBERS', 'STAFF'][index],
      description: `[راهنما](/p/${target.slug})\n\n[Missing group](${index === 0 ? missingGroupLink : privateGroupLink})`,
    })) })
    const report = async () => (await runSeoOrphanPageAudit(new URLSearchParams({ q: forumGroupSlug('') })))
      .issues.map(row => row.path).sort()
    const paths = pages => pages.map(page => '/p/' + page.slug).sort()
    assert.deepEqual(await report(), paths(forumGroupTargets.slice(1)))
    const firstWindow = await inspectLinkStructure(forumGroupTargets[0], 'forum-groups', firstForumGroup)
    assert.equal(firstWindow.linkStructure.inspected, 24)
    assert.deepEqual(firstWindow.linkStructure.incoming, [])
    assert.ok(firstWindow.editionWindow.next > firstForumGroup)
    const cursor = firstWindow.editionWindow.next
    const secondWindow = await inspectLinkStructure(forumGroupTargets[0], 'forum-groups', cursor)
    assert.equal(secondWindow.editionWindow.next, null)
    assert.deepEqual(secondWindow.linkStructure.incoming, [{
      path: '/forum/g/' + forumGroupSlug('public'), title: forumGroupTargets[0].title, via: ['/p/' + forumGroupTargets[0].slug],
    }])
    for (const target of forumGroupTargets.slice(1)) {
      assert.deepEqual((await inspectLinkStructure(target, 'forum-groups', cursor)).linkStructure.incoming, [])
    }
    const aliasesKey = fixtureRoutingKey('site.routes.v1')
    const routing = load('src/modules/site/server/routes.ts')
    await prisma.setting.create({ data: { key: aliasesKey, value: JSON.stringify({ '/forum': '/seo-board' }) } })
    try {
      await routing.loadRoutingState(true)
      const canonicalMissing = '/seo-board/g/' + seed + '-broken-group-public'
      const broken = await auditForumHttp('forum-groups', seed + '-broken-group-', cursor, new Map([
        [missingGroupLink, canonicalMissing], [canonicalMissing, 404],
      ]))
      assert.deepEqual(broken.issues, [{ kind: 'forum-groups', path: '/seo-board/g/' + forumGroupSlug('public'),
        title: forumGroupTargets[0].title, severity: 'warning', code: 'http-missing', target: missingGroupLink,
        trail: [missingGroupLink, canonicalMissing], status: 404 }])
    } finally {
      await prisma.setting.delete({ where: { key: aliasesKey } })
      await routing.loadRoutingState(true)
    }
    disabledModules.add('forum')
    try { assert.deepEqual(await report(), paths(forumGroupTargets)) }
    finally { disabledModules.delete('forum') }
  } finally {
    await prisma.forumGroup.deleteMany({ where: { slug: { startsWith: forumGroupSlug('') } } })
    await prisma.page.deleteMany({ where: { id: { in: forumGroupTargets.map(page => page.id) } } })
  }
  console.log('SEO forum group links: number of batches, guest visibility and disabled module passed')
  const mediaPrefix = 'editorial-inbound-'
  const mediaPages = {}
  for (const suffix of ['lyrics', 'playlist', 'episode', 'member-lyrics', 'paid-lyrics', 'paid-album', 'restricted-album', 'draft-playlist', 'restricted-series', 'future-series']) {
    mediaPages[suffix] = await buildPage(mediaPrefix + suffix, 'PUBLISHED')
  }
  const mediaSlug = suffix => seed + '-' + mediaPrefix + suffix
  const missingMediaPath = '/p/' + mediaSlug('missing')
  const publicMediaBodies = ['lyrics', 'playlist', 'episode']
  const opportunity = suffix => `<p><a href="/p/${mediaPages[suffix].slug}">Editorial guide</a>
    <a href="${publicMediaBodies.includes(suffix) ? missingMediaPath : '/p/' + mediaSlug('private-missing')}">Broken guide</a></p>`
  const afterTrack = (await prisma.musicTrack.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? 0
  const mediaArtist = await prisma.musicArtist.create({ data: { slug: mediaSlug('artist'), name: mediaSlug('artist') } })
  const offers = []
  const layoutKey = 'music.portal.v1'
  const previousLayout = await prisma.setting.findUnique({ where: { key: layoutKey } })
  const showLyrics = value => prisma.setting.upsert({ where: { key: layoutKey },
    create: { key: layoutKey, value: JSON.stringify({ showLyrics: value }) }, update: { value: JSON.stringify({ showLyrics: value }) } })
  try {
    await showLyrics(true)
    await prisma.musicTrack.createMany({ data: Array.from({ length: 25 }, (_, index) => ({
      ...live, slug: mediaSlug('filler-' + index), title: 'Editorial audit filler', artistId: mediaArtist.id, lyrics: 'A song.',
    })) })
    const track = (suffix, values = {}) => prisma.musicTrack.create({ data: {
      ...live, slug: mediaSlug(suffix), title: mediaSlug(suffix), artistId: mediaArtist.id, lyrics: opportunity(suffix), ...values,
    } })
    const album = (suffix, values = {}) => prisma.musicAlbum.create({ data: {
      ...live, slug: mediaSlug(suffix), title: mediaSlug(suffix), artistId: mediaArtist.id, ...values,
    } })
    await track('lyrics')
    await track('member-lyrics', { access: 'MEMBERS' })
    const paidTrack = await track('paid-lyrics')
    const paidAlbum = await album('paid-album')
    const restrictedAlbum = await album('restricted-album', { audienceGroups: '["synthetic-group"]' })
    await track('paid-album', { albumId: paidAlbum.id })
    await track('restricted-album', { albumId: restrictedAlbum.id })
    for (const [ownerType, ownerId] of [['track', paidTrack.id], ['album', paidAlbum.id]]) {
      offers.push((await prisma.paidItem.create({ data: { ownerType, ownerId, priceMinor: 500n, active: true } })).id)
    }
    for (const [suffix, data] of [['playlist', { access: 'MEMBERS' }], ['draft-playlist', { status: 'DRAFT' }]]) {
      await prisma.musicPlaylist.create({ data: { slug: mediaSlug(suffix), title: mediaSlug(suffix), description: opportunity(suffix), ...data } })
    }
    for (const [suffix, data] of [
      ['episode', {}], ['restricted-series', { audienceGroups: '["synthetic-group"]' }],
      ['future-series', { publishedAt: new Date(Date.now() + 86_400_000) }],
    ]) {
      await prisma.cinemaTitle.create({ data: { ...live, kind: 'SERIES', slug: mediaSlug(suffix), title: mediaSlug(suffix), ...data,
        seasons: { create: { number: 1, episodes: { create: (suffix === 'episode' ? [1, 2] : [1])
          .map(number => ({ number, access: 'MEMBERS', summary: opportunity(suffix) })) } } },
      } })
    }
    const report = async () => (await runSeoOrphanPageAudit(new URLSearchParams({ q: mediaSlug('') }))).issues.map(row => row.path).sort()
    const expectOrphans = (linked) => Object.keys(mediaPages).filter(suffix => !linked.includes(suffix)).map(suffix => '/p/' + mediaPages[suffix].slug).sort()
    assert.deepEqual(await report(), expectOrphans(publicMediaBodies))
    const firstLyrics = await inspectLinkStructure(mediaPages.lyrics, 'music-lyrics', afterTrack)
    assert.equal(firstLyrics.linkStructure.inspected, 24)
    assert.deepEqual(firstLyrics.linkStructure.incoming, [])
    const lyricsCursor = firstLyrics.editionWindow.next
    assert.ok(lyricsCursor > afterTrack)
    for (const [section, suffix, base, cursor, restricted] of [
      ['music-lyrics', 'lyrics', '/music/track/', lyricsCursor, ['member-lyrics', 'paid-lyrics', 'paid-album', 'restricted-album']],
      ['music-playlist-description', 'playlist', '/music/playlist/', 0, ['draft-playlist']],
      ['series-episode-summary', 'episode', '/cinema/', 0, ['restricted-series', 'future-series']],
    ]) {
      const expectedPath = base + mediaSlug(suffix)
      const graph = await inspectLinkStructure(mediaPages[suffix], section, cursor)
      assert.deepEqual(graph.linkStructure.incoming, [{ path: expectedPath, title: mediaSlug(suffix), via: ['/p/' + mediaPages[suffix].slug] }])
      assert.equal(graph.editionWindow.next, null)
      for (const hidden of restricted) assert.deepEqual((await inspectLinkStructure(mediaPages[hidden], section, cursor)).linkStructure.incoming, [])
      const fetch = global.fetch
      global.fetch = async (input, init) => {
        const { hostname, pathname } = new URL(input)
        assert.equal(hostname, '127.0.0.1')
        assert.equal(init.credentials, 'omit')
        assert.equal(pathname, missingMediaPath)
        return new Response('', { status: 404 })
      }
      try {
        const broken = await runSeoLinkAudit(new URLSearchParams({ kind: section, http: '1', q: missingMediaPath, sourceBefore: String(cursor) }))
        assert.equal(broken.httpCoverage.checked, 1)
        assert.deepEqual(broken.issues.map(({ code, path, target, status }) => ({ code, path, target, status })), [
          { code: 'http-missing', path: expectedPath, target: missingMediaPath, status: 404 },
        ])
      } finally { global.fetch = fetch }
    }
    disabledModules.add('membership')
    try { assert.deepEqual(await report(), expectOrphans(['lyrics', 'member-lyrics', 'playlist', 'episode'])) }
    finally { disabledModules.delete('membership') }
    await showLyrics(false)
    assert.deepEqual(await report(), expectOrphans(['playlist', 'episode']))
    assert.equal((await inspectLinkStructure(mediaPages.lyrics, 'music-lyrics', lyricsCursor)).mediaUnavailable, true)
    disabledModules.add('music')
    disabledModules.add('cinema')
    assert.deepEqual(await report(), expectOrphans([]))
    assert.equal((await runSeoLinkAudit(new URLSearchParams({ kind: 'series-episode-summary', http: '1' }))).mediaUnavailable, true)
  } finally {
    disabledModules.delete('music')
    disabledModules.delete('cinema')
    if (previousLayout) await prisma.setting.update({ where: { key: layoutKey }, data: { value: previousLayout.value } })
    else await prisma.setting.deleteMany({ where: { key: layoutKey } })
    await prisma.paidItem.deleteMany({ where: { id: { in: offers } } })
    await prisma.musicPlaylist.deleteMany({ where: { slug: { startsWith: mediaSlug('') } } })
    await prisma.musicArtist.delete({ where: { id: mediaArtist.id } })
    await prisma.cinemaTitle.deleteMany({ where: { slug: { startsWith: mediaSlug('') } } })
    await prisma.page.deleteMany({ where: { id: { in: Object.values(mediaPages).map(page => page.id) } } })
  }
  console.log('SEO editorial links: later lyrics, guest playlist, episode deduplication, 404, priced tracks and hidden sources passed')
  const nativePrefix = `${seed}-native-audit-`
  const nativeLinked = await buildPage('native-audit-linked', 'PUBLISHED')
  const nativeHidden = await buildPage('native-audit-hidden', 'PUBLISHED')
  const nativeLiteral = await buildPage('native-audit-literal', 'PUBLISHED')
  const nativeWords = Array.from({ length: 130 }, (_, index) => `native${seed}body${index}`)
  const nativeText = nativeWords.join(' ')
  const nativePage = await buildPage('native-audit-body', 'PUBLISHED', `<p>${nativeText}</p>`)
  await prisma.gameTitle.createMany({ data: Array.from({ length: 25 }, (_, index) => ({
    ...live, title: 'Native audit filler ' + index, slug: nativePrefix + 'padding-' + index,
  })) })
  const publicGame = await prisma.gameTitle.create({ data: { ...live, slug: nativePrefix + 'public-game', title: nativePrefix + 'public-game',
    content: `<p>${nativeText}</p><a href="/p/${nativeLinked.slug}">Read more</a>` } })
  await prisma.gameTitle.create({ data: { ...live, slug: nativePrefix + 'private-game', title: nativePrefix + 'private-game',
    access: 'MEMBERS', content: `<p>${nativeText}</p><a href="/p/${nativeHidden.slug}">Read more</a>` } })
  const exactSoftware = await prisma.softwareTitle.create({ data: { ...live, slug: nativePrefix + 'software', title: nativePrefix + 'software', content: `<p>${nativeText}</p>` } })
  await prisma.softwareTitle.create({ data: { ...live, slug: nativePrefix + 'literal-software', title: nativePrefix + 'literal-software',
    summary: `<a href="/p/${nativeLiteral.slug}">A literal string rendered as text</a>` } })
  const nativeOrphans = () => runSeoOrphanPageAudit(new URLSearchParams({ q: nativePrefix }))
  const nativePaths = [nativeHidden, nativeLiteral, nativePage].map(row => '/p/' + row.slug).sort()
  assert.deepEqual((await nativeOrphans()).issues.map(issue => issue.path).sort(), nativePaths)
  disabledModules.add('games')
  try { assert.deepEqual((await nativeOrphans()).issues.map(issue => issue.path).sort(), [...nativePaths, '/p/' + nativeLinked.slug].sort()) }
  finally { disabledModules.delete('games') }
  const nativeFilter = new URLSearchParams({ q: nativePrefix, kind: 'game', lang: 'fa' })
  let nativeReport = await runSeoDuplicateBodyAudit(nativeFilter)
  assert.ok(nativeReport.editionWindow.next)
  assert.ok(!nativeReport.issues.some(issue => issue.path === '/games/' + publicGame.slug))
  nativeFilter.set('sourceBefore', String(nativeReport.editionWindow.next))
  nativeReport = await runSeoDuplicateBodyAudit(nativeFilter)
  const nativeMatch = nativeReport.issues.find(issue => issue.path === '/games/' + publicGame.slug && issue.code === 'body-near-duplicate')
  assert.deepEqual(new Set(nativeMatch?.targets), new Set(['/p/' + nativePage.slug, '/software/' + exactSoftware.slug]))
  assert.ok(nativeReport.issues.every(issue => !issue.path.includes('private-game')))
  nativeFilter.delete('sourceBefore')
  nativeFilter.set('kind', 'software')
  assert.deepEqual((await runSeoDuplicateBodyAudit(nativeFilter)).issues.find(issue => issue.path === '/software/' + exactSoftware.slug && issue.code === 'body-duplicate')?.targets, ['/p/' + nativePage.slug])
  await prisma.gameTitle.deleteMany({ where: { slug: { startsWith: nativePrefix } } })
  await prisma.softwareTitle.deleteMany({ where: { slug: { startsWith: nativePrefix } } })
  await prisma.page.deleteMany({ where: { slug: { startsWith: nativePrefix } } })
  console.log('SEO native catalog audit: later public game, software and page bodies, hidden modules, private source and literal markup passed')

  const catalogPeerPrefix = `${seed}-catalog-peer-`
  const catalogPeerWords = kind => Array.from({ length: 130 }, (_, index) => `${seed}${kind}body${index}`).join(' ')
  const catalogPeerArtist = await prisma.musicArtist.create({ data: { slug: catalogPeerPrefix + 'artist', name: catalogPeerPrefix } })
  try {
    const catalogPeers = [
      { kind: 'studio', path: `/studios/${studio.id}`, field: 'summary' },
      { kind: 'title', path: `/cinema/${catalogPeerPrefix}title`, model: prisma.cinemaTitle, field: 'summary', public: live, restricted: { access: 'MEMBERS' } },
      { kind: 'album', path: `/music/album/${catalogPeerPrefix}album`, model: prisma.musicAlbum, field: 'description',
        public: { ...live, artistId: catalogPeerArtist.id }, restricted: { access: 'MEMBERS' } },
      { kind: 'product', path: `/products/${catalogPeerPrefix}product`, model: prisma.product, label: 'name', field: 'description',
        public: { active: true, approval: 'APPROVED' }, restricted: { active: false } },
      { kind: 'business', path: `/businesses/${catalogPeerPrefix}business`, model: prisma.businessProfile, label: 'name', field: 'description',
        public: { status: 'PUBLISHED', domain: `${catalogPeerPrefix}business.example.invalid`, website: `https://${catalogPeerPrefix}business.example.invalid` },
        restricted: { status: 'DRAFT', domain: `${catalogPeerPrefix}draft.example.invalid`, website: `https://${catalogPeerPrefix}draft.example.invalid` } },
      { kind: 'prompt', path: `/prompts/templates/${catalogPeerPrefix}prompt`, model: prisma.promptTemplate, field: 'summary',
        public: { ...live, content: 'Write a synthetic draft about {{idea}}.' }, restricted: { status: 'DRAFT' } },
    ]
    const expected = new Map()
    for (const peer of catalogPeers) {
      const body = catalogPeerWords(peer.kind)
      const page = await buildPage('catalog-peer-' + peer.kind, 'PUBLISHED', `<p>${body}</p>`)
      expected.set('/p/' + page.slug, peer.path)
      if (peer.kind === 'studio') {
        await prisma.studio.updateMany({ where: { id: { in: [studio.id, idle.id] } }, data: { summary: body } })
      } else {
        const slug = catalogPeerPrefix + peer.kind
        const data = { ...peer.public, [peer.label ?? 'title']: slug, [peer.field]: body }
        await peer.model.createMany({ data: [{ ...data, slug }, { ...data, ...peer.restricted, slug: slug + '-private' }] })
      }
    }
    const report = await runSeoDuplicateBodyAudit(new URLSearchParams({ q: catalogPeerPrefix, kind: 'page', lang: 'fa' }))
    for (const [source, target] of expected) {
      assert.deepEqual(report.issues.find(issue => issue.path === source && issue.code === 'body-duplicate')?.targets, [target], source)
    }
  } finally {
    await prisma.studio.update({ where: { id: studio.id }, data: { summary: studio.summary } })
    await prisma.studio.update({ where: { id: idle.id }, data: { summary: idle.summary } })
    for (const model of [prisma.cinemaTitle, prisma.musicAlbum, prisma.product, prisma.businessProfile, prisma.promptTemplate, prisma.page]) {
      await model.deleteMany({ where: { slug: { startsWith: catalogPeerPrefix } } })
    }
    await prisma.musicArtist.delete({ where: { id: catalogPeerArtist.id } })
  }
  console.log('SEO duplicate content: studios, films, albums, products, businesses, and prompts with private peers excluded passed')

  const profilePrefix = `${seed}-profile-audit-`
  const profileWords = Array.from({ length: 130 }, (_, index) => `profile${seed}word${index}`).join(' ')
  const profilePage = await buildPage('profile-audit-body', 'PUBLISHED', `<p>${profileWords}</p>`)
  const profileLinked = await buildPage('profile-audit-linked', 'PUBLISHED')
  const profileUnlinked = await buildPage('profile-audit-unlinked', 'PUBLISHED')
  const bio = `<p>${profileWords}</p><a href="/p/${profileLinked.slug}">More profile content</a>`
  const artist = await prisma.musicArtist.create({ data: { slug: profilePrefix + 'artist', name: profilePrefix + 'artist', bio } })
  const alias = await prisma.musicArtist.create({ data: { slug: profilePrefix + 'alias', name: profilePrefix + 'alias', bio, mergedIntoId: artist.id } })
  await prisma.cinemaPerson.update({ where: { id: known.id }, data: { name: profilePrefix + 'person', bio } })
  await prisma.cinemaPerson.update({ where: { id: unknown.id }, data: {
    name: profilePrefix + 'unreleased', bio: `<p>${profileWords}</p><a href="/p/${profileUnlinked.slug}">Draft credit</a>`,
  } })
  try {
    const duplicate = await runSeoDuplicateBodyAudit(new URLSearchParams({ q: profilePrefix, lang: 'fa', kind: 'page' }))
    const match = duplicate.issues.find(issue => issue.path === `/p/${profilePage.slug}` && issue.code === 'body-near-duplicate')
    assert.deepEqual(new Set(match?.targets), new Set([`/music/artist/${artist.slug}`, `/cinema/people/${known.id}`]))
    const inbound = await runSeoOrphanPageAudit(new URLSearchParams({ q: profilePrefix }))
    assert.ok(!inbound.issues.some(issue => issue.path === `/p/${profileLinked.slug}`))
    assert.ok(inbound.issues.some(issue => issue.path === `/p/${profileUnlinked.slug}`))
  } finally {
    await prisma.musicArtist.delete({ where: { id: alias.id } })
    await prisma.musicArtist.delete({ where: { id: artist.id } })
    await prisma.cinemaPerson.update({ where: { id: known.id }, data: { name: `${seed} known`, bio: '' } })
    await prisma.cinemaPerson.update({ where: { id: unknown.id }, data: { name: `${seed} unknown`, bio: '' } })
    await prisma.page.deleteMany({ where: { slug: { startsWith: profilePrefix } } })
  }
  console.log('SEO native profiles: artist, credited person, merged alias, draft credit and actual inbound anchors passed')
  const alone = await buildPage('inbound-self', 'PUBLISHED', `<a href="/p/${seed}-inbound-self#start">Self</a>`)
  const linked = await buildPage('inbound-post', 'PUBLISHED')
  const menu = await buildPage('inbound-menu', 'PUBLISHED')
  const hiddenMenu = await buildPage('inbound-hidden-menu', 'PUBLISHED')
  const fromDraft = await buildPage('inbound-draft-only', 'PUBLISHED')
  const fromProduct = await buildPage('inbound-product', 'PUBLISHED')
  const fromPrivateProduct = await buildPage('inbound-private-product', 'PUBLISHED')
  const auto = await buildPage('inbound-auto', 'PUBLISHED')
  await prisma.page.update({ where: { id: auto.id }, data: { showInNav: true } })
  await buildPage('inbound-private', 'DRAFT', `<a href="/p/${fromDraft.slug}">Private link</a>`)
  await prisma.post.update({ where: { id: bodyPost.id }, data: { content: `<a href="../p/${linked.slug}/?source=fixture">Public link</a><a href="https://another.invalid/p/${alone.slug}">Outside</a>` } })
  const publicProduct = await prisma.product.create({ data: {
    slug: seed + '-product-links', name: seed, approval: 'APPROVED',
    description: `<a href="../p/${fromProduct.slug}">Public link</a><a href="./${seed}-missing-product">Missing</a>`,
  } })
  await prisma.product.create({ data: {
    slug: seed + '-private-product-links', name: seed, approval: 'APPROVED', access: 'MEMBERS',
    description: `<a href="/p/${fromPrivateProduct.slug}">Private link</a><a href="./${seed}-hidden-product-target">Missing</a>`,
  } })
  const productLinks = new URLSearchParams({ q: seed, kind: 'product' })
  assert.deepEqual((await runSeoLinkAudit(productLinks)).issues.map(({ path, code, targets }) => ({ path, code, targets })), [
    { path: '/products/' + publicProduct.slug, code: 'link-missing', targets: ['/products/' + seed + '-missing-product'] },
  ])
  disabledModules.add('store')
  try { assert.equal((await runSeoLinkAudit(productLinks)).inspected, 0) }
  finally { disabledModules.delete('store') }
  const routingKey = fixtureRoutingKey('site.permalinks.v1')
  const routing = load('src/modules/site/server/routes.ts')
  const redirectLanding = await buildPage('redirect-probe', 'PUBLISHED', [
    `<a href="/p/${originalOnly.slug}?token=synthetic-secret#fragment">Old page</a>`,
    `<a href="/old-offer/${publicProduct.slug}">Old product section</a>`,
    `<a href="../../products/offer/${publicProduct.slug}">Current product</a>`,
    `<a href="/old-offer/${seed}-private-product-links">Restricted product</a>`,
    `<a href="./${seed}-relative-missing?test=synthetic-secret">Missing beside the canonical page</a>`,
  ].join(''))
  const value = JSON.stringify({
    templates: { page: '/p/read/{slug}', product: '/products/offer/{slug}' },
    aliasHistory: { '/products': ['/old-offer'] },
  })
  const customRelative = await buildPage('permalink-inbound-relative', 'PUBLISHED')
  const customMenu = await buildPage('permalink-inbound-menu', 'PUBLISHED')
  const customSelf = await buildPage('permalink-inbound-self', 'PUBLISHED', `<a href="./${seed}-permalink-inbound-self">Self</a>`)
  await buildPage('permalink-link-source', 'PUBLISHED', `<a href="./${customRelative.slug}/?ignored=1">Relative</a>`)
  const exactCustom = await buildPage('permalink-exact', 'PUBLISHED', bodyPage.content)
  try {
    await prisma.setting.create({ data: { key: routingKey, value } })
    await routing.loadRoutingState(true)
    const redirectReport = await runSeoLinkAudit(new URLSearchParams({ q: redirectLanding.slug, kind: 'page' }))
    const byCode = Object.fromEntries(redirectReport.issues.map(issue => [issue.code, issue]))
    assert.deepEqual(byCode['link-redirect'].redirects, [[`/p/${originalOnly.slug}`, `/p/read/${originalOnly.slug}`]])
    assert.deepEqual(byCode['link-redirect-chain'].redirects, [
      [`/old-offer/${publicProduct.slug}`, `/products/${publicProduct.slug}`, `/products/offer/${publicProduct.slug}`],
    ])
    assert.deepEqual(byCode['link-private'].targets, [`/products/${seed}-private-product-links`])
    assert.deepEqual(byCode['link-missing'].targets, [`/p/${seed}-relative-missing`])
    assert.equal(redirectReport.issueTotal, 4)
    assert.ok(redirectReport.issues.every(issue => issue.path === '/p/read/' + redirectLanding.slug))
    assert.doesNotMatch(JSON.stringify(redirectReport), /synthetic-secret|#fragment/)
    for (const chain of [byCode['link-redirect'].redirects[0], byCode['link-redirect-chain'].redirects[0]]) {
      for (let index = 0; index + 1 < chain.length; index++)
        assert.deepEqual(await routing.resolvePublicRoute(chain[index]), { kind: 'redirect', path: chain[index + 1] })
    }
    const beforeMenu = publicSite
    try {
      publicSite = { ...beforeMenu, footer: [], navigation: [{ href: '/p/read/' + customMenu.slug, label: { fa: 'نمونه' } }] }
      const report = await runSeoOrphanPageAudit(new URLSearchParams({ q: seed + '-permalink-inbound' }))
      assert.deepEqual(report.issues.map(issue => issue.path), ['/p/read/' + customSelf.slug])
      const duplicates = await runSeoDuplicateBodyAudit(new URLSearchParams({ q: exactCustom.slug }))
      assert.deepEqual(duplicates.issues.find(issue => issue.code === 'body-duplicate' && issue.path === '/p/read/' + exactCustom.slug)?.targets,
        ['/p/read/' + bodyPage.slug])
    } finally { publicSite = beforeMenu }
    const { GET } = load('src/modules/seo/server/http/admin.ts')
    const { NextRequest } = require('next/server')
    const request = new NextRequest('https://localhost/api/admin/seo?' + new URLSearchParams({
      view: 'links', kind: 'page', q: redirectLanding.slug,
    }))
    assert.equal((await GET(request)).status, 403)
    seoPermission = true
    try {
      const response = await GET(request)
      assert.equal(response.status, 200)
      assert.equal((await response.json()).audit.issueTotal, 4)
    } finally { seoPermission = false }
  } finally {
    await prisma.setting.deleteMany({ where: { key: routingKey } })
    await routing.loadRoutingState(true)
  }
  console.log('SEO redirects and canonicals: routing, single and chained redirects, relative and menu links, self links, duplicate paths and admin handler passed')
  const navLink = href => ({ href, label: { fa: 'نمونه', en: 'Example' } })
  publicSite = {
    navigation: [{ ...navLink('#'), children: [navLink('/p/' + menu.slug)] }],
    footer: [{ ...navLink('#'), enabled: false, children: [navLink('/p/' + hiddenMenu.slug)] }],
  }
  const orphanFilters = new URLSearchParams({ q: seed + '-inbound' })
  const orphanReport = await runSeoOrphanPageAudit(orphanFilters)
  assert.deepEqual(orphanReport.issues.map(({ path, code }) => [path, code]).sort(), [alone, hiddenMenu, fromDraft, fromPrivateProduct]
    .map(({ slug }) => [`/p/${slug}`, 'page-inbound-missing']).sort())
  publicSite.automaticPageLinks = false
  const withoutAutomatic = await runSeoOrphanPageAudit(orphanFilters)
  assert.ok(withoutAutomatic.issues.some(({ path }) => path === '/p/' + auto.slug))
  assert.ok(withoutAutomatic.inspected > withoutAutomatic.issues.length)
  console.log('SEO inbound links: public article, menus and automatic links, hidden branches, self links, external links and draft sources passed')

  const olderBroken = await buildPage('window-broken', 'PUBLISHED', `<a href="/p/${seed}-window-missing">Missing</a>`)
  const olderOrphan = await buildPage('window-older-orphan', 'PUBLISHED')
  await prisma.page.createMany({ data: Array.from({ length: 122 }, (_, index) => ({
    slug: seed + '-window-padding-' + index, title: 'Coverage filler ' + index, status: 'PUBLISHED',
  })) })
  const olderLinkTarget = await buildPage('window-inbound-linked', 'PUBLISHED')
  const windowOrphan = await buildPage('window-inbound-orphan', 'PUBLISHED')
  await prisma.product.create({ data: { slug: seed + '-window-link-source', name: seed, approval: 'APPROVED',
    description: `<a href="/p/${olderLinkTarget.slug}">Link outside the first product window</a>` } })
  await prisma.product.createMany({ data: Array.from({ length: 61 }, (_, index) => ({
    slug: seed + '-window-product-padding-' + index, name: seed, approval: 'APPROVED',
  })) })
  const olderLinkFilter = new URLSearchParams({ q: olderBroken.slug, kind: 'page' })
  const firstWindow = await runSeoLinkAudit(olderLinkFilter)
  assert.equal(firstWindow.issueTotal, 0)
  assert.equal(firstWindow.inspected, 60)
  const firstBefore = firstWindow.sourceWindows[0].nextBefore
  assert.ok(firstBefore > olderBroken.id)
  olderLinkFilter.set('sourceBefore', String(firstBefore))
  const secondWindow = await runSeoLinkAudit(olderLinkFilter)
  assert.equal(secondWindow.issueTotal, 0)
  const secondBefore = secondWindow.sourceWindows[0].nextBefore
  assert.ok(secondBefore < firstBefore && secondBefore > olderBroken.id)
  olderLinkFilter.set('sourceBefore', String(secondBefore))
  const thirdWindow = await runSeoLinkAudit(olderLinkFilter)
  assert.deepEqual(thirdWindow.issues.map(({ path, code }) => [path, code]), [[`/p/${olderBroken.slug}`, 'link-missing']])
  const oldOrphan = await runSeoOrphanPageAudit(new URLSearchParams({ q: olderOrphan.slug, sourceBefore: String(secondBefore) }))
  assert.ok(oldOrphan.issues.some(issue => issue.path === '/p/' + olderOrphan.slug))
  const olderInbound = await runSeoOrphanPageAudit(new URLSearchParams({ q: seed + '-window-inbound' }))
  assert.deepEqual(olderInbound.issues.map(issue => issue.path), ['/p/' + windowOrphan.slug])
  assert.ok(olderInbound.inspected > 60)
  console.log('SEO source windows: older broken links and orphan targets, incoming link outside the first window passed')
  await prisma.page.deleteMany({ where: { slug: { startsWith: seed + '-window-' } } })
  await prisma.product.deleteMany({ where: { slug: { startsWith: seed + '-window-' } } })

  const missingHttp = `/games/${seed}-http-missing`
  const softHttp = `/software/${seed}-http-soft`
  const oldHttp = `/music/artist/${seed}-http-old`
  const nextHttp = `/celebrities/${seed}-http-next`
  const finalHttp = `/celebrities/${seed}-http-final`
  const busyHttp = `/cinema/${seed}-http-busy`
  const blockedHttp = `/ar/catalog/game/20`
  const toExternal = `/blog/${seed}-http-external`
  const cinemaTab = '/celebrities?section=cinema'
  const musicTab = '/celebrities?section=music'
  const musicLegacy = '/music/artists'
  const awaited = new Map([
    [missingHttp, [404]], [softHttp, [200]], [oldHttp, [308, nextHttp]], [nextHttp, [307, finalHttp]], [finalHttp, [200]],
    [busyHttp, [503]], [blockedHttp, [403]], [toExternal, [302, 'https://other.invalid/outside']],
    [musicLegacy, [308, musicTab]], [musicTab, [200]], [cinemaTab, [404]],
  ])
  const probeBody = [missingHttp, softHttp, oldHttp, busyHttp, blockedHttp, toExternal, musicLegacy, musicTab, cinemaTab,
    cinemaTab + '&page=2', '/admin?section=music',
    '/admin', '/api/health/ready', `${finalHttp}?ref=private`, 'https://other.invalid/'].map(href => `<a href="${href}">Probe</a>`).join('')
  const probeSource = await buildPage('http-source', 'PUBLISHED', probeBody)
  const probeOrigin = process.env.INTERNAL_APP_ORIGIN
  const requested = []
  const listener = createServer((request, response) => {
    requested.push({ path: request.url, cookie: request.headers.cookie, authorization: request.headers.authorization })
    const [status, location] = awaited.get(request.url) ?? [500]
    response.writeHead(status, { 'content-type': 'text/html', ...(location && { location }) })
    response.end(request.url === softHttp ? '<span hidden data-mobocom-missing-page=""></span>' : '<p>Fixture</p>')
  })
  try {
    listener.listen(0, '127.0.0.1')
    await once(listener, 'listening')
    assert.equal(listener.address().address, '127.0.0.1')
    process.env.INTERNAL_APP_ORIGIN = 'http://127.0.0.1:' + listener.address().port
    const filters = new URLSearchParams({ q: probeSource.slug, kind: 'page', http: '1' })
    const report = await runSeoLinkAudit(filters)
    assert.deepEqual(report.httpCoverage, { checked: 9, skipped: 5, total: 9, offset: 0, nextOffset: null })
    const byTarget = Object.fromEntries(report.issues.map(issue => [issue.target, issue]))
    for (const [target, code, status] of [[missingHttp, 'http-missing', 404], [softHttp, 'http-missing', 200],
      [busyHttp, 'http-unavailable', 503], [blockedHttp, 'http-private', 403], [toExternal, 'http-redirect-unresolved', 302]]) {
      assert.equal(byTarget[target]?.code, code, target)
      assert.equal(byTarget[target]?.status, status, target)
    }
    assert.equal(byTarget[oldHttp]?.code, 'http-redirect-chain')
    assert.deepEqual(byTarget[oldHttp]?.trail, [oldHttp, nextHttp, finalHttp])
    assert.deepEqual(byTarget[musicLegacy]?.trail, [musicLegacy, musicTab])
    assert.equal(byTarget[musicLegacy]?.code, 'http-redirect')
    assert.equal(byTarget[cinemaTab]?.code, 'http-missing')
    assert.equal(byTarget[musicTab], undefined)
    assert.ok(requested.every(entry => !entry.cookie && !entry.authorization))
    assert.deepEqual(new Set(requested.map(entry => entry.path)), new Set(awaited.keys()))
    assert.equal(requested.filter(entry => entry.path === oldHttp).length, 1)
    filters.set('httpOffset', '8')
    assert.equal((await runSeoLinkAudit(filters)).httpCoverage.checked, 1)
  } finally {
    if (listener.listening) await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()))
    if (probeOrigin === undefined) delete process.env.INTERNAL_APP_ORIGIN
    else process.env.INTERNAL_APP_ORIGIN = probeOrigin
    await prisma.page.delete({ where: { id: probeSource.id } })
  }
  console.log('SEO HTTP audit: anonymous loopback, actual and soft 404, gated document, redirects, failures and ranges passed')

  const publish = async (page, locale, status, pathStatus = 'current') => {
    const slug = page.slug + '-' + locale
    const title = `${seed} ${locale} title`
    const edition = await prisma.contentTranslation.create({ data: {
      kind: 'pages', locale, pageId: page.id, slug, title: 'Draft-only title', liveSlug: slug, liveTitle: title,
      ...(status === 'live' ? {
        publishedAt: live.publishedAt, publicationUpdated: live.publishedAt, reviewedSource: 'fixture',
        liveDocument: '{"version":1,"blocks":[]}',
      } : {}),
    } })
    if (pathStatus) await prisma.contentTranslationPath.create({ data: {
      kind: 'pages', locale, slug: pathStatus === 'current' ? slug : slug + '-old', translationId: edition.id,
    } })
    return `/${locale}/p/${slug}`
  }
  const enFirst = await publish(source, 'en', 'live')
  const enSecond = await publish(linked, 'en', 'live')
  const arabic = await publish(source, 'ar', 'live')
  const hiddenPage = await buildPage('translated-private', 'DRAFT')
  await publish(hiddenPage, 'en', 'live')
  await publish(menu, 'en', 'draft', '')
  await publish(auto, 'en', 'live', 'historical')
  const translationInbound = await buildPage('edition-inbound-linked', 'PUBLISHED')
  const translationSelf = await buildPage('edition-inbound-self', 'PUBLISHED')
  const translationPrivate = await buildPage('edition-inbound-private', 'PUBLISHED')
  const draftInbound = await buildPage('edition-inbound-draft', 'PUBLISHED')
  const savedLink = path => JSON.stringify({ version: 1, blocks: [{ id: require('node:crypto').randomUUID(), type: 'content.richText', version: 2,
    props: { dir: 'auto', content: { type: 'doc', content: [{ type: 'paragraph', content: [
      { type: 'text', text: 'Edition inbound', marks: [{ type: 'link', attrs: { href: path } }] },
    ] }] } } }] })
  const patchEdition = async (path, destination) => prisma.contentTranslation.updateMany({
    where: { liveSlug: path.split('/').at(-1) }, data: { liveDocument: savedLink('/p/' + destination.slug) },
  })
  const editionPath = await publish(translationSelf, 'en', 'live')
  await patchEdition(editionPath, translationSelf)
  await patchEdition(arabic, translationInbound)
  const privateEdition = await prisma.contentTranslation.findFirstOrThrow({ where: { pageId: hiddenPage.id } })
  await patchEdition('/en/p/' + privateEdition.liveSlug, translationPrivate)
  const draftEdition = await prisma.contentTranslation.findFirstOrThrow({ where: { pageId: menu.id, locale: 'en' } })
  await patchEdition('/en/p/' + draftEdition.liveSlug, draftInbound)
  const findEditionOrphans = () => runSeoOrphanPageAudit(new URLSearchParams({ q: seed + '-edition-inbound-' }))
  const withoutLinks = [translationSelf, translationPrivate, draftInbound].map(page => '/p/' + page.slug).sort()
  assert.deepEqual((await findEditionOrphans()).issues.map(issue => issue.path).sort(), withoutLinks)
  editions = ['en']
  try { assert.deepEqual((await findEditionOrphans()).issues.map(issue => issue.path).sort(), [...withoutLinks, '/p/' + translationInbound.slug].sort()) }
  finally { editions = ['en', 'ar'] }
  await prisma.page.deleteMany({ where: { slug: { startsWith: `${seed}-edition-inbound-` } } })
  console.log('SEO inbound translated documents: live Arabic link, self link, private or draft source and disabled language passed')

  const duplicateSlug = `${seed}-edition-duplicate-`
  const savedBody = text => JSON.stringify({ version: 1, blocks: [{ id: require('node:crypto').randomUUID(), type: 'content.richText', version: 2,
    props: { dir: 'auto', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } } }] })
  const duplicateDocument = savedBody(windowBody.join(' '))
  const editionBody = async (seedSource, kind, locale, options = {}) => {
    const slug = `${seedSource.slug}-${locale}`
    const publication = options.draft ? {} : { publishedAt: live.publishedAt, publicationUpdated: live.publishedAt, reviewedSource: 'fixture' }
    const entry = await prisma.contentTranslation.create({ data: { kind, locale,
      ...(kind === 'pages' ? { pageId: seedSource.id } : { postId: seedSource.id }),
      slug, title: 'Draft title', liveSlug: slug, liveTitle: slug,
      document: savedBody('An edited draft'), liveDocument: options.body ?? duplicateDocument, ...publication,
    } })
    if (!options.unregistered) await prisma.contentTranslationPath.create({ data: { kind, locale, slug, translationId: entry.id } })
    return `/${locale}/${kind === 'pages' ? 'p' : 'blog'}/${slug}`
  }
  const editionOrphanPrefix = 'edition-target-'
  const orphanTarget = name => buildPage(editionOrphanPrefix + name, 'PUBLISHED')
  const orphanPath = (row, locale = 'en') => `/${locale}/p/${row.slug}-${locale}`
  const [selfTarget, crossTarget, indexTarget, menuTarget, remoteTarget, draftTarget, otherLanguageTarget, relativeTarget] = await Promise.all(
    ['self', 'cross', 'index', 'menu', 'remote', 'draft', 'other-language', 'relative'].map(orphanTarget),
  )
  for (const page of [selfTarget, crossTarget, indexTarget, menuTarget, remoteTarget, draftTarget, otherLanguageTarget, relativeTarget]) {
    await editionBody(page, 'pages', 'en', { body: page === selfTarget ? savedLink(orphanPath(page) + '?ref=self#text') : savedBody(page.slug) })
  }
  await editionBody(otherLanguageTarget, 'pages', 'ar', { body: savedBody('Public Arabic edition') })
  const cross = await prisma.contentTranslation.findFirstOrThrow({ where: { pageId: crossTarget.id, locale: 'en' } })
  const legacySlug = cross.liveSlug + '-previous'
  await prisma.contentTranslationPath.create({ data: { kind: 'pages', locale: 'en', slug: legacySlug, translationId: cross.id } })
  const { publishedRedirectPaths } = load('src/modules/content/server/translations/public.ts')
  assert.deepEqual(await publishedRedirectPaths('en', 'pages', cross.id, '/en/p/' + cross.liveSlug), ['/en/p/' + legacySlug])
  assert.deepEqual(await publishedRedirectPaths('en', 'pages', cross.id, '/en/p/unrelated'), [])
  const crossSource = await editionBody(await buildPage('edition-outgoing-cross', 'PUBLISHED'), 'pages', 'ar', {
    body: savedLink(`/en/p/${legacySlug}?via=translated`),
  })
  await editionBody(await buildPage('edition-outgoing-draft', 'PUBLISHED'), 'pages', 'en', { draft: true, body: savedLink(orphanPath(draftTarget)) })
  await buildPage('edition-outgoing-external', 'PUBLISHED', `<a href="https://elsewhere.invalid${orphanPath(remoteTarget)}">Outside</a>`)
  await buildPage('edition-outgoing-other-language', 'PUBLISHED', `<a href="${orphanPath(otherLanguageTarget, 'ar')}">Arabic only</a>`)
  await buildPage('edition-outgoing-relative', 'PUBLISHED', `<a href="..${orphanPath(relativeTarget)}">Relative legacy HTML link</a>`)
  const editionTargetFetch = global.fetch
  let homepageAvailable = true
  try {
    global.fetch = async (url, init) => {
      if (new URL(url).pathname !== '/en') return editionTargetFetch(url, init)
      return new Response(homepageAvailable ? `<header><nav><a href="${orphanPath(menuTarget)}">Menu</a></nav></header>
        <main><h1>Home</h1></main><section aria-labelledby="edition-title">
          <h2 id="edition-title">Published in English</h2><a href="${orphanPath(indexTarget)}">On the index</a></section>` : '', {
        status: homepageAvailable ? 200 : 503, headers: { 'Content-Type': 'text/html' },
      })
    }
    const filter = new URLSearchParams({ q: seed + '-' + editionOrphanPrefix, lang: 'en' })
    const report = await runSeoOrphanPageAudit(filter)
    assert.ok(report.editionWindow, 'orphan audit returns the selected language window')
    assert.ok(report.linkLocales.includes('en'))
    assert.deepEqual(report.issues.map(issue => issue.path).sort(), [selfTarget, remoteTarget, draftTarget, otherLanguageTarget].map(page => orphanPath(page)).sort())
    homepageAvailable = false
    const unavailable = await runSeoOrphanPageAudit(filter)
    assert.equal(unavailable.orphanIndexUnavailable, true)
    assert.deepEqual(unavailable.issues, [])
    homepageAvailable = true
    editions = ['ar']
    assert.equal((await runSeoOrphanPageAudit(filter)).localizedUnavailable, true)
    editions = ['en', 'ar']

    for (let index = 0; index < 60; index++) {
      await editionBody(await buildPage(`edition-outgoing-padding-${index}`, 'PUBLISHED'), 'pages', 'en', { body: savedBody('Pagination fixture') })
    }
    const later = await runSeoOrphanPageAudit(filter)
    assert.ok(later.editionWindow.next)
    const newestPath = await editionBody(await orphanTarget('next-window'), 'pages', 'en', { body: savedBody('A recent unlinked edition') })
    filter.set('sourceBefore', String(later.editionWindow.next))
    assert.ok((await runSeoOrphanPageAudit(filter)).issues.some(issue => issue.path === newestPath))

    const graphTarget = orphanPath(crossTarget)
    const graphOld = '/en/p/' + legacySlug
    const outgoing = '/p/' + relativeTarget.slug
    const routes = new Map([
      [graphTarget, `<main><h1>Graph target</h1><a href="${outgoing}">Internal</a><a href="${outgoing}/?source=duplicate">Duplicate</a>
        <a href="${graphOld}">Self through old address</a><a href="/admin/settings">Private control</a><a href="https://elsewhere.invalid/${seed}">External</a></main>`],
      [crossSource, `<main><article><h1>Source in Arabic</h1><a href="${graphOld}">Historical target</a></article></main>`],
    ])
    const requested = []
    global.fetch = async (input, init) => {
      const { hostname, pathname } = new URL(input)
      assert.equal(hostname, '127.0.0.1')
      assert.equal(init.credentials, 'omit')
      requested.push(pathname)
      return new Response(routes.get(pathname) || '', { status: routes.has(pathname) ? 200 : 404, headers: { 'Content-Type': 'text/html' } })
    }
    const { GET } = load('src/modules/seo/server/http/admin.ts')
    const { NextRequest } = require('next/server')
    const graph = (linkPath, lang = 'ar') => GET(new NextRequest('https://localhost/api/admin/seo?' +
      new URLSearchParams({ view: 'link-structure', linkPath, lang, kind: 'page' })))
    assert.equal((await graph(graphOld)).status, 403)
    assert.deepEqual(requested, [])
    seoPermission = true
    try {
      const response = await graph(graphOld)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
      const { audit } = await response.json()
      assert.deepEqual(audit.linkStructure, {
        path: graphTarget, title: 'Graph target',
        incoming: [{ path: crossSource, title: crossSource.split('/').at(-1), via: [graphOld] }],
        outgoing: [outgoing], inspected: 1, bounded: false,
      })
      assert.ok(audit.editionWindow.unavailable.length > 0)
      const calls = [...requested]
      for (const invalid of ['https://elsewhere.invalid/p/sample', '//elsewhere.invalid/p/sample', '/admin/settings', '/api/health/ready']) {
        assert.equal((await (await graph(invalid)).json()).audit.invalidLinkPath, true)
      }
      assert.equal((await (await graph(graphTarget, 'fr')).json()).audit.localizedUnavailable, true)
      assert.deepEqual(requested, calls)
      assert.equal((await (await graph('/p/' + seed + '-missing')).json()).audit.linkPathUnavailable, true)
    } finally { seoPermission = false }
  } finally {
    editions = ['en', 'ar']
    global.fetch = editionTargetFetch
    await prisma.page.deleteMany({ where: { OR: [
      { slug: { startsWith: seed + '-' + editionOrphanPrefix } }, { slug: { startsWith: seed + '-edition-outgoing-' } },
    ] } })
  }
  console.log('SEO localized orphan targets: live path, history, menu, index, language, uncertain coverage and pagination passed')

  const { translatedLocales } = load('src/modules/content/domain/publication-locales.ts')
  const editionMatrixPrefix = `${seed}-edition-orphan-matrix-`
  const linkedEditionPage = await buildPage('edition-orphan-matrix-linked', 'PUBLISHED')
  const orphanEditionPage = await buildPage('edition-orphan-matrix-alone', 'PUBLISHED')
  const previousEditions = editions
  try {
    editions = [...translatedLocales]
    const expected = new Map()
    for (const locale of translatedLocales) {
      const linked = await editionBody(linkedEditionPage, 'pages', locale, { body: savedBody('Linked edition') })
      const orphan = await editionBody(orphanEditionPage, 'pages', locale, { body: savedBody('Independent edition') })
      directoryHtml.set('/' + locale, `<main><a href="${linked}">Local public edition</a></main>`)
      expected.set(locale, orphan)
    }
    for (const [locale, orphan] of expected) {
      const report = await runSeoOrphanPageAudit(new URLSearchParams({ q: editionMatrixPrefix, lang: locale }))
      assert.equal(Boolean(report.orphanIndexUnavailable), false, locale)
      assert.deepEqual(report.issues.map(issue => issue.path), [orphan], locale)
    }
    console.log(`SEO orphan matrix: ${expected.size} publication languages passed`)
  } finally {
    editions = previousEditions
    directoryHtml.clear()
    await prisma.page.deleteMany({ where: { id: { in: [linkedEditionPage.id, orphanEditionPage.id] } } })
  }

  const oldEditionSource = await buildPage('edition-duplicate-old', 'PUBLISHED')
  const oldEnglish = await editionBody(oldEditionSource, 'pages', 'en')
  await editionBody(oldEditionSource, 'pages', 'ar')
  await editionBody(await buildPage('edition-duplicate-hidden', 'DRAFT'), 'pages', 'en')
  await editionBody(await buildPage('edition-duplicate-unregistered', 'PUBLISHED'), 'pages', 'en', { unregistered: true })
  await editionBody(await buildPage('edition-duplicate-draft', 'PUBLISHED'), 'pages', 'en', { draft: true })
  for (let index = 0; index < 24; index++) {
    await editionBody(await buildPage(`edition-duplicate-padding-${index}`, 'PUBLISHED'), 'pages', 'en', { body: '{"version":1,"blocks":[]}' })
  }
  const newestEnglish = await editionBody(await buildPage('edition-duplicate-new', 'PUBLISHED'), 'pages', 'en')
  const newArticle = await prisma.post.create({ data: { slug: duplicateSlug + 'article', title: 'Audit fixture',
    status: 'PUBLISHED', access: 'PUBLIC', publishedAt: live.publishedAt, content: 'Original article text' } })
  const articlePath = await editionBody(newArticle, 'posts', 'en', { body: savedBody(windowBody.map((word, index) => index === 60 ? 'substitute' : word).join(' ')) })
  const editionDuplicates = new URLSearchParams({ q: duplicateSlug, lang: 'en', kind: 'page' })
  const firstEditionBodies = await runSeoDuplicateBodyAudit(editionDuplicates)
  assert.ok(firstEditionBodies.editionWindow.next)
  assert.deepEqual(firstEditionBodies.issues.map(({ path, code, targets }) => [path, code, targets]), [
    [oldEnglish, 'body-duplicate', [newestEnglish]],
    [oldEnglish, 'body-near-duplicate', [articlePath]],
  ])
  editionDuplicates.set('sourceBefore', String(firstEditionBodies.editionWindow.next))
  const laterEditionBodies = await runSeoDuplicateBodyAudit(editionDuplicates)
  assert.deepEqual(laterEditionBodies.issues.find(({ path, code }) => path === newestEnglish && code === 'body-duplicate')?.targets, [oldEnglish])
  editionDuplicates.set('lang', 'ar')
  editionDuplicates.delete('sourceBefore')
  assert.deepEqual((await runSeoDuplicateBodyAudit(editionDuplicates)).issues, [])
  editions = ['ar']
  try {
    editionDuplicates.set('lang', 'en')
    assert.equal((await runSeoDuplicateBodyAudit(editionDuplicates)).localizedUnavailable, true)
  } finally { editions = ['en', 'ar'] }
  await prisma.page.deleteMany({ where: { slug: { startsWith: duplicateSlug } } })
  await prisma.post.delete({ where: { id: newArticle.id } })
  console.log('SEO translated body audit: live documents, locale separation, cross-section comparison and registered public paths passed')

  const { catalogPublicationCards, catalogDigest } = load('src/modules/content/server/translations/catalog.ts')
  const cards = await catalogPublicationCards([{ type: 'title', id: film.id }])
  const card = cards.get('title:' + film.id)
  assert.equal(card?.access, 'PUBLIC')
  const digest = catalogDigest(card)
  await prisma.catalogEdition.createMany({ data: [
    { itemId: film.id, liveHash: digest },
    { itemId: unreleased.id, liveHash: 'stale' },
  ].map(entry => ({
    ...entry, type: 'title', locale: 'en', editedBy: user.id, sourceHash: entry.liveHash,
    title: 'Draft catalog title', summary: '', body: '', publishedAt: live.publishedAt, publishedBy: user.id,
    liveTitle: seed + ' catalog title', liveSummary: 'Short',
  })) })
  const catalogInboundPrefix = `${seed}-catalog-inbound-`
  const linkedByCatalog = await buildPage('catalog-inbound-live', 'PUBLISHED')
  const linkedOnlyInDraft = await buildPage('catalog-inbound-draft', 'PUBLISHED')
  const linkedByStale = await buildPage('catalog-inbound-stale', 'PUBLISHED')
  const linkedByRemote = await buildPage('catalog-inbound-remote', 'PUBLISHED')
  const onlyCatalog = {
    body: `<a href="/p/${linkedOnlyInDraft.slug}">Draft link</a>`,
    liveBody: `<a href="../../../p/${linkedByCatalog.slug}?src=fixture">Published link</a>` +
      `<a href="https://elsewhere.invalid/p/${linkedByRemote.slug}">Other site</a>`,
  }
  await prisma.catalogEdition.update({ where: { type_itemId_locale: { type: 'title', itemId: film.id, locale: 'en' } }, data: onlyCatalog })
  await prisma.catalogEdition.update({ where: { type_itemId_locale: { type: 'title', itemId: unreleased.id, locale: 'en' } },
    data: { liveBody: `<a href="/p/${linkedByStale.slug}">Stale edition link</a>` } })
  await prisma.gameTitle.createMany({ data: Array.from({ length: 25 }, (_, index) => ({
    ...live, slug: catalogInboundPrefix + index, title: 'Catalog audit filler ' + index,
  })) })
  const padding = await prisma.gameTitle.findMany({ where: { slug: { startsWith: catalogInboundPrefix } }, select: { id: true } })
  const paddingCards = await catalogPublicationCards(padding.map(({ id }) => ({ type: 'game', id })))
  assert.equal(paddingCards.size, 25)
  await prisma.catalogEdition.createMany({ data: padding.map(({ id }) => {
    const hash = catalogDigest(paddingCards.get('game:' + id))
    return { type: 'game', itemId: id, locale: 'en', sourceHash: hash, liveHash: hash, editedBy: user.id, publishedBy: user.id,
      publishedAt: live.publishedAt, title: seed, summary: '', body: '', liveTitle: seed, liveBody: '<p>Catalog padding</p>' }
  }) })
  const catalogOrphans = () => runSeoOrphanPageAudit(new URLSearchParams({ q: catalogInboundPrefix }))
  const withoutCatalogLinks = [linkedOnlyInDraft, linkedByRemote, linkedByStale].map(row => '/p/' + row.slug).sort()
  assert.deepEqual((await catalogOrphans()).issues.map(issue => issue.path).sort(), withoutCatalogLinks)
  editions = ['ar']
  try { assert.deepEqual((await catalogOrphans()).issues.map(issue => issue.path).sort(), [...withoutCatalogLinks, '/p/' + linkedByCatalog.slug].sort()) }
  finally { editions = ['en', 'ar'] }

  const catalogDuplicateWords = Array.from({ length: 130 }, (_, index) => `catalog${seed}body${index}`)
  const catalogDuplicateContent = catalogDuplicateWords.join(' ')
  const catalogDuplicatePage = await editionBody(await buildPage('catalog-inbound-duplicate', 'PUBLISHED'), 'pages', 'en', {
    body: savedBody(catalogDuplicateContent),
  })
  const duplicateGame = await prisma.gameTitle.create({ data: { ...live, slug: catalogInboundPrefix + 'duplicate-game', title: 'Catalog duplicate game' } })
  const duplicateGameHash = catalogDigest((await catalogPublicationCards([{ type: 'game', id: duplicateGame.id }])).get('game:' + duplicateGame.id))
  await prisma.catalogEdition.createMany({ data: ['en', 'ar'].map(locale => ({
    type: 'game', itemId: duplicateGame.id, locale, editedBy: user.id, publishedBy: user.id, publishedAt: live.publishedAt,
    sourceHash: duplicateGameHash, liveHash: duplicateGameHash, title: 'Draft title', summary: '', body: 'Edited draft',
    liveTitle: catalogInboundPrefix + 'duplicate-game', liveBody: catalogDuplicateContent,
  })) })
  await prisma.catalogEdition.update({ where: { type_itemId_locale: { type: 'title', itemId: film.id, locale: 'en' } },
    data: { liveBody: `<p>${catalogDuplicateWords.map((word, index) => index === 60 ? 'substitute' : word).join(' ')}</p>` } })
  await prisma.catalogEdition.update({ where: { type_itemId_locale: { type: 'title', itemId: unreleased.id, locale: 'en' } },
    data: { liveBody: `<p>${catalogDuplicateContent}</p>` } })
  const gamePath = `/en/catalog/game/${duplicateGame.id}`
  const filmPath = `/en/catalog/title/${film.id}`
  const catalogDuplicates = new URLSearchParams({ q: catalogInboundPrefix + 'duplicate', kind: 'game', lang: 'en' })
  const firstCatalog = await runSeoDuplicateBodyAudit(catalogDuplicates)
  assert.ok(firstCatalog.editionWindow.next)
  assert.ok(!firstCatalog.issues.some(issue => issue.path === gamePath))
  catalogDuplicates.set('sourceBefore', String(firstCatalog.editionWindow.next))
  const nextCatalog = await runSeoDuplicateBodyAudit(catalogDuplicates)
  assert.deepEqual(nextCatalog.issues.filter(issue => issue.path === gamePath).map(issue => [issue.code, issue.targets]), [
    ['body-duplicate', [catalogDuplicatePage]], ['body-near-duplicate', [filmPath]],
  ])
  catalogDuplicates.delete('sourceBefore')
  catalogDuplicates.set('kind', 'page')
  assert.deepEqual((await runSeoDuplicateBodyAudit(catalogDuplicates)).issues.find(issue => issue.path === catalogDuplicatePage && issue.code === 'body-duplicate')?.targets, [gamePath])
  catalogDuplicates.set('kind', 'game')
  catalogDuplicates.set('lang', 'ar')
  assert.deepEqual((await runSeoDuplicateBodyAudit(catalogDuplicates)).issues, [])
  console.log('SEO catalog body audit: keyset window, plain and HTML bodies, page and catalog matches, stale and cross-language exclusion passed')
  await prisma.catalogEdition.deleteMany({ where: { type: 'game', itemId: { in: [...padding.map(({ id }) => id), duplicateGame.id] }, editedBy: user.id } })
  await prisma.gameTitle.deleteMany({ where: { slug: { startsWith: catalogInboundPrefix } } })
  await prisma.page.deleteMany({ where: { slug: { startsWith: catalogInboundPrefix } } })
  await prisma.catalogEdition.updateMany({ where: { type: 'title', itemId: { in: [film.id, unreleased.id] }, editedBy: user.id }, data: { liveBody: '', body: '' } })
  console.log('SEO inbound catalog: later batches, rendered body, relative link, draft, stale edition, external origin and inactive language passed')

  const translatedCatalogPrefix = `${seed}-catalog-language-matrix-`
  const matrixSlug = type => translatedCatalogPrefix + type
  const packageSlug = seed + '-matrix-plugin'
  const matrixTitle = type => ({ slug: matrixSlug(type), title: matrixSlug(type), ...live })
  const matrixText = (type, locale) => Array.from({ length: 130 }, (_, index) =>
    `${seed}${type}${locale.replaceAll('-', '')}term${index}`).join(' ')
  const matrixArtist = await prisma.musicArtist.create({ data: { slug: matrixSlug('artist'), name: matrixSlug('artist') } })
  try {
    const [software, title, album, track, business, prompt] = await Promise.all([
      prisma.softwareTitle.create({ data: matrixTitle('software') }),
      prisma.cinemaTitle.create({ data: matrixTitle('title') }),
      prisma.musicAlbum.create({ data: { ...matrixTitle('album'), artistId: matrixArtist.id } }),
      prisma.musicTrack.create({ data: { ...matrixTitle('track'), artistId: matrixArtist.id } }),
      prisma.businessProfile.create({ data: { slug: matrixSlug('business'), name: matrixSlug('business'), status: 'PUBLISHED',
        domain: `${matrixSlug('business')}.example.invalid`, website: `https://${matrixSlug('business')}.example.invalid` } }),
      prisma.promptTemplate.create({ data: { ...matrixTitle('prompt'), content: 'Write a synthetic draft about {{idea}}.' } }),
    ])
    const offer = await prisma.hostingProduct.create({ data: {
      slug: matrixSlug('hosting-plan'), name: matrixSlug('hosting-plan'), kind: 'CLOUD_SERVER',
      prices: { create: { currency: 'IRT', cycle: 'HOURLY', amountMinor: 1000n } },
    } })
    const repoPackage = await prisma.repoProduct.create({ data: {
      slug: packageSlug, name: matrixSlug('repository-package'), active: true, kind: 'PLUGIN',
      releases: { create: { version: '1.0.0', fileId: packageSlug + '.zip',
        size: 12, sha256: 'a'.repeat(64), published: true, storageState: 'READY' } },
    } })
    vendorEnabled = true
    const items = { software, game: studioGame, studio, title, person: known, album, track, artist: matrixArtist,
      product: publicProduct, thread: seen, business, prompt, 'hosting-plan': offer, 'repository-package': repoPackage }
    const refs = Object.entries(items).map(([type, { id }]) => ({ type, id }))
    const { ITEM_TYPES } = load('src/modules/content/domain/items.ts')
    assert.deepEqual(Object.keys(items).sort(), ITEM_TYPES.filter(type => type !== 'post').sort())
    const matrixCards = await catalogPublicationCards(refs)
    assert.deepEqual(refs.filter(({ type, id }) => !matrixCards.has(`${type}:${id}`)), [], 'every fixture has a public card')
    const cases = await Promise.all(refs.map(async ({ type, id }) => {
      const card = matrixCards.get(`${type}:${id}`)
      assert.equal(card?.access, 'PUBLIC', type)
      const page = await buildPage('catalog-language-matrix-' + type, 'PUBLISHED')
      return { type, id, page, hash: catalogDigest(card) }
    }))
    editions = [...translatedLocales]
    await prisma.catalogEdition.createMany({
      data: translatedLocales.flatMap(locale => cases.map(({ type, id, hash }) => ({
        type, itemId: id, locale, editedBy: user.id, publishedBy: user.id, publishedAt: live.publishedAt,
        sourceHash: hash, liveHash: hash, title: 'Unpublished catalog edit', summary: '', body: 'Draft text',
        liveTitle: matrixSlug(type), liveBody: `<p>${matrixText(type, locale)}</p>`,
      }))),
    })
    for (const locale of translatedLocales) {
      const expected = new Map()
      for (const { type, id, page } of cases) {
        const path = await editionBody(page, 'pages', locale, { body: savedBody(matrixText(type, locale)) })
        expected.set(path, `/${locale}/catalog/${type}/${id}`)
      }
      const report = await runSeoDuplicateBodyAudit(new URLSearchParams({ q: translatedCatalogPrefix, kind: 'page', lang: locale }))
      assert.equal(report.issues.length, refs.length, locale)
      for (const issue of report.issues) {
        assert.ok(expected.has(issue.path), issue.path)
        assert.equal(issue.code, 'body-duplicate', issue.path)
        assert.deepEqual(issue.targets, [expected.get(issue.path)], issue.path)
      }
    }
    console.log(`SEO translated catalog duplicates: ${refs.length} kinds and ${translatedLocales.length} languages passed`)
  } finally {
    editions = ['en', 'ar']
    vendorEnabled = false
    await prisma.catalogEdition.deleteMany({ where: { editedBy: user.id, liveTitle: { startsWith: translatedCatalogPrefix } } })
    await prisma.repoProduct.deleteMany({ where: { slug: packageSlug } })
    for (const model of [prisma.page, prisma.softwareTitle, prisma.cinemaTitle, prisma.musicTrack, prisma.musicAlbum, prisma.businessProfile, prisma.promptTemplate, prisma.hostingProduct]) {
      await model.deleteMany({ where: { slug: { startsWith: translatedCatalogPrefix } } })
    }
    await prisma.musicArtist.delete({ where: { id: matrixArtist.id } })
  }
  const translationHttpFetch = global.fetch
  const editionRequests = []
  try {
    const catalogPath = '/en/catalog/title/' + film.id
    const nativeFilmPath = '/cinema/' + film.slug
    const sharedTarget = `/games/${seed}-translated-link`
    const headerTarget = `/games/${seed}-chrome-link`
    const footerTarget = `/games/${seed}-footer-link`
    const protectedPath = '/admin/orders'
    global.fetch = async (url, init) => {
      assert.equal(init.credentials, 'omit')
      assert.equal(url.search, '')
      editionRequests.push(url.pathname)
      if (url.pathname === enSecond) return new Response('Temporary failure', { status: 503 })
      if ([sharedTarget, headerTarget, footerTarget].includes(url.pathname)) return new Response('', { status: 404 })
      if (url.pathname === nativeFilmPath) return new Response(`<nav><a href="${headerTarget}">Menu</a></nav><main><h1>${film.title}</h1><section><a href="${sharedTarget}">Published link</a></section></main>`,
        { headers: { 'content-type': 'text/html' } })
      assert.ok([enFirst, arabic, catalogPath].includes(url.pathname), url.pathname)
      return new Response(`<header><nav><a href="${headerTarget}">Header</a><a href="${protectedPath}">Private</a></nav></header><main><article><a href="${sharedTarget}">Published link</a></article></main><footer><a href="${footerTarget}">Footer</a><a href="${headerTarget}">Repeated</a></footer>`,
        { headers: { 'content-type': 'text/html' } })
    }
    const inspect = (lang, kind) => runSeoLinkAudit(new URLSearchParams({ lang, kind, q: seed }))
    const englishReport = await inspect('en', 'page')
    assert.deepEqual(englishReport.editionWindow, { next: null, unavailable: [enSecond], native: false })
    assert.deepEqual(englishReport.issues.map(({ path, target, status }) => [path, target, status]), [[enFirst, sharedTarget, 404]])
    assert.deepEqual((await inspect('ar', 'page')).issues.map(issue => issue.path), [arabic])
    assert.deepEqual((await inspect('en', 'title')).issues.map(issue => issue.path), [catalogPath])
    assert.equal((await inspect('fr', 'page')).localizedUnavailable, true)
    assert.deepEqual(new Set(editionRequests), new Set([enFirst, enSecond, arabic, catalogPath, sharedTarget]))
    editionRequests.length = 0
    const original = await runSeoLinkAudit(new URLSearchParams({ kind: 'title', http: '1', q: seed }))
    assert.equal(original.editionWindow.native, true)
    assert.deepEqual(original.issues.map(({ title, path, target, status }) => [title, path, target, status]),
      [[film.title, nativeFilmPath, sharedTarget, 404]])
    assert.ok(editionRequests.includes(nativeFilmPath))
    assert.ok(!editionRequests.includes('/cinema/' + unreleased.slug))
    editionRequests.length = 0
    const withNavigation = await runSeoLinkAudit(new URLSearchParams({ lang: 'en', kind: 'page', includeNavigation: '1' }))
    const targetsFor = (report, path) => report.issues.filter(issue => issue.path === path && issue.status === 404).map(issue => issue.target).sort()
    assert.deepEqual(targetsFor(withNavigation, enFirst), [sharedTarget, headerTarget, footerTarget].sort())
    assert.equal(editionRequests.filter(path => path === headerTarget).length, 1)
    assert.ok(!editionRequests.includes(protectedPath))
    editionRequests.length = 0
    const nativeWithNavigation = await runSeoLinkAudit(new URLSearchParams({ kind: 'title', http: '1', includeNavigation: '1', q: seed }))
    assert.deepEqual(targetsFor(nativeWithNavigation, nativeFilmPath), [sharedTarget, headerTarget].sort())
  } finally { global.fetch = translationHttpFetch }
  console.log('SEO translated links: published pages and catalog, navigation opt-in, protected destination and unavailable sources passed')
  const nativeLinkFetch = global.fetch
  const newFranchiseFixture = (suffix, status) => prisma.gameFranchise.create({ data: {
    slug: `${seed}-link-franchise-${suffix}`, title: suffix,
    games: { create: { slug: `${seed}-link-franchise-game-${suffix}`, title: suffix, ...live, status } },
  } })
  const franchiseSource = await newFranchiseFixture('public', 'PUBLISHED')
  const draftFranchiseSource = await newFranchiseFixture('draft', 'DRAFT')
  const moreCollections = []
  for (let index = 0; index < 6; index++) moreCollections.push(await collection('link-page-' + index, 'PUBLIC'))
  const inspected = []
  const missingCategory = deepTermPath.replace(/[^/]+$/, seed + '-missing-category')
  const tooDeep = missingCategory + '/over-depth'
  try {
    global.fetch = async (url, init) => {
      assert.equal(init.credentials, 'omit')
      inspected.push(url.pathname)
      if (url.pathname === missingCategory) return new Response('', { status: 404 })
      if (url.pathname === deepTermPath || url.pathname === '/studios') {
        return new Response(`<main><a href="${missingCategory}">Missing</a><a href="${tooDeep}">Unsupported depth</a></main>`,
          { headers: { 'content-type': 'text/html' } })
      }
      return new Response('<main><h1>Public source</h1></main>', { headers: { 'content-type': 'text/html' } })
    }
    const scan = (kind, sourceBefore = '') => runSeoLinkAudit(new URLSearchParams({ kind, http: '1', sourceBefore }))
    const taxonomyReport = await scan('taxonomy')
    assert.deepEqual(taxonomyReport.issues.map(({ path, target, status }) => [path, target, status]),
      [[deepTermPath, missingCategory, 404]])
    assert.ok(!inspected.includes(tooDeep))
    let listingsReport = await scan('directory')
    const listingIssues = [...listingsReport.issues]
    while (listingsReport.editionWindow.next !== null) {
      listingsReport = await scan('directory', String(listingsReport.editionWindow.next))
      listingIssues.push(...listingsReport.issues)
    }
    assert.deepEqual(listingIssues.map(({ path, target, status }) => [path, target, status]), [['/studios', missingCategory, 404]])
    assert.ok(inspected.includes('/collections'))
    let forumReport = await scan('forum-category')
    assert.ok(forumReport.editionWindow.native)
    while (forumReport.editionWindow.next !== null) {
      forumReport = await scan('forum-category', String(forumReport.editionWindow.next))
    }
    assert.ok(inspected.includes('/forum/c/' + open.slug))
    for (const board of [vip, club]) assert.ok(!inspected.includes('/forum/c/' + board.slug))
    inspected.length = 0
    const first = await scan('collection', String(shared.id - 1))
    assert.equal(first.editionWindow.next, moreCollections[3].id)
    assert.equal(first.inspected, 6)
    assert.deepEqual(inspected, [shared, editorial, ...moreCollections.slice(0, 4)].map(row => '/collections/' + row.id))
    inspected.length = 0
    const second = await scan('collection', String(first.editionWindow.next))
    assert.equal(second.editionWindow.next, null)
    assert.deepEqual(inspected, moreCollections.slice(4).map(row => '/collections/' + row.id))
    inspected.length = 0
    assert.ok((await scan('franchise', String(franchiseSource.id - 1))).editionWindow.native)
    assert.deepEqual(inspected, ['/games/franchise/' + franchiseSource.slug])
    assert.equal((await runSeoLinkAudit(new URLSearchParams({ kind: 'taxonomy', lang: 'en' }))).localizedUnavailable, true)
  } finally {
    global.fetch = nativeLinkFetch
    await prisma.userCollection.deleteMany({ where: { id: { in: moreCollections.map(row => row.id) } } })
    await prisma.gameTitle.deleteMany({ where: { franchiseId: { in: [franchiseSource.id, draftFranchiseSource.id] } } })
    await prisma.gameFranchise.deleteMany({ where: { id: { in: [franchiseSource.id, draftFranchiseSource.id] } } })
  }
  console.log('SEO directory links: deep categories, listings, forum privacy and collection and franchise ID windows passed')
  const { runEditionAudit } = load('src/modules/seo/server/edition-audit.ts')
  const auditEdition = (lang, section, page = '') => runEditionAudit(new URLSearchParams({ lang, section, page }))
  const en = await auditEdition('en', 'page')
  assert.deepEqual(en.markupSamples.find(sample => sample.path === enFirst), { section: 'page', path: enFirst, title: seed + ' en title', alternatePaths: {
    fa: '/p/' + source.slug, en: enFirst, ar: arabic, 'x-default': '/p/' + source.slug,
  } })
  assert.ok(en.markupSamples.some(sample => sample.path === enSecond))
  const fa = await auditEdition('fa', 'page')
  assert.equal(fa.locale, 'fa')
  assert.deepEqual(fa.markupSamples.find(sample => sample.path === '/p/' + originalOnly.slug), {
    section: 'page', path: '/p/' + originalOnly.slug, title: '', alternatePaths: null,
  })
  assert.ok(!fa.markupSamples.some(sample => sample.path === '/p/' + hiddenPage.slug))
  const faNext = await runEditionAudit(new URLSearchParams({ lang: 'fa', section: 'page', after: '1' }))
  assert.deepEqual(faNext.markupSamples, fa.markupSamples.slice(1))
  const threads = await auditEdition('fa', 'thread')
  assert.deepEqual(threads.markupSamples.map(sample => sample.path), ['/forum/t/' + seen.id])
  const publicSitemap = load('src/modules/site/server/pages/sitemap.ts').default
  const originalUrl = new URL('/p/' + originalOnly.slug, fa.publicOrigin).href
  assert.ok((await publicSitemap()).some(entry => entry.url === originalUrl && !Object.hasOwn(entry, 'section')))
  await prisma.siteForm.createMany({ data: [
    { slug: seed + '-form-open', published: true, settings: '{}' },
    { slug: seed + '-form-members', published: true, settings: '{"requireLogin":true}' },
    { slug: seed + '-form-payment', published: true, settings: '{"payment":{"enabled":true}}' },
    { slug: seed + '-form-draft', published: false, settings: '{}' },
  ].map(row => ({ ...row, title: seed })) })
  const formBodyPrefix = seed + '-form-body-'
  const formWords = Array.from({ length: 130 }, (_, index) => `f${seed.slice(-6)}word${index}`)
  const formEnglish = formWords.map(word => 'en' + word).join(' ')
  const nativeFormPage = await buildPage('form-body-native-page', 'PUBLISHED', `<p>${formWords.join(' ')}</p>`)
  const translatedFormPage = await editionBody(await buildPage('form-body-edition-page', 'PUBLISHED'), 'pages', 'en', { body: savedBody(formEnglish) })
  await prisma.siteForm.createMany({ data: Array.from({ length: 25 }, (_, index) => ({
    slug: formBodyPrefix + 'padding-' + index, title: 'Form body padding', published: true,
  })) })
  const formData = { title: formBodyPrefix + 'public', published: true, description: formWords.join(' '), settings: '{}' }
  const auditedForm = await prisma.siteForm.create({ data: { ...formData, slug: formBodyPrefix + 'public', fields: JSON.stringify([
    { id: 'secret', type: 'hidden', label: 'Hidden label', help: 'Hidden private help', value: 'Hidden value', options: [] },
  ]) } })
  const privateForm = await prisma.siteForm.create({ data: { ...formData, slug: formBodyPrefix + 'private', settings: '{"requireLogin":true}' } })
  const paidForm = await prisma.siteForm.create({ data: { ...formData, slug: formBodyPrefix + 'paid', settings: '{"payment":{"enabled":true}}' } })
  const staleForm = await prisma.siteForm.create({ data: { ...formData, description: 'Different native body', slug: formBodyPrefix + 'stale' } })
  await prisma.siteForm.create({ data: { ...formData, slug: formBodyPrefix + 'draft', published: false } })
  const { parseForm } = load('src/modules/forms/domain/forms.ts')
  const { formCopyHash } = load('src/modules/forms/server/localization.ts')
  const { formTranslationPrefix } = load('src/modules/forms/domain/localization.ts')
  const formKeys = [auditedForm, privateForm, paidForm, staleForm].map(row => formTranslationPrefix(row.id) + 'en')
  await prisma.setting.createMany({ data: [auditedForm, privateForm, paidForm, staleForm].map((row, index) => ({
    key: formKeys[index], value: JSON.stringify({ version: 1, draft: null, live: {
      source: row.id === staleForm.id ? 'stale' : formCopyHash(parseForm(row)), values: { description: formEnglish }, publishedAt: live.publishedAt.toISOString(),
    } }),
  })) })
  const formFilter = new URLSearchParams({ q: formBodyPrefix, kind: 'form', lang: 'fa' })
  let formReport = await runSeoDuplicateBodyAudit(formFilter)
  assert.ok(formReport.editionWindow.next)
  assert.ok(!formReport.issues.some(finding => finding.path === '/forms/' + auditedForm.slug))
  while (formReport.editionWindow.next && !formReport.issues.some(finding => finding.path === '/forms/' + auditedForm.slug)) {
    formFilter.set('sourceBefore', String(formReport.editionWindow.next))
    formReport = await runSeoDuplicateBodyAudit(formFilter)
  }
  assert.deepEqual(formReport.issues.map(({ path, code, targets }) => [path, code, targets]), [
    ['/forms/' + auditedForm.slug, 'body-duplicate', ['/p/' + nativeFormPage.slug]],
  ])
  formFilter.set('lang', 'en')
  formFilter.set('sourceBefore', String(auditedForm.id - 1))
  const englishForms = await runSeoDuplicateBodyAudit(formFilter)
  assert.deepEqual(englishForms.issues.map(({ path, code, targets }) => [path, code, targets]), [
    ['/en/forms/' + auditedForm.slug, 'body-duplicate', [translatedFormPage]],
  ])
  formFilter.set('kind', 'page')
  formFilter.delete('sourceBefore')
  const pageForms = await runSeoDuplicateBodyAudit(formFilter)
  assert.deepEqual(pageForms.issues.find(finding => finding.path === translatedFormPage && finding.code === 'body-duplicate')?.targets, ['/en/forms/' + auditedForm.slug])
  disabledModules.add('forms')
  try {
    formFilter.set('kind', 'form')
    assert.deepEqual((await runSeoDuplicateBodyAudit(formFilter)).issues, [])
  } finally { disabledModules.delete('forms') }
  await prisma.setting.deleteMany({ where: { key: { in: formKeys } } })
  await prisma.siteForm.deleteMany({ where: { slug: { startsWith: formBodyPrefix } } })
  await prisma.page.deleteMany({ where: { slug: { startsWith: formBodyPrefix } } })
  console.log('SEO public forms: older windows, original and translated body matches, hidden, private, paid, stale and disabled exclusions passed')
  const closedSeller = await prisma.seller.create({ data: {
    userId: user.id, slug: seed + '-seller', shopName: seed, status: 'SUSPENDED',
  } })
  await prisma.businessProfile.createMany({ data: [
    { slug: seed + '-business-open', status: 'PUBLISHED', domain: seed + '.example.invalid', website: 'https://' + seed + '.example.invalid' },
    { slug: seed + '-business-draft', status: 'DRAFT', domain: seed + '-draft.example.invalid', website: 'https://' + seed + '-draft.example.invalid' },
    { slug: seed + '-business-closed-seller', status: 'PUBLISHED', kind: 'SELLER', sellerId: closedSeller.id },
  ].map(row => ({ ...row, name: seed })) })
  const formPath = '/forms/' + seed + '-form-open'
  const businessPath = '/businesses/' + seed + '-business-open'
  for (const [section, expected] of [['form', formPath], ['business', businessPath]]) {
    const report = await auditEdition('fa', section)
    assert.deepEqual(report.markupSamples.filter(sample => sample.path.includes(seed)).map(sample => sample.path), [expected])
  }
  const indexed = (await publicSitemap()).map(entry => new URL(entry.url).pathname)
  assert.deepEqual(indexed.filter(value => value.includes(seed + '-form-')), [formPath])
  assert.deepEqual(indexed.filter(value => value.includes(seed + '-business-')), [businessPath])
  disabledModules.add('forms')
  disabledModules.add('reviews')
  try {
    for (const section of ['form', 'business']) assert.deepEqual((await auditEdition('fa', section)).markupSamples, [])
  } finally {
    disabledModules.clear()
  }
  const current = en.findings.filter(item => item.path.includes(seed))
  assert.deepEqual([...new Set(current.map(item => item.path))].sort(), [enFirst, enSecond].sort())
  for (const localized of [enFirst, enSecond]) {
    assert.deepEqual(current.filter(item => item.path === localized).map(item => item.code).sort(), ['description-missing', 'title-duplicate'])
  }
  assert.equal((await auditEdition('ar', 'page')).findings.find(item => item.path.includes(seed)).path, arabic)
  const cinema = await auditEdition('en', 'title')
  assert.ok(cinema.findings.some(item => item.path === '/en/catalog/title/' + film.id && item.code === 'description-short'))
  assert.ok(!cinema.findings.some(item => item.path === '/en/catalog/title/' + unreleased.id))
  assert.equal(await auditEdition('fr', 'page'), null)
  assert.equal(await auditEdition('en', 'not-a-section'), null)
  const { sampleDocumentSitemapRows } = load('src/modules/content/server/translations/public.ts')
  const firstBatch = await sampleDocumentSitemapRows('en', 'pages', 1)
  assert.equal(firstBatch.entries[0].path, enFirst)
  assert.ok(firstBatch.next > 0)
  const secondBatch = await sampleDocumentSitemapRows('en', 'pages', 1, firstBatch.next)
  assert.equal(secondBatch.entries[0].path, enSecond)
  const progressed = await runEditionAudit(new URLSearchParams({ lang: 'en', section: 'page', after: String(firstBatch.next) }))
  assert.equal(progressed.markupSamples[0].path, enSecond)
  assert.ok(!progressed.findings.some(item => item.path === enFirst))
  assert.ok(progressed.findings.some(item => item.path === enSecond))
  assert.equal(await runEditionAudit(new URLSearchParams({ lang: 'en', after: '1' })), null)
  assert.equal(await runEditionAudit(new URLSearchParams({ lang: 'en', section: 'page', after: '2147483648' })), null)
  const { NextRequest } = require('next/server')
  const adminSeo = load('src/modules/seo/server/http/admin.ts')
  const request = new NextRequest('http://localhost/admin/seo?view=editions&lang=ar&section=page')
  assert.equal((await adminSeo.GET(request)).status, 403)
  seoPermission = true
  const response = await adminSeo.GET(request)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const privateReport = (await response.json()).report
  assert.equal(privateReport.locale, 'ar')
  assert.equal(privateReport.markupSamples[0].path, arabic)

  const { runScheduledMarkup, latestScheduledMarkup } = load('src/modules/seo/server/scheduled-markup.ts')
  const fixtures = []
  const { isCanonicalListingPath } = load('src/modules/seo/domain/edition-audit.ts')
  const originalFetch = global.fetch
  const appOrigin = process.env.INTERNAL_APP_ORIGIN
  try {
    assert.equal(await runScheduledMarkup(), null)
    assert.equal(await latestScheduledMarkup(), null)
    scheduledMarkupEnabled = true
    process.env.INTERNAL_APP_ORIGIN = 'http://127.0.0.1:4401'
    const formerEnglish = enFirst + '-old'
    const formerArabic = arabic + '-old'
    for (const [locale, path] of [['en', formerEnglish], ['ar', formerArabic]]) {
      const { id } = await prisma.contentTranslation.findFirstOrThrow({ where: { pageId: source.id, locale } })
      await prisma.contentTranslationPath.create({ data: { kind: 'pages', locale, slug: path.split('/').at(-1), translationId: id } })
    }
    global.fetch = async (url, init) => {
      assert.equal(url.origin, process.env.INTERNAL_APP_ORIGIN)
      assert.equal(init.credentials, 'omit')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.headers.cookie, undefined)
      assert.ok(!url.pathname.includes('/admin') && (!url.search || [cinemaTab, musicTab].includes(url.pathname + url.search) || isCanonicalListingPath(url.pathname + url.search)))
      fixtures.push(url.pathname + url.search)
      if (url.pathname === formerEnglish) return new Response(null, { status: 308, headers: { location: enFirst } })
      if (url.pathname === formerArabic) return new Response(null, { status: 308, headers: { location: 'https://other.invalid' + arabic } })
      return new Response('<html><head></head><body>synthetic only</body></html>', { headers: { 'Content-Type': 'text/html' } })
    }
    const reports = (await Promise.all([runScheduledMarkup(), runScheduledMarkup()])).filter(Boolean)
    assert.equal(reports.length, 1)
    assert.equal(fixtures.length, reports[0].rows.length)
    assert.ok(reports[0].rows.some(row => row.section === 'form' && row.path === formPath && row.issues > 0))
    assert.ok(reports[0].rows.some(row => row.section === 'business' && row.path === businessPath && row.issues > 0))
    assert.deepEqual(await latestScheduledMarkup(), reports[0])
    assert.equal(await runScheduledMarkup(), null)
    assert.equal(fixtures.length, reports[0].rows.length)
    const summary = await adminSeo.GET(new NextRequest('https://site.invalid/api/admin/seo'))
    assert.equal(summary.status, 200)
    assert.equal(summary.headers.get('cache-control'), 'private, no-store')
    const markupSummary = await summary.json()
    assert.deepEqual(markupSummary.scheduledMarkup, reports[0])
    assert.equal(reports[0].translatedLocale, 'en')
    assert.ok(reports[0].rows.some(row => row.path === enFirst))
    assert.deepEqual(reports[0].rows.find(row => row.path === formerEnglish), { path: formerEnglish, section: 'page', issues: 0 })
    const paired = '/p/' + source.slug
    assert.equal(fixtures.filter(path => path === paired).length, 1)
    // Both hreflang values and x-default are missing from the synthetic original HTML.
    assert.ok(reports[0].rows.find(row => row.path === paired && row.section === 'page')?.issues >= 5)
    const firstHistory = markupSummary.scheduledMarkupHistory
    assert.ok(firstHistory.en.rows.some(row => row.path === enFirst))
    assert.ok(firstHistory.fa.rows.some(row => row.path === '/' && row.section === 'site-index'))
    assert.ok(firstHistory.en.rows.some(row => row.path === '/en' && row.section === 'site-index'))
    assert.ok(firstHistory.fa.rows.every(row => row.path !== '/en' && !row.path.startsWith('/en/')))
    const reportKey = 'seo.markup.report.v1.' + seed
    const expire = () => prisma.setting.update({ where: { key: 'lease.seo.markup.report.' + seed }, data: { value: '1970-01-01T00:00:00.000Z' } })
    const tick = async days => {
      await expire()
      return runScheduledMarkup(new Date(Date.parse(reports[0].startedAt) + days * 86_400_000))
    }
    const stored = async () => JSON.parse((await prisma.setting.findUniqueOrThrow({ where: { key: reportKey } })).value)
    const arRun = await tick(7)
    assert.equal(arRun.translatedLocale, 'ar')
    assert.deepEqual(arRun.rows.find(row => row.path === formerArabic), { path: formerArabic, section: 'page', issues: 1 })
    assert.ok(arRun.rows.some(row => row.path === arabic))
    const nextEn = await tick(14)
    assert.equal(nextEn.translatedLocale, 'en')
    assert.ok(nextEn.rows.some(row => row.path === enSecond))
    assert.ok(nextEn.rows.find(row => row.path === '/p/' + linked.slug && row.section === 'page')?.issues >= 5)
    assert.ok(!nextEn.rows.some(row => row.path === enFirst))
    const languageSummary = await adminSeo.GET(new NextRequest('https://site.invalid/api/admin/seo'))
    const history = (await languageSummary.json()).scheduledMarkupHistory
    assert.equal(history.en.startedAt, nextEn.startedAt)
    assert.equal(history.ar.startedAt, arRun.startedAt)
    assert.equal(history.fa.startedAt, nextEn.startedAt)
    assert.ok(history.en.rows.some(row => row.path === enSecond))
    assert.ok(history.en.rows.every(row => row.path === '/en' || row.path.startsWith('/en/')))
    assert.ok(history.ar.rows.some(row => row.path === arabic))
    assert.ok(history.ar.rows.every(row => row.path === '/ar' || row.path.startsWith('/ar/')))

    await prisma.page.createMany({ data: Array.from({ length: 104 }, (_, index) => ({
      slug: `${seed}-rotation-${String(index).padStart(3, '0')}`, title: seed, status: 'PUBLISHED',
    })) })
    const rotationPages = await prisma.page.findMany({ where: { slug: { startsWith: `${seed}-rotation-` } }, orderBy: { id: 'asc' } })
    for (const page of rotationPages) await publish(page, 'en', 'live')
    const firstHundred = await sampleDocumentSitemapRows('en', 'pages', 100)
    assert.ok(firstHundred.next > 0)
    const nextVisible = (await sampleDocumentSitemapRows('en', 'pages', 1, firstHundred.next)).entries[0].path
    const prior = await stored()
    prior.progress.translations.en.page = firstHundred.next
    await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(prior) } })
    assert.equal((await tick(17)).translatedLocale, 'ar')
    const later = await tick(31)
    assert.equal(later.translatedLocale, 'en')
    assert.ok(later.rows.some(row => row.path === nextVisible))
    assert.ok(!firstHundred.entries.some(entry => entry.path === nextVisible))
    const advanced = await stored()
    const last = await prisma.contentTranslation.findFirstOrThrow({ where: { locale: 'en', pageId: rotationPages.at(-1).id } })
    advanced.progress.translations.en.page = last.id
    await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(advanced) } })
    assert.equal((await tick(33)).translatedLocale, 'ar')
    const wrapped = await tick(34)
    assert.equal(wrapped.translatedLocale, 'en')
    assert.ok(wrapped.rows.some(row => row.path === enFirst))
    assert.deepEqual(await latestScheduledMarkup(), wrapped)
    assert.ok(!Object.hasOwn(wrapped, 'progress'))
    await prisma.page.deleteMany({ where: { slug: { startsWith: `${seed}-rotation-` } } })

    const gamePrefix = `${seed}-markup-rotation-`
    await prisma.gameTitle.createMany({ data: Array.from({ length: 5000 }, (_, index) => ({
      ...live, slug: gamePrefix + index, title: 'Markup rotation ' + index,
    })) })
    const oldest = await prisma.gameTitle.create({ data: {
      ...live, slug: gamePrefix + 'oldest', title: 'Old markup rotation', publishedAt: new Date('2020-01-01T00:00:00Z'),
    } })
    try {
      const { originalMarkupPaths } = load('src/modules/seo/server/edition-audit.ts')
      const outsideSitemap = '/games/' + oldest.slug
      assert.equal((await originalMarkupPaths('game')).bySection.get('game').has(outsideSitemap), false)
      const { originalLinkSourceWindow } = load('src/modules/seo/server/edition-audit.ts')
      const olderGame = await prisma.gameTitle.findFirstOrThrow({ where: { slug: gamePrefix + '4999' } })
      const firstWindow = await originalLinkSourceWindow('game', olderGame.id - 1, 1)
      assert.deepEqual(firstWindow, { entries: [{ path: '/games/' + olderGame.slug, title: '' }], next: olderGame.id })
      assert.deepEqual(await originalLinkSourceWindow('game', firstWindow.next, 1),
        { entries: [{ path: outsideSitemap, title: '' }], next: null })
      const saved = await stored()
      saved.progress.originalIds.game = oldest.id - 1
      await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(saved) } })
      const beyondSitemap = await tick(35)
      assert.ok(beyondSitemap.rows.some(row => row.section === 'game' && row.path === outsideSitemap && row.issues > 0))
      assert.equal((await stored()).progress.originalIds.game, oldest.id)
      const afterWrap = await tick(36)
      assert.ok(afterWrap.rows.some(row => row.section === 'game' && row.path !== outsideSitemap))
      assert.ok((await stored()).progress.originalIds.game < oldest.id)
    } finally {
      await prisma.gameTitle.deleteMany({ where: { slug: { startsWith: gamePrefix } } })
    }
    console.log('SEO scheduled source coverage: scanned an original outside the 5,000-URL sitemap window and wrapped the persisted cursor')

    const formPrefix = seed + '-markup-form-'
    const businessPrefix = seed + '-markup-business-'
    try {
      await prisma.siteForm.createMany({ data: Array.from({ length: 5000 }, (_, index) => ({
        slug: formPrefix + index, title: seed, published: true,
      })) })
      const firstPrivate = await prisma.siteForm.create({ data: { slug: formPrefix + 'private-first', title: seed,
        published: true, settings: '{"requireLogin":true}' } })
      await prisma.siteForm.createMany({ data: Array.from({ length: 250 }, (_, index) => ({
        slug: formPrefix + 'private-' + index, title: seed, published: true, settings: '{"requireLogin":true}',
      })) })
      const laterForm = await prisma.siteForm.create({ data: { slug: formPrefix + 'later', title: seed, published: true } })
      const businessData = (suffix, status = 'PUBLISHED') => ({ slug: businessPrefix + suffix, name: seed, status,
        domain: `${businessPrefix}${suffix}.example.invalid`, website: `https://${businessPrefix}${suffix}.example.invalid` })
      await prisma.businessProfile.createMany({ data: Array.from({ length: 5000 }, (_, index) => businessData(index)) })
      const draftBusiness = await prisma.businessProfile.create({ data: businessData('draft', 'DRAFT') })
      const laterBusiness = await prisma.businessProfile.create({ data: businessData('later') })
      const { originalMarkupPaths } = load('src/modules/seo/server/edition-audit.ts')
      const paths = { form: '/forms/' + laterForm.slug, business: '/businesses/' + laterBusiness.slug }
      for (const [section, path] of Object.entries(paths)) {
        assert.ok(!(await originalMarkupPaths(section)).bySection.get(section).has(path))
      }
      const { originalLinkSourceWindow } = load('src/modules/seo/server/edition-audit.ts')
      assert.deepEqual(await originalLinkSourceWindow('form', firstPrivate.id - 1, 6),
        { entries: [{ path: paths.form, title: '' }], next: null })
      assert.deepEqual(await originalLinkSourceWindow('business', draftBusiness.id - 1, 6),
        { entries: [{ path: paths.business, title: '' }], next: null })
      const saved = await stored()
      saved.progress.originalIds.form = firstPrivate.id - 1
      saved.progress.originalIds.business = draftBusiness.id - 1
      await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(saved) } })
      const beyond = await tick(37)
      for (const [section, path] of Object.entries(paths)) assert.ok(beyond.rows.some(row => row.section === section && row.path === path && row.issues > 0))
      const advanced = (await stored()).progress.originalIds
      assert.equal(advanced.form, laterForm.id)
      assert.equal(advanced.business, laterBusiness.id)
      const wrapped = await tick(38)
      assert.ok(wrapped.rows.some(row => row.section === 'form' && row.path === formPath))
      assert.ok(wrapped.rows.some(row => row.section === 'business' && row.path === businessPath))
      disabledModules.add('forms')
      disabledModules.add('reviews')
      try {
        const disabled = await tick(39)
        assert.ok(disabled.rows.every(row => row.section !== 'form' && row.section !== 'business'))
      } finally {
        disabledModules.delete('forms')
        disabledModules.delete('reviews')
      }
    } finally {
      await prisma.siteForm.deleteMany({ where: { slug: { startsWith: formPrefix } } })
      await prisma.businessProfile.deleteMany({ where: { slug: { startsWith: businessPrefix } } })
    }
    console.log('SEO scheduled directories: scanned forms and businesses beyond the sitemap limit, skipped private forms and drafts, and wrapped')

    const profilePrefix = seed + '-markup-profile-'
    try {
      await prisma.musicArtist.createMany({ data: Array.from({ length: 2000 }, (_, index) => ({
        slug: profilePrefix + 'artist-' + index, name: profilePrefix + index,
      })) })
      await prisma.cinemaPerson.createMany({ data: Array.from({ length: 5000 }, (_, index) => ({
        name: profilePrefix + index, normalizedName: profilePrefix + index,
      })) })
      const people = await prisma.cinemaPerson.findMany({ where: { normalizedName: { startsWith: profilePrefix } }, select: { id: true }, orderBy: { id: 'asc' } })
      await prisma.cinemaCredit.createMany({ data: people.map(row => ({ titleId: film.id, personId: row.id, role: 'CAST' })) })
      await prisma.celebrity.createMany({ data: people.map(row => ({ slug: profilePrefix + row.id, name: profilePrefix, cinemaPersonId: row.id })) })
      const makeArtist = (suffix, data = {}) => prisma.musicArtist.create({ data: { slug: profilePrefix + suffix, name: profilePrefix + suffix, ...data } })
      const makePerson = (suffix, data = {}) => prisma.cinemaPerson.create({ data: { name: profilePrefix + suffix, normalizedName: profilePrefix + suffix, ...data } })
      const anchor = await makeArtist('artist-anchor')
      const aliasArtist = await makeArtist('artist-alias', { mergedIntoId: anchor.id })
      const redirectArtist = await makeArtist('artist-redirect')
      const laterArtist = await makeArtist('artist-later')
      const personAnchor = await makePerson('person-anchor')
      const aliasPerson = await makePerson('person-alias', { mergedIntoId: personAnchor.id })
      const privatePerson = await makePerson('person-private')
      const redirectPerson = await makePerson('person-redirect')
      const laterPerson = await makePerson('person-later')
      await prisma.cinemaCredit.createMany({ data: [personAnchor, aliasPerson, redirectPerson, laterPerson].map(row => ({ titleId: film.id, personId: row.id, role: 'DIRECTOR' })) })
      await prisma.cinemaCredit.create({ data: { titleId: unreleased.id, personId: privatePerson.id, role: 'CAST' } })
      const privateCelebrity = await prisma.celebrity.create({ data: { slug: profilePrefix + 'private', name: profilePrefix, cinemaPersonId: privatePerson.id } })
      const laterCelebrity = await prisma.celebrity.create({ data: {
        slug: profilePrefix + 'later', name: profilePrefix, cinemaPersonId: redirectPerson.id, musicArtistId: redirectArtist.id,
      } })
      const { originalMarkupPaths } = load('src/modules/seo/server/edition-audit.ts')
      const sitemap = (await originalMarkupPaths()).bySection
      const paths = {
        artist: '/music/artist/' + laterArtist.slug, person: '/cinema/people/' + laterPerson.id,
        celebrity: '/celebrities/' + laterCelebrity.slug,
      }
      assert.ok(Object.entries(paths).some(([kind, value]) => !sitemap.get(kind === 'celebrity' ? 'person' : kind)?.has(value)),
        'The late fixtures must exceed the exported sitemap window')
      const state = await stored()
      state.progress.originalIds.artist = aliasArtist.id - 1
      state.progress.originalIds.person = aliasPerson.id - 1
      state.progress.originalCelebrityId = privateCelebrity.id - 1
      await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(state) } })
      const report = await tick(40)
      for (const [kind, value] of Object.entries(paths)) {
        assert.ok(report.rows.some(row => row.section === (kind === 'celebrity' ? 'person' : kind) && row.path === value && row.issues > 0), value)
      }
      for (const path of ['/music/artist/' + redirectArtist.slug, '/cinema/people/' + redirectPerson.id,
        '/music/artist/' + aliasArtist.slug, '/cinema/people/' + aliasPerson.id, '/celebrities/' + privateCelebrity.slug]) {
        assert.ok(!report.rows.some(row => row.path === path), path)
      }
      const advanced = (await stored()).progress
      assert.equal(advanced.originalIds.artist, laterArtist.id)
      assert.equal(advanced.originalIds.person, laterPerson.id)
      assert.equal(advanced.originalCelebrityId, laterCelebrity.id)
      await tick(41)
      const wrapped = (await stored()).progress
      assert.ok(wrapped.originalIds.artist < laterArtist.id)
      assert.ok(wrapped.originalIds.person < laterPerson.id)
      assert.ok(wrapped.originalCelebrityId < laterCelebrity.id)
      disabledModules.add('music')
      disabledModules.add('cinema')
      try {
        const disabled = await tick(42)
        assert.ok(disabled.rows.every(row => row.section !== 'artist' && row.section !== 'person'))
      } finally {
        disabledModules.delete('music')
        disabledModules.delete('cinema')
      }
      // The independent person/celebrity sequences may share an ID at a page boundary.
      const maxima = await Promise.all([prisma.cinemaPerson.aggregate({ _max: { id: true } }), prisma.celebrity.aggregate({ _max: { id: true } })])
      const tieId = Math.max(...maxima.map(result => result._max.id ?? 0)) + 1
      const tiedPerson = await makePerson('person-tie', { id: tieId })
      const linkedPerson = await makePerson('person-tie-redirect', { id: tieId + 1 })
      const nextPerson = await makePerson('person-after-tie', { id: tieId + 2 })
      await prisma.cinemaCredit.createMany({ data: [tiedPerson, linkedPerson, nextPerson].map(row => ({ titleId: film.id, personId: row.id, role: 'CAST' })) })
      const tiedCelebrity = await prisma.celebrity.create({ data: { id: tieId, slug: profilePrefix + 'tie', name: profilePrefix, cinemaPersonId: linkedPerson.id } })
      const { originalLinkSourceWindow } = load('src/modules/seo/server/edition-audit.ts')
      const firstProfileWindow = await originalLinkSourceWindow('person', tieId - 1, 1)
      assert.equal(firstProfileWindow.next, tieId)
      assert.deepEqual(firstProfileWindow.entries.map(row => row.path).sort(), [
        '/celebrities/' + tiedCelebrity.slug, '/cinema/people/' + tiedPerson.id,
      ].sort())
      assert.deepEqual(await originalLinkSourceWindow('person', tieId, 1), {
        entries: [{ path: '/cinema/people/' + nextPerson.id, title: '' }], next: null,
      })
    } finally {
      await prisma.celebrity.deleteMany({ where: { slug: { startsWith: profilePrefix } } })
      await prisma.musicArtist.deleteMany({ where: { slug: { startsWith: profilePrefix }, mergedIntoId: { not: null } } })
      await prisma.cinemaPerson.deleteMany({ where: { normalizedName: { startsWith: profilePrefix }, mergedIntoId: { not: null } } })
      await prisma.musicArtist.deleteMany({ where: { slug: { startsWith: profilePrefix } } })
      await prisma.cinemaPerson.deleteMany({ where: { normalizedName: { startsWith: profilePrefix } } })
    }
    console.log('SEO scheduled profiles: independent cursors covered standalone artists, cinema people and canonical celebrities, excluding redirects and drafts')

    const { translatedLocales } = load('src/i18n/publication-languages.ts')
    editions = [...translatedLocales]
    const cyclePage = await buildPage('all-language-markup-history', 'PUBLISHED')
    const publishedPaths = new Map()
    try {
      for (const locale of editions) publishedPaths.set(locale, await publish(cyclePage, locale, 'live'))
      const state = await stored()
      state.progress.translations = Object.fromEntries((await prisma.contentTranslation.findMany({
        where: { pageId: cyclePage.id }, select: { locale: true, id: true },
      })).map(row => [row.locale, { page: row.id - 1 }]))
      await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(state) } })

      const visited = new Map()
      for (let day = 43; day < 43 + editions.length; day++) {
        const report = await tick(day)
        assert.ok(report.translatedLocale && !visited.has(report.translatedLocale))
        assert.ok(report.rows.some(row => row.section === 'page' && row.path === publishedPaths.get(report.translatedLocale)))
        visited.set(report.translatedLocale, report.startedAt)
      }
      assert.deepEqual(new Set(visited.keys()), new Set(editions))
      const allLanguages = await adminSeo.GET(new NextRequest('https://site.invalid/api/admin/seo'))
      const snapshots = (await allLanguages.json()).scheduledMarkupHistory
      assert.deepEqual(new Set(Object.keys(snapshots)), new Set(['fa', ...editions]))
      for (const [locale, startedAt] of visited) {
        assert.equal(snapshots[locale].startedAt, startedAt)
        assert.ok(snapshots[locale].rows.some(row => row.path === publishedPaths.get(locale)))
        assert.ok(snapshots[locale].rows.some(row => row.path === `/${locale}` && row.section === 'site-index'))
        assert.ok(snapshots[locale].rows.every(row => row.path === `/${locale}` || row.path.startsWith(`/${locale}/`)))
      }
      assert.equal(snapshots.fa.startedAt, [...visited.values()].at(-1))
    } finally {
      editions = ['en', 'ar']
      await prisma.page.delete({ where: { id: cyclePage.id } })
    }
    console.log('SEO scheduled language history: 25 consecutive locale rotations preserve each latest report and the original')

    const collectionOwner = await prisma.user.findFirstOrThrow({ where: { email: `${seed}@example.invalid` }, select: { id: true } })
    const newCollection = (suffix, visibility, populated = true) => prisma.userCollection.create({ data: {
      ownerId: collectionOwner.id, title: `${seed} scheduled ${suffix}`, visibility,
      ...(populated && { items: { create: { itemType: 'title', itemId: film.id, position: 1 } } }),
    } })
    const cursorBefore = (await prisma.userCollection.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? 0
    const privateList = await newCollection('private', 'PRIVATE')
    const linkOnly = await newCollection('unlisted', 'UNLISTED')
    const emptyList = await newCollection('empty', 'PUBLIC', false)
    const publicList = await newCollection('public', 'PUBLIC')
    const editorList = await newCollection('editorial', 'EDITORIAL')
    const state = await stored()
    state.progress.originalIds.collection = cursorBefore
    await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(state) } })
    const probesBefore = fixtures.length
    for (const [offset, list] of [publicList, editorList].entries()) {
      const report = await tick(70 + offset)
      const path = `/collections/${list.id}`
      assert.deepEqual(report.rows.filter(row => row.section === 'collection').map(row => row.path), [path])
      assert.ok(report.rows.some(row => row.section === 'collection' && row.issues > 0), 'missing fixture markup is reported')
      assert.equal((await stored()).progress.originalIds.collection, list.id)
      assert.ok((await latestScheduledMarkup()).rows.some(row => row.path === path && row.section === 'collection'))
    }
    await tick(72)
    assert.ok((await stored()).progress.originalIds.collection < publicList.id, 'restart-safe rotation wraps to an earlier collection')
    assert.ok([privateList, linkOnly, emptyList].every(list => !fixtures.slice(probesBefore).includes(`/collections/${list.id}`)))
    console.log('SEO collection rotation: public and editorial, private and empty exclusion, persisted cursor and wrap passed')

    const newFranchise = (suffix, status) => prisma.gameFranchise.create({ data: {
      slug: `${seed}-franchise-${suffix}`, title: suffix,
      games: { create: { slug: `${seed}-franchise-game-${suffix}`, title: suffix, ...live, status } },
    } })
    const firstFranchise = await newFranchise('first', 'PUBLISHED')
    const draftFranchise = await newFranchise('draft', 'DRAFT')
    const lastFranchise = await newFranchise('last', 'PUBLISHED')
    const nativeState = await stored()
    nativeState.progress.originals.taxonomy = deepTermPath.slice(0, deepTermPath.lastIndexOf('/'))
    nativeState.progress.originals['forum-category'] = `/forum/c/${seed}-o`
    nativeState.progress.originalIds.franchise = firstFranchise.id - 1
    await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(nativeState) } })
    const nativeFirst = await tick(73)
    assert.ok(nativeFirst.rows.some(row => row.section === 'taxonomy' && row.path === deepTermPath))
    assert.ok(nativeFirst.rows.some(row => row.section === 'forum-category' && row.path === `/forum/c/${open.slug}`))
    assert.equal((await stored()).progress.originals.taxonomy, deepTermPath)
    assert.equal((await stored()).progress.originals['forum-category'], `/forum/c/${open.slug}`)
    assert.equal((await stored()).progress.originalIds.franchise, firstFranchise.id)
    const nativeSecond = await tick(74)
    assert.ok(nativeSecond.rows.some(row => row.section === 'franchise' && row.path === '/games/franchise/' + lastFranchise.slug))
    assert.equal((await stored()).progress.originalIds.franchise, lastFranchise.id)
    const nativeThird = await tick(75)
    assert.ok(nativeThird.rows.some(row => row.section === 'franchise'))
    assert.ok((await stored()).progress.originalIds.franchise <= firstFranchise.id)
    assert.ok([nativeFirst, nativeSecond, nativeThird].every(report => report.rows.every(row =>
      ![`/forum/c/${vip.slug}`, `/forum/c/${club.slug}`, '/games/franchise/' + draftFranchise.slug].includes(row.path))))
    console.log('SEO native directory rotation: deep taxonomy, public forum, eligible franchises and cursor wrap passed')

    const language = await prisma.taxonomyTerm.create({ data: {
      taxonomy: 'music-language', slug: `${seed}-directory-language`, name: 'Directory language', count: 1,
    } })
    let directoryTick = 76
    try {
      const { publicSitemapSources } = load('src/modules/site/server/pages/sitemap.ts')
      const seededBadges = ['anniversary', 'autobiographer', 'basic', 'first-like', 'first-reply', 'first-topic',
        'good-post', 'great-post', 'leader', 'member', 'nice-post', 'regular', 'solved', 'solver', 'welcome']
      const expectedDirectories = ['/collections', ...seededBadges.map(slug => '/forum/badges/' + slug),
        '/forum/g/' + group.slug, '/forum/g/staff', '/forum/g/vip', '/music/language', '/studios']
      const { sources } = await publicSitemapSources()
      assert.deepEqual(sources.filter(row => row.section === 'directory')
        .map(row => new URL(row.url).pathname).sort(), expectedDirectories)
      const directoryState = await stored()
      delete directoryState.progress.originals.directory
      await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(directoryState) } })
      for (let offset = 0; offset <= expectedDirectories.length; offset++) {
        const path = expectedDirectories[offset % expectedDirectories.length]
        const report = await tick(directoryTick++)
        assert.deepEqual(report.rows.filter(row => row.section === 'directory').map(row => row.path), [path])
        assert.equal((await stored()).progress.originals.directory, path)
      }
      console.log('SEO public directories: collections, forum groups and badges, music languages, studios and cursor wrap passed')
    } finally {
      await prisma.taxonomyTerm.delete({ where: { id: language.id } })
    }
    const { publicSitemapSources } = load('src/modules/site/server/pages/sitemap.ts')
    const expectedMediaHomes = ['/cinema', '/games', '/music', '/software']
    const mediaSources = async () => (await publicSitemapSources()).sources.filter(row => row.section === 'media-home')
      .map(row => new URL(row.url).pathname).sort()
    assert.deepEqual(await mediaSources(), expectedMediaHomes, 'the production sitemap classifies all four media landing pages')
    const mediaState = await stored()
    delete mediaState.progress.originals['media-home']
    await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(mediaState) } })
    for (let offset = 0; offset <= expectedMediaHomes.length; offset++) {
      const path = expectedMediaHomes[offset % expectedMediaHomes.length]
      const mediaRun = await tick(directoryTick++)
      const match = mediaRun.rows.filter(row => row.section === 'media-home')
      assert.equal(match.length, 1)
      assert.equal(match[0].path, path)
      assert.ok(match[0].issues > 0, 'rendered pages without markup must produce a finding')
      assert.equal((await stored()).progress.originals['media-home'], path)
    }
    disabledModules.add('music')
    try {
      assert.deepEqual(await mediaSources(), expectedMediaHomes.filter(path => path !== '/music'))
      const state = await stored()
      state.progress.originals['media-home'] = '/games'
      await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(state) } })
      const report = await tick(directoryTick++)
      assert.deepEqual(report.rows.filter(row => row.section === 'media-home').map(row => row.path), ['/software'])
    } finally { disabledModules.delete('music') }
    const themeIndexKey = 'theme.templates.v1'
    const priorThemeIndex = await prisma.setting.findUnique({ where: { key: themeIndexKey } })
    const studios = ['seo-monitor-section-a', 'seo-monitor-section-b', 'seo-monitor-section-draft']
    const themeIndex = [
      ...(priorThemeIndex ? JSON.parse(priorThemeIndex.value) : []),
      ...studios.map((slug, index) => ({ id: 'tpl-page-seomonitor' + index, type: 'page', name: slug,
        status: index === 2 ? 'draft' : 'published', placement: { kind: 'section', slug } })),
    ]
    try {
      const value = JSON.stringify(themeIndex)
      await prisma.setting.upsert({ where: { key: themeIndexKey }, create: { key: themeIndexKey, value }, update: { value } })
      const paths = (await publicSitemapSources()).sources.filter(row => row.section === 'studio-section')
        .map(row => new URL(row.url).pathname).filter(path => studios.includes(path.slice(1))).sort()
      assert.deepEqual(paths, studios.slice(0, 2).map(slug => '/' + slug))
      const state = await stored()
      state.progress.originals['studio-section'] = paths[0]
      await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(state) } })
      const report = await tick(directoryTick++)
      const sample = report.rows.find(row => row.section === 'studio-section')
      assert.equal(sample?.path, paths[1])
      assert.ok(sample.issues > 0, 'synthetic public response without WebPage markup is reported')
      assert.equal((await stored()).progress.originals['studio-section'], paths[1])
    } finally {
      if (priorThemeIndex) await prisma.setting.update({ where: { key: themeIndexKey }, data: { value: priorThemeIndex.value } })
      else await prisma.setting.deleteMany({ where: { key: themeIndexKey } })
    }
    console.log('SEO media landing pages: four canonical paths, disabled module exclusion, persisted rotation and wrap passed')

    const forumDirectories = ['/forum', '/forum/activity', '/forum/badges', '/forum/categories', '/forum/clubs', '/forum/g',
      '/forum/latest', '/forum/leaderboard', '/forum/solved', '/forum/staff', '/forum/top', '/forum/unanswered', '/forum/users']
    const sectionDirectories = ['/businesses', '/celebrities', cinemaTab, musicTab, '/cinema/browse', '/cinema/calendar', '/feed', ...forumDirectories,
      '/games/browse', '/games/calendar', '/games/franchises',
      '/games/top', '/music/albums', '/music/browse', '/music/playlists', '/people', '/products', '/prompts/library', '/software/browse', '/software/releases']
    directoryStoreEnabled = true
    try {
      const expected = sectionDirectories
      const publicDirectories = async () => (await publicSitemapSources()).sources.filter(row => row.section === 'section-directory')
        .map(row => { const url = new URL(row.url); return url.pathname + url.search }).sort()
      assert.deepEqual(await publicDirectories(), expected)
      const state = await stored()
      delete state.progress.originals['section-directory']
      await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(state) } })
      for (let offset = 0; offset <= expected.length; offset++) {
        const path = expected[offset % expected.length]
        const report = await tick(directoryTick++)
        const samples = report.rows.filter(row => row.section === 'section-directory')
        assert.deepEqual(samples.map(row => row.path), [path])
        assert.ok(samples[0].issues > 0, 'a directory without CollectionPage markup is reported')
        assert.equal((await stored()).progress.originals['section-directory'], path)
      }
      assert.ok(fixtures.includes(cinemaTab) && fixtures.includes(musicTab))
      disabledModules.add('cinema')
      assert.ok(!(await publicDirectories()).includes(cinemaTab))
      assert.ok((await publicDirectories()).includes(musicTab))
      directoryStoreEnabled = false
      for (const id of ['businesses', 'cinema', 'community', 'games', 'music', 'software']) disabledModules.add(id)
      assert.deepEqual(await publicDirectories(), [...forumDirectories, '/prompts/library'])
      const report = await tick(directoryTick++)
      assert.deepEqual(report.rows.filter(row => row.section === 'section-directory').map(row => row.path), ['/forum'])
      disabledModules.add('forum')
      assert.deepEqual(await publicDirectories(), ['/prompts/library'])
    } finally {
      directoryStoreEnabled = undefined
      for (const id of ['businesses', 'cinema', 'community', 'forum', 'games', 'music', 'software']) disabledModules.delete(id)
    }
    console.log('SEO section directories: rotation, persisted cursor, wrap and unavailable sections passed')

    const indexTick = directoryTick
    const indexArticle = await prisma.post.create({ data: {
      ...live, slug: seed + '-magazine-index', title: 'Magazine index fixture', access: 'PUBLIC', content: 'Fixture body',
    } })
    await editionBody(indexArticle, 'posts', 'en')
    await editionBody(indexArticle, 'posts', 'ar', { draft: true })
    membershipIndexEnabled = true
    const { scheduledEditionSamples } = load('src/modules/seo/server/edition-audit.ts')
    const { publicProbePath } = load('src/modules/seo/server/public-probe.ts')
    assert.equal(publicProbePath('/pay'), true)
    for (const path of [cinemaTab, musicTab]) assert.equal(publicProbePath(path), true)
    for (const path of [musicTab + '&q=sample', musicTab + '&section=cinema', musicTab + '#sample', '/celebrities?section=%6dusic', '/admin?section=music'])
      assert.equal(publicProbePath(path), false)
    for (const path of ['/pay/merchant', '/pay/apply', '/pay/receipt-verification', '/pay/fixture-payment', '/pay%2fmerchant'])
      assert.equal(publicProbePath(path), false)
    const initialProgress = { originals: {}, originalIds: {}, translations: {} }
    const english = await scheduledEditionSamples(null, initialProgress)
    const home = english.samples.filter(row => row.section === 'site-index')
    assert.deepEqual(home.map(row => row.path), ['/', '/en'])
    assert.equal(home[0].alternatePaths.fa, '/')
    assert.equal(home[0].alternatePaths.en, '/en')
    assert.deepEqual(home[1].alternatePaths, home[0].alternatePaths)
    const magazine = english.samples.filter(row => row.section === 'magazine-index')
    assert.deepEqual(magazine.map(row => row.path), ['/blog', '/en/blog'])
    assert.deepEqual(magazine[0].alternatePaths, { fa: '/blog', en: '/en/blog', 'x-default': '/blog' })
    assert.deepEqual(magazine[1].alternatePaths, magazine[0].alternatePaths)
    const markupFetch = global.fetch
    try {
      const missing = '/games/' + seed + '-index-link'
      global.fetch = async (url, init) => {
        assert.equal(init.credentials, 'omit')
        if (url.pathname === missing) return new Response('', { status: 404 })
        assert.ok(['/', '/en', '/en/blog', '/en/vip'].includes(url.pathname), url.pathname)
        return new Response(`<main><h1>Public index</h1><a href="${missing}">Missing destination</a></main>`,
          { headers: { 'content-type': 'text/html' } })
      }
      for (const [lang, kind, path] of [['fa', 'site-index', '/'], ['en', 'site-index', '/en'],
        ['en', 'magazine-index', '/en/blog'], ['en', 'membership-index', '/en/vip']]) {
        const links = await runSeoLinkAudit(new URLSearchParams({ lang, kind, http: '1' }))
        assert.equal(links.inspected, 1)
        assert.deepEqual(links.issues.map(row => [row.path, row.target, row.status]), [[path, missing, 404]])
      }
      const { runSeoLinkStructure } = load('src/modules/seo/server/link-structure.ts')
      const memberGraph = await runSeoLinkStructure(new URLSearchParams({ lang: 'en', kind: 'membership-index', linkPath: '/en/vip' }))
      assert.equal(memberGraph.linkStructure?.path, '/en/vip')
      assert.deepEqual(memberGraph.linkStructure?.outgoing, [missing])
      const privateMemberGraph = await runSeoLinkStructure(new URLSearchParams({ lang: 'en', kind: 'membership-index', linkPath: '/en/vip/private' }))
      assert.equal(privateMemberGraph.invalidLinkPath, true)
      assert.equal((await runSeoLinkAudit(new URLSearchParams({ lang: 'ar', kind: 'membership-index' }))).inspected, 0)
    } finally { global.fetch = markupFetch }
    const servicePaths = [english.samples.find(row => row.section === 'public-service')?.path]
    let serviceProgress = english.progress
    for (let step = 1; step < 6; step++) {
      const next = await scheduledEditionSamples(null, serviceProgress)
      serviceProgress = next.progress
      servicePaths.push(next.samples.find(row => row.section === 'public-service')?.path)
    }
    assert.deepEqual(servicePaths, ['/advertise', '/copyright', '/newsletter', '/pay', '/plans', '/prompts'])
    disabledModules.add('vpn')
    try {
      const noVpn = await scheduledEditionSamples(null, { originals: { 'public-service': '/pay' }, translations: {} })
      assert.equal(noVpn.samples.find(row => row.section === 'public-service')?.path, '/prompts')
    } finally { disabledModules.delete('vpn') }
    assert.deepEqual(english.samples.filter(row => row.section === 'membership-index').map(row => row.path), ['/vip', '/en/vip'])
    const arabicIndexes = await scheduledEditionSamples('en', english.progress)
    assert.equal(arabicIndexes.samples.find(row => row.section === 'public-service')?.path, '/copyright')
    assert.deepEqual(arabicIndexes.samples.filter(row => row.section === 'magazine-index').map(row => row.path), ['/blog'])
    assert.deepEqual(arabicIndexes.samples.filter(row => row.section === 'membership-index').map(row => row.path), ['/vip'])
    const report = await tick(indexTick)
    assert.ok(report.rows.some(row => row.section === 'site-index' && row.path === '/' && row.issues > 0))
    assert.ok(report.rows.some(row => row.section === 'magazine-index' && row.path === '/blog' && row.issues > 0))
    assert.ok(report.rows.some(row => row.section === 'public-service' && row.issues > 0))
    membershipIndexEnabled = false
    disabledModules.add('mobocom-pay')
    const disabledMembership = await scheduledEditionSamples(null, initialProgress)
    assert.ok(disabledMembership.samples.every(row => row.section !== 'membership-index'))
    const { sources } = await load('src/modules/site/server/pages/sitemap.ts').publicSitemapSources()
    assert.ok(!sources.some(row => row.section === 'public-service' && new URL(row.url).pathname === '/pay'))
    disabledModules.delete('mobocom-pay')
    membershipIndexEnabled = undefined
    const archiveCategory = await prisma.postCategory.create({ data: {
      slug: seed + '-magazine-pages', name: 'Magazine pagination fixture',
    } })
    try {
      await prisma.post.createMany({ data: Array.from({ length: 50 }, (_, index) => ({
        ...live, slug: archiveCategory.slug + '-' + index, content: 'Public archive fixture',
        title: 'Magazine pagination fixture', categoryId: archiveCategory.id, access: 'PUBLIC',
      })) })
      const start = '/blog?category=' + archiveCategory.slug
      const first = await scheduledEditionSamples(null, { ...initialProgress, originals: { 'magazine-category': start } })
      assert.equal(first.samples.find(row => row.section === 'magazine-category')?.path, start + '&page=2')
      assert.equal(first.progress.originals['magazine-category'], start + '&page=2')
      await prisma.post.deleteMany({ where: { categoryId: archiveCategory.id } })
      const shrunk = await scheduledEditionSamples(null, first.progress)
      assert.notEqual(shrunk.samples.find(row => row.section === 'magazine-category')?.path, start + '&page=3')
    } finally {
      await prisma.post.deleteMany({ where: { categoryId: archiveCategory.id } })
      await prisma.postCategory.delete({ where: { id: archiveCategory.id } })
    }
    console.log('SEO magazine and services: live language index, draft exclusion, reciprocal alternate expectations and rotation passed')

    const cloudHost = 'cloud.seo-fixture.invalid'
    const cloudHostKey = fixtureRoutingKey('site.section-hosts.v1')
    const ownerOrigin = process.env.NEXTAUTH_URL
    const guestFetch = global.fetch
    try {
      process.env.NEXTAUTH_URL = 'https://seo-fixture.invalid'
      await prisma.setting.create({ data: { key: cloudHostKey, value: JSON.stringify({ '/cloud': cloudHost }) } })
      const { cloudCanonicalUrls, cloudRequestOrigin } = load('src/modules/site/server/cloud-urls.ts')
      assert.equal(await cloudRequestOrigin(cloudHost), 'https://' + cloudHost)
      const canonicalByPath = new Map([...await cloudCanonicalUrls()].map(([, url]) => [new URL(url).pathname, url]))
      const cloudReads = []
      const missingCloudLink = '/cloud/plans/' + seed + '-missing-reference'
      global.fetch = (url, init) => {
        if (url.pathname === missingCloudLink) return Promise.resolve(new Response('Missing document', { status: 404 }))
        const canonical = canonicalByPath.get(url.pathname)
        if (!canonical) return guestFetch(url, init)
        assert.equal(url.origin, process.env.INTERNAL_APP_ORIGIN)
        assert.equal(init.headers.host, new URL(canonical).host)
        assert.equal(init.credentials, 'omit')
        assert.equal(init.redirect, 'manual')
        cloudReads.push(url.pathname)
        const schema = JSON.stringify({ '@type': 'WebPage', url: canonical })
        return Promise.resolve(new Response('<html><head><link rel="canonical" href="' + canonical + '">' +
          '</head><body><script type="application/ld+json">' + schema + '</script>' +
          '<main><h1>Cloud fixture</h1>' + (url.pathname === '/cloud/status'
            ? '<a href="' + missingCloudLink + '">Missing</a><a href="https://' + cloudHost + '/hosting">Hosting</a>' +
              '<a href="https://' + cloudHost + '/hosting?preview=1">Preview</a>' +
              '<a href="https://' + cloudHost + '/dashboard">Alias workspace</a>' +
              '<a href="https://other.invalid/hosting">External hosting</a><a href="/cloud/dashboard">Dashboard</a>' : '') +
          '</main></body></html>', {
          headers: { 'Content-Type': 'text/html' },
        }))
      }
      const cloudState = await stored()
      delete cloudState.progress.originals['cloud-entry']
      await prisma.setting.update({ where: { key: reportKey }, data: { value: JSON.stringify(cloudState) } })
      const paths = ['/cloud', '/hosting', '/servers', '/domains', '/cloud/status', '/cloud']
      for (const [index, path] of paths.entries()) {
        const report = await tick(indexTick + 1 + index)
        assert.deepEqual(report.rows.filter(row => row.section === 'cloud-entry'), [{ path, section: 'cloud-entry', issues: 0 }])
      }
      assert.deepEqual(cloudReads, paths)
      assert.ok((await latestScheduledMarkup()).rows.some(row => row.section === 'cloud-entry' && row.path === '/cloud'))
      const cloudLinks = new URLSearchParams({ kind: 'cloud-entry', http: '1' })
      const cloudAudit = await runSeoLinkAudit(cloudLinks)
      assert.equal(cloudAudit.inspected, 5)
      assert.deepEqual(cloudAudit.httpCoverage, { checked: 2, skipped: 2, total: 2, offset: 0, nextOffset: null })
      assert.deepEqual(cloudAudit.issues.map(({ path, target, code, status }) => ({ path, target, code, status })),
        [{ path: '/cloud/status', target: missingCloudLink, code: 'http-missing', status: 404 }])
      disabledModules.add('hosting')
      assert.ok((await tick(indexTick + 7)).rows.every(row => row.section !== 'cloud-entry'))
      assert.equal((await runSeoLinkAudit(cloudLinks)).inspected, 0)
    } finally {
      disabledModules.delete('hosting')
      global.fetch = guestFetch
      if (ownerOrigin === undefined) delete process.env.NEXTAUTH_URL
      else process.env.NEXTAUTH_URL = ownerOrigin
      await prisma.setting.deleteMany({ where: { key: cloudHostKey } })
    }
    console.log('SEO Cloud: five canonical pages, optional host recognition, disabled module and cursor wrap passed')
  } finally {
    global.fetch = originalFetch
    scheduledMarkupEnabled = false
    if (appOrigin === undefined) delete process.env.INTERNAL_APP_ORIGIN
    else process.env.INTERNAL_APP_ORIGIN = appOrigin
  }

  await checkSearchConsole(adminSeo, NextRequest)
  const publicEditions = load('src/modules/content/server/translations/public.ts')
  const original = await publicEditions.translationLinks('pages', source.id)
  assert.deepEqual(original, { en: enFirst, ar: arabic })
  const { localizedSitemap } = load('src/modules/site/server/pages/localized-sitemap.ts')
  // Sequences advance even after synthetic rows have been removed from the database.
  const shardAfter = Math.floor((firstBatch.next - 1) / 250) * 250
  const sourceShard = () => localizedSitemap(new Request('https://site.invalid/en/sitemap.xml?part=pages&after=' + shardAfter), 'en')
  const firstShard = await sourceShard()
  assert.equal(firstShard.status, 200)
  assert.ok((await firstShard.text()).includes(arabic))
  editions = ['en']
  assert.deepEqual(await publicEditions.translationLinks('pages', source.id), { en: enFirst })
  assert.equal(await publicEditions.readLocalizedPublication('pages', 'ar', arabic.split('/').at(-1)), null)
  const article = await publicEditions.readLocalizedPublication('pages', 'en', enFirst.split('/').at(-1))
  assert.deepEqual(article.alternates, { fa: '/p/' + source.slug, en: enFirst, 'x-default': '/p/' + source.slug })
  assert.deepEqual((await auditEdition('en', 'page')).markupSamples[0].alternatePaths, article.alternates)
  assert.equal((await localizedSitemap(new Request('https://site.invalid/ar/sitemap.xml?part=pages&after=0'), 'ar')).status, 404)
  const activeShard = await sourceShard()
  assert.equal(activeShard.status, 200)
  assert.ok(!(await activeShard.text()).includes(arabic))
  editions = ['en', 'ar']
  assert.deepEqual(await publicEditions.translationLinks('pages', source.id), original)
  editions = []
  const fallback = await auditEdition('', '')
  assert.equal(fallback.locale, 'fa')
  assert.deepEqual(fallback.locales, [])
  assert.ok((await auditEdition('', 'page')).markupSamples.some(sample => sample.path === '/p/' + originalOnly.slug))
  assert.equal(await auditEdition('en', 'page'), null)
  console.log('Edition SEO: languages and sections, live metadata, private and unrelated paths, bounded sample and Admin permissions passed')

  const meta = (params, keep = ['kind', 'genre', 'page']) => rules.listingMeta('/cinema/browse', params, keep)
  assert.deepEqual([meta({}), meta({ genre: 'درام', sort: 'imdb' }), meta({ page: '1', kind: 'SERIES' }), meta({ page: '3', genre: 'a b', kind: 'MOVIE' })],
    [{ canonical: '/cinema/browse', index: true }, { canonical: '/cinema/browse?genre=%D8%AF%D8%B1%D8%A7%D9%85', index: true }, { canonical: '/cinema/browse?kind=SERIES', index: true }, { canonical: '/cinema/browse?kind=MOVIE&genre=a%20b&page=3', index: true }], 'a reordering is the same list; the first page is the list itself; the order of filters does not make another address')
  assert.deepEqual([meta({ q: 'x' }), meta({ genre: 'a', year: '2020' }), meta({ year: '' }), meta({ genre: ['a', 'b'] })], [{ canonical: '/cinema/browse', index: false }, { canonical: '/cinema/browse?genre=a', index: false }, { canonical: '/cinema/browse', index: true }, { canonical: '/cinema/browse?genre=a', index: true }], 'a search or a one-off combination is not indexed and points at the list it narrows')
  console.log('PostgreSQL sitemap entities: forums and topics by the forum\'s own visibility, studios, film people, collections and category pages with something public, and canonical addresses of filtered lists passed')
}

async function checkSearchConsole(adminSeo, NextRequest) {
  const { readSearchConsole } = load('src/modules/seo/server/search-console.ts')
  const oldKey = process.env.SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON
  const oldProperty = process.env.SEARCH_CONSOLE_PROPERTY
  const previousFetch = global.fetch
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const tokenUrl = 'https://oauth2.googleapis.com/token'
  const dataUrl = 'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aexample.invalid/searchAnalytics/query'
  const request = () => new NextRequest('https://www.example.invalid/api/admin/seo', {
    method: 'POST', headers: { origin: 'https://www.example.invalid', 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'read-search-console', property: 'sc-domain:unrelated.invalid' }),
  })
  const calls = []
  const metrics = { clicks: 40, impressions: 200, ctr: 0.2, position: 7 }
  let providerStatus = 200
  try {
    global.fetch = async (url, init) => {
      assert.equal(init.redirect, 'error')
      assert.equal(init.credentials, 'omit')
      assert.equal(init.cache, 'no-store')
      if (url === tokenUrl) {
        const [header, payload, signature] = init.body.get('assertion').split('.')
        assert.equal(init.body.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer')
        assert.equal(verify('RSA-SHA256', Buffer.from(header + '.' + payload), publicKey, Buffer.from(signature, 'base64url')), true)
        const claims = JSON.parse(Buffer.from(payload, 'base64url'))
        assert.equal(claims.iss, 'synthetic@project.iam.gserviceaccount.com')
        assert.equal(claims.scope, 'https://www.googleapis.com/auth/webmasters.readonly')
        assert.equal(claims.aud, tokenUrl)
        assert.equal(claims.exp - claims.iat, 300)
        assert.equal(claims.sub, undefined)
        calls.push({ token: true })
        return Response.json({ access_token: 'synthetic.token', token_type: 'Bearer' })
      }
      assert.equal(url, dataUrl)
      assert.equal(init.headers.authorization, 'Bearer synthetic.token')
      const query = JSON.parse(init.body)
      assert.equal(query.type, 'web')
      assert.equal(query.dataState, 'final')
      assert.equal(query.dimensionFilterGroups[0].filters[0].expression, '^https://www\\.example\\.invalid/')
      calls.push(query)
      if (providerStatus !== 200) return Response.json({ diagnostic: 'synthetic provider detail' }, { status: providerStatus })
      return Response.json({ rows: query.dimensions.length ? [{ ...metrics, keys: [query.endDate] }] : [metrics] })
    }
    seoPermission = false
    assert.equal((await adminSeo.POST(request())).status, 403)
    seoPermission = true
    delete process.env.SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON
    assert.deepEqual((await (await adminSeo.POST(request())).json()).searchConsole, { status: 'not-configured' })
    process.env.SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account', client_email: 'synthetic@project.iam.gserviceaccount.com',
      private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    })
    process.env.SEARCH_CONSOLE_PROPERTY = 'sc-domain:unrelated.invalid'
    assert.deepEqual((await (await adminSeo.POST(request())).json()).searchConsole, { status: 'invalid-config' })
    assert.deepEqual(calls, [])
    process.env.SEARCH_CONSOLE_PROPERTY = 'sc-domain:example.invalid'
    const pacific = await readSearchConsole(new Date('2026-03-09T02:30:00Z'))
    assert.equal(pacific.status, 'ready')
    assert.deepEqual([pacific.startDate, pacific.endDate], ['2026-02-08', '2026-03-07'])
    assert.deepEqual(pacific.totals, metrics)
    assert.deepEqual(pacific.days, [{ date: '2026-03-07', ...metrics }])
    assert.deepEqual(calls.slice(1).map(query => query.rowLimit), [1, 28])

    const allowed = await adminSeo.POST(request())
    assert.equal(allowed.status, 200)
    assert.equal(allowed.headers.get('cache-control'), 'private, no-store')
    const body = await allowed.text()
    assert.equal(JSON.parse(body).searchConsole.status, 'ready')
    assert.doesNotMatch(body, /synthetic\.token|gserviceaccount|private_key/)
    providerStatus = 403
    assert.deepEqual((await (await adminSeo.POST(request())).json()).searchConsole, { status: 'access-denied' })
    providerStatus = 429
    assert.deepEqual((await (await adminSeo.POST(request())).json()).searchConsole, { status: 'rate-limited' })
    const hits = calls.length
    assert.equal((await adminSeo.POST(request())).status, 429)
    assert.equal(calls.length, hits)
  } finally {
    global.fetch = previousFetch
    if (oldKey === undefined) delete process.env.SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON
    else process.env.SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON = oldKey
    if (oldProperty === undefined) delete process.env.SEARCH_CONSOLE_PROPERTY
    else process.env.SEARCH_CONSOLE_PROPERTY = oldProperty
  }
  console.log('Search Console: signed read-only scope, Pacific range, site-bound property, permissions and quota passed using synthetic responses')
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await prisma.forumCategory.deleteMany({ where: { slug: { startsWith: seed } } }); await prisma.forumGroup.deleteMany({ where: { slug: seed } })
    await prisma.gameTitle.deleteMany({ where: { slug: { startsWith: seed } } }); await prisma.studio.deleteMany({ where: { normalizedName: { startsWith: seed } } })
    await prisma.gameFranchise.deleteMany({ where: { slug: { startsWith: seed + '-franchise-' } } })
    await prisma.softwareTitle.deleteMany({ where: { slug: { startsWith: seed + '-native-audit-' } } })
    await prisma.catalogEdition.deleteMany({ where: { editedBy: { in: (await prisma.user.findMany({ where: { email: `${seed}@example.invalid` }, select: { id: true } })).map(row => row.id) } } })
    await prisma.cinemaTitle.deleteMany({ where: { slug: { startsWith: seed } } }); await prisma.cinemaPerson.deleteMany({ where: { normalizedName: { startsWith: seed } } })
    await prisma.taxonomyTerm.deleteMany({ where: { slug: { startsWith: seed } } })
    await prisma.page.deleteMany({ where: { slug: { startsWith: seed } } })
    await prisma.product.deleteMany({ where: { slug: { startsWith: seed } } })
    await prisma.siteForm.deleteMany({ where: { slug: { startsWith: seed } } })
    await prisma.businessProfile.deleteMany({ where: { slug: { startsWith: seed } } })
    await prisma.seller.deleteMany({ where: { slug: { startsWith: seed } } })
    await prisma.setting.deleteMany({ where: { key: { in: ['lease.seo.markup.report.' + seed, 'seo.markup.report.v1.' + seed] } } })
    await prisma.post.deleteMany({ where: { slug: { startsWith: seed } } })
    await prisma.userCollection.deleteMany({ where: { owner: { email: { startsWith: seed } } } }); await prisma.user.deleteMany({ where: { email: { startsWith: seed } } })
  } finally { await prisma.$disconnect() }
})
