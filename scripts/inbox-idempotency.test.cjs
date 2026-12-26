const { test } = require('node:test')
const assert = require('node:assert/strict')
const { secureStore, repository } = require('./notification-localized-system-fixture.cjs')

// Database concurrency, rollback and queue dedupe live in the registered connected check.
test('inbox replay preserves its owner and delivery distinguishes retryable provider failures', async () => {
  const event = { id: 1, userId: 1, kind: 'TEST', dedupeKey: 'one', titleEn: 'One', titleFa: 'یک', href: '/dashboard/notifications' }
  const deliveries = { sms: 0, mail: 0, push: 0 }
  let failMail = true, pushFailure = 'none'
  const mocks = {
    '@/platform/database/prisma': { db: { userNotification: { findUnique: async ({ where }) => where.id === 1 || where.dedupeKey === 'one' ? event : null } } },
    '@/modules/sms/server/sms': { notifyUserEventResult: async () => { deliveries.sms++; return { status: 'SENT', sent: true, logId: 1 } } },
    '@/modules/mail/server/mailer': { notifyUserEmail: async () => { deliveries.mail++; return failMail ? false : true } },
    '@/modules/push/server/push': { pushToUser: async () => { deliveries.push++; return { sent: pushFailure === 'none' ? 1 : 0, failed: pushFailure === 'none' ? 0 : 1, retryable: pushFailure === 'transient' ? 1 : 0 } } },
'@/modules/notifications/server/telegram-locale': { getUserLocale: async () => null },
  }
  const load = require('./connected-source-loader.cjs')(mocks)
  const { createInboxEvent, deliverInboxCopy } = load('src/modules/notifications/server/inbox.ts')
  assert.equal(await createInboxEvent({ ...event, titleEn: 'Replacement' }), event)
  assert.deepEqual(deliveries, { sms: 0, mail: 0, push: 0 }, 'a replay never calls external providers')
  await assert.rejects(createInboxEvent({ ...event, userId: 2 }), /dedupe key collision/)
  await assert.rejects(createInboxEvent({ ...event, userId: 0 }), /invalid inbox event/)
  await assert.rejects(createInboxEvent({ ...event, href: '//evil.invalid' }), /invalid inbox event/)
  await deliverInboxCopy(1, 'sms')
  await assert.rejects(deliverInboxCopy(1, 'email'), /Email provider/)
  failMail = false
  await deliverInboxCopy(1, 'email')
  await deliverInboxCopy(1, 'push')
  pushFailure = 'permanent'
  await deliverInboxCopy(1, 'push')
  pushFailure = 'transient'
  await assert.rejects(deliverInboxCopy(1, 'push'), /Push provider/)
  pushFailure = 'none'
  await deliverInboxCopy(1, 'push')
  assert.deepEqual(deliveries, { sms: 1, mail: 2, push: 4 })
  assert.deepEqual(await deliverInboxCopy(99, 'email'), { skipped: 'removed' })
  await assert.rejects(deliverInboxCopy(1, 'invalid'), /invalid notification delivery/)
})

test('inbox delivery selects complete English copy and preserves Persian fallback and SMS input', async () => {
  const event = {
    id: 1, userId: 7, kind: 'TEST', dedupeKey: 'one', href: '/dashboard/notifications',
    titleFa: 'عنوان فارسی', bodyFa: 'متن فارسی', titleEn: 'English title', bodyEn: 'English body',
  }
  let row = event
  let conversationCurrent = true
  const localeReads = [], emailCalls = [], pushCalls = [], smsCalls = []
  const load = require('./connected-source-loader.cjs')({
    '@/platform/database/prisma': { db: { userNotification: { findUnique: async () => row } } },
    '@/modules/notifications/server/telegram-locale': {
      getUserLocale: async userId => { localeReads.push(userId); return 'en' },
    },
    '@/modules/mail/server/mailer': { notifyUserEmail: async (...args) => { emailCalls.push(args); return true } },
    '@/modules/push/server/push': { pushToUser: async (...args) => { pushCalls.push(args); return { sent: 1 } } },
    '@/modules/store/server/order-conversation': { orderConversationNoticeCurrent: async () => conversationCurrent },
    '@/modules/sms/server/sms': {
      notifyUserEventResult: async (...args) => { smsCalls.push(args); return { status: 'SENT', sent: true, logId: 1 } },
    },
  })
  const { deliverInboxCopy } = load('src/modules/notifications/server/inbox.ts')
  async function verifyCopy(copy) {
    assert.deepEqual(await deliverInboxCopy(event.id, 'email'), { sent: true })
    assert.deepEqual(await deliverInboxCopy(event.id, 'push'), { sent: true })
    assert.deepEqual(emailCalls.splice(0), [[row, copy]])
    assert.deepEqual(pushCalls.splice(0), [[row.userId, { title: copy.title, body: copy.body, url: row.href, tag: row.kind }]])
  }
  await deliverInboxCopy(event.id, 'sms', { attempts: 2 })
  assert.deepEqual(smsCalls, [[event, { deliveryKey: 'notification:1:sms', legacyAttempt: true }]])
  assert.deepEqual(localeReads, [])
  await verifyCopy({ locale: 'en', title: event.titleEn, body: event.bodyEn })
  assert.deepEqual(localeReads.splice(0), [event.userId, event.userId])
  const persian = { locale: 'fa', title: event.titleFa, body: event.bodyFa }
  row = { ...event, bodyEn: '' }
  await verifyCopy(persian)
  row = { ...event, titleEn: event.titleFa, bodyEn: event.bodyFa }
  await verifyCopy(persian)
  assert.deepEqual(localeReads, [])
  row = { ...event, ...secureStore[3], bodyEn: '' }
  conversationCurrent = false
  assert.deepEqual(await deliverInboxCopy(event.id, 'email'), { skipped: 'order-conversation-changed' })
  assert.deepEqual(emailCalls, [])
  conversationCurrent = true
  await verifyCopy({
    locale: 'en', title: 'A requested document is ready for review', body: 'Open the secure requests section of the order.',
  })
  assert.deepEqual(localeReads, [row.userId, row.userId])
})

test('system copy localizes known secure-order and license notices and preserves fallback for mismatched snapshots', () => {
  const load = require('./connected-source-loader.cjs')()
  const { translatedLocales } = load('src/i18n/publication-languages.ts')
  const { storeTransactionNoticeCopy } = load('src/modules/notifications/domain/store-transaction-notice-copy.ts')
  const { entitlementNoticeCopy } = load('src/modules/notifications/domain/entitlement-notice-copy.ts')
  assert.equal(translatedLocales.length, 25)
  for (const [renderer, fixtures] of [[storeTransactionNoticeCopy, secureStore], [entitlementNoticeCopy, repository]]) {
    for (const locale of translatedLocales) {
      const localized = fixtures.map(event => renderer(event, locale))
      assert.equal(new Set(localized.map(copy => copy?.title)).size, fixtures.length)
      for (const [index, event] of fixtures.entries()) {
        const copy = localized[index]
        assert.equal(copy?.lang.toLowerCase(), locale)
        assert.equal(copy.bodyLang, copy.lang)
        assert.ok(copy.title && copy.title !== event.titleFa)
        assert.ok(copy.body && copy.body !== event.bodyFa)
        for (const mismatch of [
          { kind: 'TEST' }, { dedupeKey: 'fixture' }, { dedupeKey: event.dedupeKey + '\n' },
          { href: event.href + '?custom=1' }, { titleFa: event.titleFa + ' ویژه' }, { bodyFa: event.bodyFa + '\nمتن سفارشی' },
        ]) assert.equal(renderer({ ...event, ...mismatch }, locale), undefined)
      }
    }
  }
})
