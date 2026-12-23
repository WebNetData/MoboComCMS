const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'marketing-' + randomUUID().slice(0, 8)
const email = stamp + '@example.invalid'
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/modules/identity/server/admin-guard': {
    adminGuard: async req => req.headers.get('x-fixture-role') === 'marketing'
      ? { admin: { id: 1 } } : { response: Response.json({}, { status: 403 }) },
  },
  '@/extensions/server/modules': { moduleGuard: async () => null, isModuleEnabled: async () => true },
})
const { GET_adminMarketing } = load('src/modules/store/server/http/marketing.ts')
const { formatMoney } = load('src/shared/money/index.ts')
const { deskSearch } = load('src/modules/store/domain/marketing-desk.ts')
const fa = n => String(n).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[+digit])
let userId = 0, productId = 0
async function get(view, filters = {}, status = 200) {
  const url = 'http://localhost/?' + new URLSearchParams({ view, ...filters })
  const result = await GET_adminMarketing(new NextRequest(url, { headers: { 'x-fixture-role': status === 403 ? 'guest' : 'marketing' } }))
  assert.equal(result.status, status)
  return result.json()
}

async function main() {
  const now = new Date(), ago = ms => new Date(+now - ms)
  try {
    const user = await db.user.create({ data: { email, passwordHash: 'synthetic', name: stamp } })
    userId = user.id
    const product = await db.product.create({ data: { slug: stamp + '-a', name: stamp + ' پيك', stock: 0, currency: 'IRT', priceMinor: 12500n } })
    productId = product.id
    const variant = await db.productVariant.create({ data: { productId, sku: stamp + '-variant', name: 'طرح پایه', stock: -1 } })
    const foreign = await db.product.create({ data: { slug: stamp + '-b', name: stamp + ' foreign', currency: 'USD', priceMinor: 199n } })
    await db.stockAlert.createMany({ data: [{ userId, productId, createdAt: ago(5000) }, { userId, productId, variantId: variant.id }] })
    const cart = await db.cart.create({ data: { token: stamp, userId, reminderCount: 1, updatedAt: ago(7_200_000),
      lines: { create: [{ productId, quantity: 2 }, { productId: foreign.id, quantity: 3 }] } } })
    const queue = await get('alerts')
    assert.deepEqual(queue.rows.filter(row => row.productId === productId).map(row => [row.variantId, row.stock, row.waiting]), [[0, 0, 1], [variant.id, -1, 1]])
    assert.equal(deskSearch('پیک', productId, [product.name]), true)
    assert.equal(deskSearch('#' + fa(productId), productId, []), true)
    const snapshot = (await get('carts')).carts.find(row => row.id === cart.id)
    assert.equal(snapshot.items, 5)
    assert.deepEqual(snapshot.estimates, [{ currency: 'IRT', label: formatMoney(25000n, 'IRT', 'fa-IR') }, { currency: 'USD', label: formatMoney(597n, 'USD', 'fa-IR') }])
    assert.equal(snapshot.reminders, 1)

    const card = (tag, data) => db.giftCard.create({ data: { codeHash: stamp + '-' + tag, last4: 'X123', codeEnc: 'synthetic', amountMinor: 50000n, ...data } })
    const direct = await card('direct', { expiresAt: new Date(+now + 86_400_000) })
    const expired = await card('expired', { expiresAt: ago(10_000) })
    await card('purchase', { source: 'PURCHASE', purchaserId: userId, status: 'REDEEMED' })
    await db.giftCard.createMany({ data: Array.from({ length: 31 }, (_, i) => ({
      codeHash: stamp + '-many-' + i, last4: 'T999', amountMinor: 2000n, createdAt: ago(10_000), expiresAt: null,
    })) })
    const allGift = await get('gifts')
    const found = await get('gifts', { q: '#' + fa(direct.id), source: 'ADMIN', status: 'ACTIVE', expiry: 'soon', days: 7 })
    assert.deepEqual(found.rows.map(row => [row.id, row.amount, row.state]), [[direct.id, 50000, 'ACTIVE']])
    assert.equal(found.total, 1)
    assert.deepEqual(found.outstanding, allGift.outstanding)
    assert.equal(Object.keys(found.rows[0]).some(key => /code(Enc|Hash)?$/i.test(key)), false)
    assert.equal((await get('gifts', { q: direct.last4 })).total, 0)
    assert.equal((await get('gifts', { status: 'EXPIRED' })).rows[0].id, expired.id)
    const giftPage = await get('gifts', { expiry: 'none', source: 'ADMIN', sort: 'oldest', page: 900 })
    assert.deepEqual([giftPage.total, giftPage.pages, giftPage.page, giftPage.rows.length], [31, 2, 2, 1])

    await db.loyaltyAccount.create({ data: { userId, balance: 12, lifetime: 100 } })
    await db.loyaltyEntry.createMany({ data: [
      ...Array.from({ length: 31 }, (_, i) => ({ userId, kind: 'BONUS', points: 2, createdAt: ago(20_000), idempotencyKey: stamp + '-plus-' + i })),
      { userId, kind: 'ADMIN', points: -4, createdAt: ago(12_000), idempotencyKey: stamp + '-negative' },
      { userId, kind: 'BONUS', points: 7, createdAt: ago(31 * 86_400_000), idempotencyKey: stamp + '-old' },
    ] })
    const ledgerQuery = { desk: 1, member: fa(userId), kind: 'BONUS', direction: 'positive', days: 7, sort: 'oldest' }
    const first = await get('club', ledgerQuery), last = await get('club', { ...ledgerQuery, page: 12 })
    assert.deepEqual([first.ledger.total, first.recent.length, last.ledger.page, last.recent.length], [31, 30, 2, 1])
    const ids = [...first.recent, ...last.recent].map(row => row.id)
    assert.deepEqual(ids, [...new Set(ids)].sort((a, b) => a - b))
    assert.equal((await get('club', { desk: 1, member: fa(userId), direction: 'negative' })).recent[0].points, -4)
    assert.equal('ledger' in await get('club'), false)
    await get('gifts', {}, 403)
    await get('club', { desk: 1 }, 403)
    assert.equal((await db.giftCard.findUniqueOrThrow({ where: { id: direct.id } })).status, 'ACTIVE')
    assert.equal((await db.loyaltyAccount.findUniqueOrThrow({ where: { userId } })).balance, 12)
    assert.equal(await db.cartReminder.count({ where: { cartId: cart.id } }), 0)
    const clubMocks = {
      '@/platform/database/prisma': { db },
      '@/modules/store/server/marketing/core': {getLoyaltySettings:async()=>settings},
    }
    const clubLoader = require('./connected-source-loader.cjs')(clubMocks)
    const { normalizeLoyalty } = clubLoader('src/modules/store/domain/marketing.ts')
    const settings = normalizeLoyalty({ enabled: false, dailyBonus: 9 })
    const { claimDailyVisit, loyaltyOverview } = clubLoader('src/modules/store/server/marketing/customer-club.ts')
    const { lastDays } = clubLoader('src/shared/time/day.ts')
    const [longAgo, , beforeYesterday, yesterday] = lastDays(5)
    assert.equal((await loyaltyOverview(userId)).daily, null)
    await assert.rejects(claimDailyVisit(userId))
    settings.enabled=true
    await assert.rejects(claimDailyVisit(userId))
    await db.loyaltyEntry.create({data:{userId,kind:'EARN_ORDER',points:1,orderId:userId,idempotencyKey:stamp+'-purchase'}})
    await db.loyaltyEntry.createMany({ data: [longAgo, beforeYesterday, yesterday].map(day => ({
      userId, kind: 'BONUS', points: 9, idempotencyKey: `visit:${userId}:${day}`,
    })) })
    assert.deepEqual((await loyaltyOverview(userId)).daily, { eligible: true, claimed: false, points: 9, streakDays: 2 })
    const visits=await Promise.all(Array.from({length:8},()=>claimDailyVisit(userId)))
    assert.equal(visits.filter(item=>item.claimed).length,1)
    assert.equal(visits.reduce((sum,item)=>sum+item.points,0),9)
    assert.equal((await db.loyaltyAccount.findUniqueOrThrow({where:{userId}})).balance,21)
    assert.equal((await claimDailyVisit(userId)).claimed,false)
    assert.deepEqual((await loyaltyOverview(userId)).daily, { eligible: true, claimed: true, points: 9, streakDays: 3 })
    const {claimPrize,prizeShelf} = load('src/modules/store/server/marketing/prizes.ts')
    const prize={id:stamp,name:'Member',points:15,stock:1,toman:50000,purchases:1}
    const key='store.loyalty.v1'
    const previous=await db.setting.findUnique({where:{key}})
    const value=JSON.stringify({enabled:true,prizes:[prize]})
    await db.setting.upsert({where:{key},create:{key,value},update:{value}})
    const purchaseKey='prize:'+stamp+':'+userId
    try {
      const [item]=await prizeShelf(userId,[prize])
      assert.equal(item.remaining,1)
      // The gift administrator can raise the minimum after the club configured a prize.
      const giftKey='store.giftCards.v1'
      const previousGift=await db.setting.findUnique({where:{key:giftKey}})
      const changedGift=JSON.stringify({minToman:100000})
      try {
        await db.setting.upsert({where:{key:giftKey},create:{key:giftKey,value:changedGift},update:{value:changedGift}})
        await assert.rejects(claimPrize(userId,item))
        const valid={...prize,id:stamp+'-valid',toman:100000}
        assert.deepEqual(await prizeShelf(userId,[prize]),[], 'unredeemable prizes must not be offered')
        assert.deepEqual((await prizeShelf(userId,[prize,valid])).map(row=>row.id),[valid.id])
        const {saveLoyaltySettings}=load('src/modules/store/server/marketing/core.ts')
        await load('src/modules/settings/server.ts').invalidateSettingsCache()
        try {
          const paused=await saveLoyaltySettings({enabled:false,prizes:[prize]})
          assert.equal(paused.enabled,false)
          assert.deepEqual(paused.prizes,[prize])
          await assert.rejects(saveLoyaltySettings({enabled:true,prizes:[prize]}))
        } finally {
          await db.setting.update({where:{key},data:{value}})
        }
      } finally {
        if(previousGift) await db.setting.update({where:{key:giftKey},data:{value:previousGift.value}})
        else await db.setting.deleteMany({where:{key:giftKey,value:changedGift}})
        await load('src/modules/settings/server.ts').invalidateSettingsCache()
      }
      await assert.rejects(claimPrize(userId,{...item,points:1}))
      await assert.rejects(claimPrize(userId,{...item,toman:50001}))
      const broken=require('./connected-source-loader.cjs')({
        '@/platform/database/prisma':{db},
        './gift-cards':{issueClubCard:async()=>{throw Error('synthetic issuance failure')}},
      })('src/modules/store/server/marketing/prizes.ts')
      await assert.rejects(broken.claimPrize(userId,item),/synthetic issuance failure/)
      assert.equal((await db.loyaltyAccount.findUniqueOrThrow({where:{userId}})).balance,21)
      assert.equal(await db.loyaltyEntry.count({where:{idempotencyKey:purchaseKey}}),0)
      const listening=await db.automationRule.create({data:{name:stamp,trigger:'club.prize',enabled:true}})
      const won=await Promise.all(Array.from({length:6},()=>claimPrize(userId,item)))
      assert.equal(won.filter(x=>x.issued).length,1)
      const award=await db.loyaltyEntry.findUniqueOrThrow({where:{idempotencyKey:purchaseKey}})
      const event=await db.automationEvent.findUniqueOrThrow({where:{dedupeKey:'club.prize:'+award.id}})
      assert.equal(event.userId,null)
      assert.deepEqual(JSON.parse(event.payload),{points:15})
      await db.automationRule.delete({where:{id:listening.id}})
      const [after]=await prizeShelf(userId,[prize])
      assert.equal(after.remaining,0)
      assert.equal(after.claimed,true)
      assert.equal((await db.loyaltyAccount.findUniqueOrThrow({where:{userId}})).balance,6)
      const card=await db.giftCard.findUniqueOrThrow({where:{purchaseKey}})
      assert.equal(card.amountMinor,50000n)
      assert.equal(card.purchaserId,userId)
      assert.equal((await db.loyaltyEntry.findUniqueOrThrow({where:{idempotencyKey:purchaseKey}})).kind,'PRIZE')
    } finally {
      if(previous) await db.setting.update({where:{key},data:{value:previous.value}})
      else await db.setting.deleteMany({where:{key,value}})
      const award=await db.loyaltyEntry.findUnique({where:{idempotencyKey:purchaseKey}})
      if(award)await db.automationEvent.deleteMany({where:{dedupeKey:'club.prize:'+award.id}})
      await db.automationRule.deleteMany({where:{name:stamp,trigger:'club.prize'}})
      await db.giftCard.deleteMany({where:{purchaseKey}})
      await db.loyaltyEntry.deleteMany({where:{idempotencyKey:purchaseKey}})
    }
    console.log('Marketing desks: scoped stock, multi-currency estimates, stable gift and loyalty filters, daily bonus concurrency.')
  } finally {
    await db.loyaltyEntry.deleteMany({ where: { idempotencyKey: { startsWith: stamp + '-' } } })
    if (userId) {
      await db.loyaltyEntry.deleteMany({where:{userId,idempotencyKey:{startsWith:'visit:'+userId+':'}}})
      await db.stockAlert.deleteMany({ where: { userId, productId } })
      await db.loyaltyAccount.deleteMany({ where: { userId } })
      await db.cart.deleteMany({ where: { userId, token: stamp } })
    }
    await db.giftCard.deleteMany({ where: { codeHash: { startsWith: stamp + '-' } } })
    await db.product.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.user.deleteMany({ where: { email } })
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
