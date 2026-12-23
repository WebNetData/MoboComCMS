const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const tag = 'member-activity-' + randomUUID()
const disabled = new Set()
const closed = new Set()
const at = offset => new Date(Date.now() - 120_000 + offset * 1000)
const load = source({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': {
    isModuleEnabled: async name => !disabled.has(name),
    getModuleStates: async () => Object.fromEntries([...disabled].map(name => [name, false])),
  },
  '@/modules/site/server/maintenance': { closedSectionPlugins: async () => closed },
  '@/modules/catalog/server/storefront': { isStoreEnabled: async () => false },
})
const { memberActivity } = load('src/modules/account/server/activity.ts')

async function main() {
  const [member, other] = await Promise.all(['member', 'other'].map(name => db.user.create({
    data: { email: `${tag}-${name}@example.invalid`, name, passwordHash: 'fixture-only' },
  })))
  const [live, draft, otherPost] = await Promise.all(['live', 'draft', 'other'].map(title => db.post.create({
    data: { authorId: member.id, slug: `${tag}-${title}`, title, content: 'fixture', status: title === 'draft' ? 'DRAFT' : 'PUBLISHED', publishedAt: at(0) },
  })))
  await db.userRecentView.createMany({ data: [
    { userId: member.id, itemType: 'post', itemId: live.id, lastViewedAt: at(12) },
    { userId: member.id, itemType: 'post', itemId: draft.id, lastViewedAt: at(20) },
    { userId: other.id, itemType: 'post', itemId: otherPost.id, lastViewedAt: at(20) },
  ] })
  await db.postComment.createMany({ data: [
    { userId: member.id, postId: live.id, body: 'member private comment body', status: 'PENDING', updatedAt: at(14) },
    { userId: member.id, postId: draft.id, body: 'draft private body', status: 'PENDING', updatedAt: at(5) },
    { userId: other.id, postId: otherPost.id, body: 'other private body', status: 'PENDING', updatedAt: at(25) },
  ] })
  const group = await db.forumGroup.create({ data: { slug: tag, name: tag } })
  const [forum, restricted] = await Promise.all(['open', 'restricted'].map(label => db.forumCategory.create({
    data: { slug: `${tag}-${label}`, title: label, ...(label === 'restricted' ? { permissions: { create: { groupId: group.id, level: 'SEE' } } } : {}) },
  })))
  for (const [title, categoryId, userId, status, postStatus, createdAt] of [
    ['Member topic', forum.id, member.id, 'VISIBLE', 'VISIBLE', at(13)],
    ['Other topic', forum.id, other.id, 'VISIBLE', 'VISIBLE', at(16)],
    ['Restricted topic', restricted.id, member.id, 'VISIBLE', 'VISIBLE', at(17)],
    ['Hidden thread', forum.id, member.id, 'HIDDEN', 'VISIBLE', at(18)],
    ['Hidden post', forum.id, member.id, 'VISIBLE', 'HIDDEN', at(19)],
  ]) {
    await db.forumThread.create({ data: {
      title, categoryId, userId, status,
      posts: { create: { userId, content: 'private forum activity text', status: postStatus, createdAt, postNumber: 1 } },
    } })
  }
  const enabledBadge = await db.forumBadge.create({ data: { slug: tag + '-enabled', name: 'Member badge', enabled: true } })
  const disabledBadge = await db.forumBadge.create({ data: { slug: tag + '-disabled', name: 'Disabled badge', enabled: false } })
  const otherBadge = await db.forumBadge.create({ data: { slug: tag + '-other', name: 'Other badge' } })
  await db.forumUserBadge.createMany({ data: [
    { userId: member.id, badgeId: enabledBadge.id, reason: 'private grant reason' },
    { userId: member.id, badgeId: disabledBadge.id },
    { userId: other.id, badgeId: otherBadge.id },
  ] })
  assert.equal(await memberActivity(null, 'all'), null)
  const mine = await memberActivity(member.id, 'all')
  assert.deepEqual(mine.items.map(item => [item.kind, item.title]), [
    ['comment', 'live'], ['topic', 'Member topic'], ['view', 'live'], ['comment', ''],
  ])
  assert.equal(mine.achievements.total, 1)
  assert.deepEqual(mine.achievements.badges.map(result => result.badge.name), ['Member badge'])
  assert.doesNotMatch(JSON.stringify(mine), /private .*(body|text|reason)|restricted|Hidden|Other /i)
  assert.equal(await db.forumProfile.findUnique({ where: { userId: member.id } }), null)
  assert.equal(await db.userProfile.findUnique({ where: { userId: member.id } }), null)
  assert.deepEqual((await memberActivity(member.id, 'views')).items.map(item => item.kind), ['view'])
  assert.equal((await memberActivity(member.id, 'contributions')).items.some(item => item.kind === 'view'), false)
  assert.deepEqual((await memberActivity(other.id, 'all')).achievements.badges.map(row => row.badge.name), ['Other badge'])

  const membership = await db.forumGroupMember.create({ data: { groupId: group.id, userId: member.id, status: 'ACTIVE' } })
  assert.equal((await memberActivity(member.id, 'all')).items[0].title, 'Restricted topic')
  await db.forumGroupMember.delete({ where: { id: membership.id } })
  assert.equal((await memberActivity(member.id, 'all')).items.some(item => item.title === 'Restricted topic'), false)
  closed.add('forum')
  const maintenance = await memberActivity(member.id, 'all')
  assert.equal(maintenance.achievements, null)
  assert.equal(maintenance.items.some(item => item.kind === 'topic'), false)
  closed.clear()
  disabled.add('forum')
  assert.equal((await memberActivity(member.id, 'all')).achievements, null)
  disabled.add('journal')
  assert.deepEqual((await memberActivity(member.id, 'all')).items, [])
  assert.equal(await db.forumUserBadge.count({ where: { userId: member.id } }), 2)
  await db.user.update({ where: { id: member.id }, data: { status: 'SUSPENDED' } })
  assert.equal(await memberActivity(member.id, 'all'), null)
  console.log('PostgreSQL member activity: account scope, merged chronological order, withdrawn items, current forum ACLs, module/maintenance gates, enabled badges and no profile initialization passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.forumBadge.deleteMany({ where: { slug: { startsWith: tag } } })
    await db.forumCategory.deleteMany({ where: { slug: { startsWith: tag } } })
    await db.forumGroup.deleteMany({ where: { slug: tag } })
    await db.post.deleteMany({ where: { slug: { startsWith: tag } } })
    await db.user.deleteMany({ where: { email: { startsWith: tag } } })
  } finally { await db.$disconnect() }
})
