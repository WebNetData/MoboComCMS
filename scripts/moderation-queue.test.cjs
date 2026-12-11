const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')

const root = path.resolve(__dirname, '..')
function load(relative, mocks = {}) {
  const source = ts.transpileModule(fs.readFileSync(path.join(root, relative), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', source)((specifier) => Object.hasOwn(mocks, specifier) ? mocks[specifier] : require(specifier), mod, mod.exports)
  return mod.exports
}
const domain = load('src/modules/moderation/domain/queue.ts')
const manifest = (id) => JSON.parse(fs.readFileSync(path.join(root, 'src/plugins', id, 'manifest.json'), 'utf8'))

test('every source belongs to a real module and leads to that module\'s own admin page', () => {
  assert.equal(new Set(domain.QUEUE_SOURCES.map((source) => source.key)).size, domain.QUEUE_SOURCES.length)
  for (const source of domain.QUEUE_SOURCES) {
    const owner = manifest(source.module)
    assert.equal(owner.kind, 'module', source.key)
    const page = source.href.split('?')[0]
    assert.ok((owner.adminPaths || []).some((prefix) => page === prefix || page.startsWith(`${prefix}/`)), `${source.key}: ${page} is not an admin path of ${source.module}`)
    assert.ok(fs.existsSync(path.join(root, 'src/app', page, 'page.tsx')), `${source.key}: ${page} has no page`)
    assert.ok(source.permissions.length > 0 && source.label && source.labelEn)
    for (const permission of source.permissions) assert.ok(domain.QUEUE_PERMISSIONS.includes(permission))
  }
})

test('a staff member gets only the sources of modules that are on and that they may moderate', () => {
  const keys = (states, permissions) => domain.visibleSources(states, (permission) => permissions === null || permissions.includes(permission)).map((source) => source.key)
  assert.equal(keys({}, null).length, domain.QUEUE_SOURCES.length, 'the unrestricted administrator sees everything')
  assert.deepEqual(keys({}, ['forum.moderate']), ['forum-posts', 'forum-flags'])
  assert.deepEqual(keys({}, ['cms.posts']), ['article-comments', 'review-posts', 'proposal-posts', 'trash-posts'], 'the magazine permission is the magazine only')
  // A delete an author asked for is the section manager's to decide: an author sees no source at all.
  assert.deepEqual(keys({}, ['prompts.manage']), ['review-prompts','trash-prompts'])
  assert.deepEqual(keys({'prompt-master':false}, ['prompts.manage']), [])
  assert.deepEqual(keys({}, ['prompts.author']), [])
  assert.deepEqual(keys({}, ['music.manage']), ['trash-music-tracks', 'trash-music-albums'])
  assert.deepEqual(keys({}, ['cinema.manage']), ['trash-cinema']); assert.deepEqual(keys({}, ['software.manage']), ['trash-software']); assert.deepEqual(keys({}, ['games.manage']), ['trash-games'])
  assert.deepEqual(keys({}, ['journal.author', 'music.author', 'cinema.author', 'software.author', 'games.author']), [])
  assert.deepEqual(keys({}, ['reviews.moderate']), ['item-reviews'], 'moderating content reviews does not open business experiences')
  assert.deepEqual(keys({}, ['businesses.manage']), ['business-experiences'])
  assert.deepEqual(keys({ businesses: false }, ['businesses.manage', 'reviews.moderate']), ['item-reviews'], 'with the businesses module off its source is gone')
  assert.deepEqual(keys({}, ['cms.products']), ['product-reviews', 'product-questions'])
  assert.deepEqual(keys({}, ['settings.manage']), ['copyright'], 'the product feedback API asks for cms.products only')
  assert.deepEqual(keys({}, ['tickets.handle', 'orders.manage']), [])
  assert.deepEqual(keys({ forum: false, store: false }, null), ['review-prompts', 'trash-prompts', 'article-comments', 'item-reviews', 'business-experiences', 'community-reports', 'copyright', 'review-posts', 'proposal-posts', 'trash-posts', 'trash-cinema', 'trash-music-tracks', 'trash-music-albums', 'trash-games', 'trash-software'])
})

test('sources with the longest wait come first and the wait is graded', () => {
  const group = (key, count, oldestAt) => ({ key, label: key, labelEn: key, href: '/admin', count, oldestAt, items: [] })
  const ordered = domain.orderGroups([group('a', 0, null), group('b', 2, '2026-10-05T00:00:00.000Z'), group('c', 0, null), group('d', 9, '2026-10-01T00:00:00.000Z')])
  assert.deepEqual(ordered.map((item) => item.key), ['d', 'b', 'a', 'c'])
  const now = new Date('2026-10-06T12:00:00.000Z')
  assert.equal(domain.waitingTone(null, now), 'none')
  assert.equal(domain.waitingTone('2026-10-06T00:00:00.000Z', now), 'ok')
  assert.equal(domain.waitingTone('2026-10-05T12:00:00.000Z', now), 'warn')
  assert.equal(domain.waitingTone('2026-10-03T12:00:00.000Z', now), 'late')
})

test('the overview asks only the modules it may show and one failing module does not hide the others', async () => {
  const calls = []
  const at = (day) => new Date(`2026-10-0${day}T00:00:00.000Z`)
  const waiting = (count, day) => ({ count, items: count ? [{ id: day, text: 'text', full: 'the whole text', by: 'member', about: 'about', at: at(day) }] : [] })
  const owner = (name, result) => ({ waitingForModeration: async (take) => { calls.push([name, take]); if (result instanceof Error) throw result; return result } })
  const queue = load('src/modules/moderation/server/queue.ts', {
    '@/modules/moderation/domain/queue': domain,
    '@/modules/prompts/server/prompts': { waitingTemplates: async (status,take) => { calls.push(['prompts:'+status,take]); return waiting(0,0) } },
    '@/modules/forum/server/moderation': owner('forum', { posts: waiting(3, 4), flags: waiting(0, 0) }),
    '@/modules/journal/server/admin': { ...owner('journal', waiting(7, 2)), waitingInTrash: async (take) => { calls.push(['journal-trash', take]); return waiting(2, 7) } },
    '@/modules/journal/server/review': { waitingForReview: async (take) => { calls.push(['journal-review', take]); return waiting(1, 9) }, waitingProposals: async (take) => { calls.push(['journal-proposals', take]); return waiting(0, 0) } },
    '@/modules/media/server/admin': { waitingInTrash: async (type, take) => { calls.push([`trash:${type}`, take]); return type === 'music-tracks' ? waiting(1, 8) : waiting(0, 0) } },
    '@/modules/reviews/server/reviews': owner('reviews', new Error('database down')),
    '@/modules/store/server/admin': owner('store', { reviews: waiting(1, 5), questions: waiting(2, 3) }),
    '@/modules/businesses/server/businesses': owner('businesses', waiting(4, 6)),
    '@/modules/community/server/admin': owner('community', waiting(0, 0)),
    '@/modules/copyright/server/copyright': owner('copyright', waiting(1, 1)),
  })
  const all = await queue.moderationQueue({}, () => true)
  assert.deepEqual(calls.map(([name]) => name).sort(), ['businesses', 'community', 'copyright', 'forum', 'journal', 'journal-proposals', 'journal-review', 'journal-trash', 'prompts:PENDING', 'prompts:TRASHED', 'reviews', 'store', 'trash:cinema-titles', 'trash:games', 'trash:music-albums', 'trash:music-tracks', 'trash:software'])
  assert.ok(calls.every(([, take]) => take === 5))
  assert.deepEqual(all.failed, ['item-reviews'])
  assert.equal(all.total, 22)
  assert.deepEqual(all.groups.map((group) => [group.key, group.count]), [['copyright', 1], ['article-comments', 7], ['product-questions', 2], ['forum-posts', 3], ['product-reviews', 1], ['business-experiences', 4], ['trash-posts', 2], ['trash-music-tracks', 1], ['review-posts', 1], ['review-prompts', 0], ['trash-prompts', 0], ['forum-flags', 0], ['community-reports', 0], ['proposal-posts', 0], ['trash-cinema', 0], ['trash-music-albums', 0], ['trash-games', 0], ['trash-software', 0]])
  assert.equal(all.groups[0].oldestAt, '2026-10-01T00:00:00.000Z')
  assert.equal(typeof all.groups[0].items[0].at, 'string')
  assert.equal(all.groups[0].items[0].full, 'the whole text')

  calls.length = 0
  const forumOnly = await queue.moderationQueue({ store: false }, (permission) => permission === 'forum.moderate' || permission === 'cms.products')
  assert.deepEqual(calls.map(([name]) => name), ['forum'], 'no module is read for a source that will not be shown')
  assert.deepEqual(forumOnly.groups.map((group) => group.key), ['forum-posts', 'forum-flags'])
})

test('a yes or no from the overview is exactly the request the owning admin API understands', () => {
  const requests = Object.fromEntries(domain.QUEUE_SOURCES.filter((source) => source.decisions).map((source) => [source.key, Object.fromEntries(source.decisions.map((decision) => [decision.key, decision.request(7)]))]))
  assert.deepEqual(requests, {
    'forum-posts': { approve: { url: '/api/forum/review', method: 'POST', body: { postId: 7, decision: 'approve', note: '' } }, reject: { url: '/api/forum/review', method: 'POST', body: { postId: 7, decision: 'reject', note: '' } } },
    'article-comments': { approve: { url: '/api/admin/comments', method: 'PATCH', body: { id: 7, status: 'APPROVED' } }, reject: { url: '/api/admin/comments', method: 'PATCH', body: { id: 7, status: 'REJECTED' } } },
    'item-reviews': { approve: { url: '/api/admin/reviews', method: 'POST', body: { id: 7, action: 'approve' } }, reject: { url: '/api/admin/reviews', method: 'POST', body: { id: 7, action: 'reject' } } },
    'product-reviews': { approve: { url: '/api/admin/product-feedback', method: 'PATCH', body: { id: 7, kind: 'review', status: 'APPROVED' } }, reject: { url: '/api/admin/product-feedback', method: 'PATCH', body: { id: 7, kind: 'review', status: 'REJECTED' } } },
  })
  // The owning handlers still read these fields and values; a change there must be followed here.
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
  assert.ok(read('src/modules/forum/server/http/public.ts').includes("const decision = input.decision === 'reject' ? 'reject' : 'approve'") && read('src/modules/forum/server/http/public.ts').includes('reviewPost(g.viewer, Number(input.postId), decision'))
  assert.ok(read('src/modules/site/server/http/admin/comments/route.ts').includes("['APPROVED', 'REJECTED', 'PENDING'].includes(status)"))
  assert.ok(read('src/modules/reviews/server/http/routes.ts').includes("['approve', 'reject', 'delete'].includes(body.action)"))
  assert.ok(read('src/modules/catalog/server/http/admin/product-feedback/route.ts').includes("['review', 'question'].includes(kind) || !['PENDING', 'APPROVED', 'REJECTED'].includes(status)"))
  for (const route of ['forum/review', 'admin/comments', 'admin/reviews', 'admin/product-feedback']) assert.ok(fs.existsSync(path.join(root, 'src/app/api', route, 'route.ts')), route)
  // Rejecting a held forum post deletes it, so it asks first; the reversible decisions do not.
  const confirms = domain.QUEUE_SOURCES.flatMap((source) => (source.decisions || []).filter((decision) => decision.confirm).map((decision) => `${source.key}:${decision.key}`))
  assert.deepEqual(confirms, ['forum-posts:reject'])
  // Sources whose decision needs more than a yes or no offer none.
  assert.deepEqual(domain.QUEUE_SOURCES.filter((source) => !source.decisions).map((source) => source.key), ['review-prompts', 'trash-prompts', 'forum-flags', 'business-experiences', 'product-questions', 'community-reports', 'copyright', 'review-posts', 'proposal-posts', 'trash-posts', 'trash-cinema', 'trash-music-tracks', 'trash-music-albums', 'trash-games', 'trash-software'])
  // A business experience is decided by its owner: the general queue leaves it out everywhere, and its own source leads to the owner's page.
  const source = domain.QUEUE_SOURCES.find((item) => item.key === 'business-experiences')
  assert.deepEqual([source.module, source.permissions, source.href], ['businesses', ['businesses.manage'], '/admin/businesses'])
})

test('the general review list, totals and overview exclude business experiences', async () => {
  const queries = []
  const capture = result => async ({ where }) => { queries.push(where); return result }
  const source = require('./connected-source-loader.cjs')({
    '@/platform/database/prisma': { db: { itemReview: {
      groupBy: capture([]), count: capture(0), findMany: capture([]),
      findUnique: async () => ({ itemType: 'business' }),
    } } },
    '@/modules/moderation/server/cases': {},
    '@/modules/reviews/server/profile-merges': {},
    '@/platform/http/rate-limit': {},
    '@/platform/observability/logger': {},
    '@/extensions/server/modules': {},
    '@/modules/content/server/registry': { itemCards: async () => new Map() },
    '@/modules/content/server/experience': {},
    '@/modules/notifications/server/inbox': {},
    './business-experiences': {},
  })
  const { reviewQueue, waitingForModeration, moderateReview } = source('src/modules/reviews/server/reviews.ts')
  await reviewQueue('ALL')
  await waitingForModeration()
  assert.equal(queries.length, 5)
  for (const where of queries) assert.deepEqual(where.itemType, { not: 'business' })
  await assert.rejects(moderateReview(1, 'approve'), error => error.status === 403)
})

test('the admin menu offers the page to everyone who can moderate something', () => {
  const layout = fs.readFileSync(path.join(root, 'src/app/admin/AdminLayout.tsx'), 'utf8')
  assert.match(layout, /href: '\/admin\/moderation'[^\n]*perm: \[\.\.\.QUEUE_PERMISSIONS\]/)
})

test('a batch of decisions reports what went through and why the rest did not', () => {
  assert.deepEqual(domain.batchOutcome([{ ok: true }, { ok: true }]), { done: 2, failed: 0, reasons: [] })
  assert.deepEqual(domain.batchOutcome([{ ok: true }, { ok: false, error: 'gone' }, { ok: false, error: 'gone' }, { ok: false, error: 'not allowed' }, { ok: false }]), { done: 1, failed: 4, reasons: ['gone', 'not allowed'] })
  assert.deepEqual(domain.batchOutcome([]), { done: 0, failed: 0, reasons: [] })
  // only what is ticked and still listed, each once, and no more than the limit
  assert.deepEqual(domain.batchIds([3, 3, 9, 1], [1, 2, 3]), [3, 1])
  assert.equal(domain.batchIds(Array.from({ length: 80 }, (_, i) => i), Array.from({ length: 80 }, (_, i) => i)).length, domain.BATCH_LIMIT)
})

test('staff can open a ticket to a customer: guarded, for exactly one account, sanitised, told to the customer, audited', () => {
  const fs = require('node:fs'), path = require('node:path')
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n')
  const route = read('src/modules/support/server/http/admin/tickets/route.ts')
  const post = route.slice(route.indexOf('export async function POST'))
  assert.ok(post.length > 500)
  // Only staff who handle tickets, and only in a department they handle.
  assert.match(post, /const staff = await requirePerm\(req, 'tickets\.handle' as Permission\)\n  if \(!staff\) return err\('forbidden', 403\)/)
  assert.match(post, /if \(!await canHandleTicket\(staff, department\)\) return err\('forbidden', 403\)/)
  assert.match(post, /departmentConfig\.requiresSubscription \|\| departmentConfig\.requiresProduct/, 'a department tied to a service cannot be used without one')
  // Exactly one account: no guess between two people, and not a banned account.
  assert.match(post, /if \(found\.length !== 1\) return err\(/)
  assert.match(post, /if \(customer\.status !== 'ACTIVE'\) return err\(/)
  // The message is cleaned like every ticket message, and the ticket is the customer's, waiting for them.
  assert.match(post, /const message = sanitizeMessage\(String\(b\?\.message \|\| ''\)\.trim\(\)\)/)
  assert.match(post, /userId: customer\.id, subject, priority, department, status: 'PENDING'/)
  assert.match(post, /messages: \{ create: \{ userId: staff\.id, fromAdmin: true, body: message \} \}/)
  assert.match(post, /createInboxEvent\(\{\n    userId: customer\.id, kind: 'TICKET_REPLY', dedupeKey: `ticket:\$\{ticket\.id\}:opened-by-staff`/)
  assert.match(post, /auditAdmin\(\{ req, actor: staff, action: 'ticket\.open_for_customer'/)
  assert.match(read('src/app/api/admin/tickets/route.ts'), /export \{ GET, PATCH, POST \}/)
})
