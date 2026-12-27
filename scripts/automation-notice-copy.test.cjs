const assert = require('node:assert/strict')
const source = require('./connected-source-loader.cjs')()
const { RECIPES, normalizeRule } = source('src/modules/automation/domain/automation.ts')
const { automationInboxCopy, automationRecipeCopy } = source('src/modules/automation/domain/notice-copy.ts')
const { engagementStarterCopy, engagementNoticeCopy } = source('src/modules/automation/domain/engagement-copy.ts')

const facts = {
  site: 'MoboCom $&', plan: 'Plan 1', user_name: 'نام', days_left: 4, code: 'MC123',
  orders: 5, revenue: 600, new_users: 7, form_requests: 8, open_tickets: 9, waiting_requests: 10,
}
const recipe = id => normalizeRule(RECIPES.find(row => row.id === id).rule)
const welcome = recipe('welcome')
assert.deepEqual(automationInboxCopy(welcome.actions[0], facts, automationRecipeCopy(welcome.trigger, welcome.actions[0], facts)), {
  titleFa: 'به MoboCom $& خوش آمدید', bodyFa: 'حساب شما ساخته شد. از پیشخوان همه‌چیز در دسترس است.',
  titleEn: 'Welcome to MoboCom $&', bodyEn: 'Your account is ready. You can find everything in your dashboard.',
})
const edited = { ...welcome.actions[0], params: { ...welcome.actions[0].params, text: 'نوشتهٔ سفارشی {site}' } }
assert.equal(automationRecipeCopy(welcome.trigger, edited, facts), null)
assert.equal(automationRecipeCopy('user.inactive', welcome.actions[0], facts), null)
assert.equal(automationInboxCopy(edited, facts, null).bodyFa, 'نوشتهٔ سفارشی MoboCom $&')
assert.equal(automationInboxCopy(edited, facts, null).bodyEn, '')
const custom = params => normalizeRule({ ...welcome, actions: [{ ...edited, params: { ...edited.params, ...params } }] }).actions[0]
assert.deepEqual(custom({ titleEn: ' ', textEn: '' }), edited)
const bilingual = custom({ titleEn: 'Hello {site}', textEn: 'New message from {site}' })
assert.equal(automationRecipeCopy(welcome.trigger, bilingual, facts).text, 'New message from MoboCom $&')
assert.throws(() => custom({ titleEn: 'Hello {site}', textEn: 'Missing replacement' }))
assert.throws(() => custom({ titleEn: '{site} {site}', textEn: '{site}' }))
const { normalizeEngagement } = source('src/modules/automation/domain/engagement.ts')
const journey = { id: 'template-123', kind: 'birthday', name: 'Test', title: 'سلام {name}', body: 'از {brand}', titleEn: 'Hello {name}', bodyEn: 'From {brand}' }
const saved = normalizeEngagement({ journeys: [journey] }).journeys[0]
assert.equal(engagementNoticeCopy(saved, { name: 'A', brand: 'B' }).bodyEn, 'From B')
assert.throws(() => normalizeEngagement({ journeys: [{ ...journey, bodyEn: 'From {name}' }] }))

const cart = recipe('cart')
assert.match(automationRecipeCopy(cart.trigger, cart.actions[0], facts).text, /MC123 for 5% off for one week/)
assert.equal(automationRecipeCopy(cart.trigger, {
  ...cart.actions[0], params: { ...cart.actions[0].params, percent: '8' },
}, facts), null)
const renewal = recipe('renewal')
assert.equal(automationRecipeCopy(renewal.trigger, renewal.actions[1], facts).text, 'نام, your Plan 1 subscription expires in 4 days. MoboCom $&')
const close = recipe('ticket-close')
assert.match(automationRecipeCopy(close.trigger, close.actions[0], facts).text, /Reply whenever you need to reopen it/)
const daily = recipe('daily')
assert.equal(automationRecipeCopy(daily.trigger, daily.actions[0], facts).text,
  '7 new users · 8 form requests · 9 open tickets · 10 requests awaiting an agent')

const values = { name: 'Author $&', product: 'Exact Product', brand: 'MoboCom' }
for (const kind of ['birthday', 'product-interest', 'segment-offer', 'winback']) {
  const starter = engagementStarterCopy(kind)
  const live = engagementNoticeCopy({ kind, ...starter }, values)
  assert.ok(live.titleEn)
  assert.match(live.bodyEn, /MoboCom/)
  if (kind === 'birthday' || kind === 'winback') assert.match(live.titleEn, /Author \$&/)
  if (kind === 'product-interest') assert.match(live.bodyEn, /Exact Product/)
  const authored = engagementNoticeCopy({ kind, ...starter, body: 'نوشتهٔ سفارشی {name}' }, values)
  assert.equal(authored.bodyFa, 'نوشتهٔ سفارشی Author $&')
  assert.equal(authored.titleEn, '')
  assert.equal(authored.bodyEn, '')
}
console.log('Automation defaults retain translated placeholders, and customized templates retain their authored copy.')
