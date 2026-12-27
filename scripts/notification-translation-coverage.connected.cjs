const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = randomUUID()
const users = []
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/platform/config/env': { authSecret: () => 'fixture-only' },
  '@/modules/content/server/translations/editions': { siteEditions: async () => ({ codes: [...codes] }) },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
})
const codes = load('src/i18n/publication-languages.ts').translatedLocales
const { GET } = load('src/app/api/admin/notifications/route.ts')

async function account(name, options = {}) {
  const { id } = await db.user.create({ data: {
    email: `${stamp}-${name}@example.invalid`, passwordHash: 'fixture-only', ...options,
  } })
  users.push(id)
  return id
}

function read(accountId, params = {}) {
  const query = new URLSearchParams({ view: 'translation-coverage', ...params })
  return GET(new NextRequest('http://localhost/api/admin/notifications?' + query, {
    headers: accountId ? { 'x-fixture-account': String(accountId) } : {},
  }))
}

async function page(actor, params) {
  const response = await read(actor, params)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const data = await response.json()
  assert.doesNotMatch(JSON.stringify(data), /fixture-private|userId|dedupeKey|href|titleEn|bodyFa/)
  assert.deepEqual(data.counts.map(row => row.code), codes)
  assert.equal(data.counts.find(row => row.code === 'en').live, data.english)
  assert.ok(data.counts.filter(row => row.code !== 'en')
    .every(row => row.live === data.localized && row.missing === data.total - row.live))
  return data
}

async function main() {
  const editorRole = await db.role.create({ data: { name: `edition-${stamp}`, permissions: 'cms.pages' } })
  try {
    const admin = await account('admin', { role: 'ADMIN', totpEnabledAt: new Date() })
    const editor = await account('editor', { role: 'ADMIN', roleId: editorRole.id, totpEnabledAt: new Date() })
    const member = await account('member')
    const other = await account('other')
    for (const actor of [undefined, editor, member]) assert.equal((await read(actor)).status, 403)
    for (const invalid of [{ after: '1' }, { after: '2', until: '1' }, { after: '-1' }, { until: '2e3' }]) {
      assert.equal((await read(admin, invalid)).status, 400)
    }

    const start = (await db.userNotification.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? 0
    const fixture = (kind, fields = {}) => ({
      userId: member, kind, dedupeKey: randomUUID(), titleFa: 'متن اصلی', titleEn: 'fixture-private title',
      bodyFa: 'متن بدنه', bodyEn: 'fixture-private body', href: '/dashboard', ...fields,
    })
    await db.userNotification.createMany({ data: Array.from({ length: 496 }, () => fixture('HOSTING')) })
    await db.userNotification.createMany({ data: [
      fixture('HOSTING', { titleEn: ' \t\n' }),
      fixture('HOSTING', { titleEn: 'متن اصلی ' }),
      fixture('ORDER_STATUS', { titleEn: 'Separate title', bodyEn: 'متن بدنه' }),
      fixture('ORDER_STATUS', { expiresAt: new Date(0) }),
      fixture('ORDER_STATUS', { userId: other, bodyEn: '', bodyFa: '' }),
      fixture('FOLLOWED_UPDATE', { href: '/music/fixture-private' }),
      fixture('__proto__'),
    ] })
    const ceiling = (await db.userNotification.findFirstOrThrow({ orderBy: { id: 'desc' }, select: { id: true } })).id
    const first = await page(admin, { after: start, until: ceiling })
    assert.equal(first.until, ceiling)
    assert.equal(first.total, 499, 'expired rows occupy a cursor position without entering totals')
    assert.equal(first.english, 496)
    assert.ok(first.nextAfter > start && first.nextAfter < ceiling)
    const hosting = first.modules.find(row => row.id === 'hosting')
    assert.deepEqual({ total: hosting.total, english: hosting.english }, { total: 498, english: 496 })

    const later = await db.userNotification.create({ data: fixture('HOSTING') })
    const remaining = await page(admin, { after: first.nextAfter, until: first.until })
    assert.deepEqual(remaining.modules.map(row => row.id).sort(), ['music', 'other', 'store'])
    assert.equal(remaining.nextAfter, null)
    assert.equal(remaining.total, 3)
    assert.equal(remaining.english, 3)
    assert.equal((await page(admin)).until, later.id, 'a new scan sees newly stored notices')
    assert.equal(await db.userNotification.count({ where: { userId: { in: [member, other] } } }), 504)

    const { supportNoticeCopy, supportReply, supportAttention } = load('src/modules/notifications/domain/support-notice-copy.ts')
    const reply = fixture(supportReply.kind, {
      href: '/dashboard/tickets/42', titleFa: supportReply.title, titleEn: 'Support replied to your ticket',
      bodyFa: supportReply.bodyPrefix + '42' + supportReply.bodySuffix, bodyEn: 'Ticket #42 has a new reply.',
    })
    const due = fixture(supportAttention.kind, {
      titleFa: supportAttention.due, titleEn: 'Ticket first response is due soon', bodyFa: '', bodyEn: '', href: '/admin/tickets/42',
    })
    const overdue = { ...due, dedupeKey: randomUUID(), titleFa: supportAttention.overdue, titleEn: 'Ticket first response is overdue' }
    const custom = { ...reply, dedupeKey: randomUUID(), bodyFa: 'متن آزاد مشتری' }
    const badPath = { ...reply, dedupeKey: randomUUID(), href: '/dashboard/tickets/43' }
    const legacy = { ...due, dedupeKey: randomUUID(), bodyEn: 'Legacy free text' }
    const expired = { ...reply, dedupeKey: randomUUID(), expiresAt: new Date(0) }
    for (const locale of codes.filter(code => code !== 'en')) {
      const current = supportNoticeCopy(reply, locale)
      assert.equal(current.lang.toLowerCase(), locale)
      assert.match(current.body, /42/)
      assert.notEqual(current.title, reply.titleFa)
      assert.notEqual(current.title, reply.titleEn)
      assert.notEqual(supportNoticeCopy(due, locale).title, supportNoticeCopy(overdue, locale).title)
      for (const record of [custom, badPath, legacy]) assert.equal(supportNoticeCopy(record, locale), undefined)
    }
    await db.userNotification.createMany({ data: [reply, due, overdue, custom, badPath, legacy, expired] })
    const support = await page(admin, { after: later.id, until: (await page(admin)).until })
    assert.equal(support.total, 6)
    assert.equal(support.localizedSupport, 3)
    const [module] = support.modules
    assert.deepEqual({ id: module.id, total: module.total, localizedSupport: module.localizedSupport }, { id: 'support', total: 6, localizedSupport: 3 })
    assert.equal(support.localized, 3)
    const { cloudNoticeCopy, cloudResultNotice } = load('src/modules/notifications/domain/cloud-notice-copy.ts')
    const originals = cloudResultNotice.bodies.map(bodyFa => fixture(cloudResultNotice.kind, {
      href: '/cloud/dashboard/services/42', titleFa: cloudResultNotice.title, bodyFa, titleEn: '', bodyEn: '',
    }))
    const invalid = [
      { ...originals[0], dedupeKey: randomUUID(), href: '/dashboard/services/42' },
      { ...originals[0], dedupeKey: randomUUID(), bodyFa: 'متن آزاد' },
      { ...originals[0], dedupeKey: randomUUID(), kind: 'ORDER_STATUS' },
      { ...originals[0], dedupeKey: randomUUID(), titleFa: 'عنوان سفارشی' },
      { ...originals[0], dedupeKey: randomUUID(), href: '/cloud/dashboard/services/42\n' },
    ]
    for (const locale of codes.filter(code => code !== 'en')) {
      const translations = originals.map(row => cloudNoticeCopy(row, locale))
      assert.equal(new Set(translations.map(row => row.body)).size, originals.length)
      for (const [index, row] of translations.entries()) {
        assert.equal(row.lang.toLowerCase(), locale)
        assert.notEqual(row.title, originals[index].titleFa)
        assert.notEqual(row.body, originals[index].bodyFa)
      }
      for (const row of invalid) assert.equal(cloudNoticeCopy(row, locale), undefined)
    }
    const { hostingRenewalNoticeCopy } = load('src/modules/notifications/domain/hosting-renewal-notice-copy.ts')
    const serviceLabel = 'سرویس آزمایشی ($&) {days}'
    const serviceTerm = '2030-01-02T03:04:05.000Z'
    const scheduledRenewal = (id, instruction) => fixture('HOSTING', {
      dedupeKey: `hosting:${id}:due:3:${serviceTerm}`, href: `/dashboard/services/${id}`,
      titleFa: 'زمان تمدید سرویس نزدیک است', titleEn: '', bodyEn: '',
      bodyFa: `۳ روز تا سررسید «${serviceLabel}» مانده است. ${instruction}`,
    })
    const manualRenewal = (id, status) => fixture('HOSTING', {
      dedupeKey: `hosting:${id}:due:manual:${serviceTerm}`, href: `/cloud/dashboard/services/${id}`,
      titleFa: 'یادآوری تمدید سرویس', titleEn: '', bodyEn: '',
      bodyFa: `«${serviceLabel}» · ${status}. برای پیگیری تمدید، جزئیات سرویس را ببینید.`,
    })
    const renewalNotices = [
      scheduledRenewal(401, 'از کیف پول تمدید می‌شود؛ موجودی را بررسی کنید.'),
      scheduledRenewal(402, 'از صفحهٔ سرویس تمدید کنید.'),
      manualRenewal(403, 'سررسید سرویس نزدیک است'), manualRenewal(404, 'سررسید سرویس گذشته است'),
    ]
    const mismatchedRenewals = [
      { ...manualRenewal(405, 'سررسید سرویس گذشته است'), href: '/cloud/dashboard/services/406' },
      { ...scheduledRenewal(406, 'از صفحهٔ سرویس تمدید کنید.'), dedupeKey: `hosting:406:due:7:${serviceTerm}` },
      { ...manualRenewal(407, 'سررسید سرویس نزدیک است'), titleFa: 'متن سفارشی' },
      { ...scheduledRenewal(408, 'از صفحهٔ سرویس تمدید کنید.'), href: '/dashboard/services/408\n' },
      { ...manualRenewal(409, 'سررسید سرویس نزدیک است'), dedupeKey: 'hosting:409:due:manual:invalid' },
    ]
    for (const locale of codes) {
      const translations = renewalNotices.map(row => hostingRenewalNoticeCopy(row, locale))
      assert.equal(new Set(translations.map(row => row.body)).size, renewalNotices.length)
      for (const row of translations) {
        assert.equal(row.lang.toLowerCase(), locale)
        assert.ok(row.body.includes(serviceLabel))
      }
      assert.ok(translations[0].body.includes((3).toLocaleString(translations[0].lang)))
      for (const row of mismatchedRenewals) assert.equal(hostingRenewalNoticeCopy(row, locale), undefined)
    }
    const domainName = 'نمونه.ایران'
    const domainReminder = (id, count, wallet) => fixture('HOSTING', {
      dedupeKey: `domain:${id}:due:${count}:${serviceTerm}`, href: `/dashboard/domains/${id}`,
      titleFa: 'زمان تمدید دامنه نزدیک است', titleEn: '', bodyEn: '',
      bodyFa: `${count.toLocaleString('fa-IR')} روز تا انقضای ${domainName} مانده است.${wallet ? ' از کیف پول تمدید می‌شود؛ موجودی را بررسی کنید.' : ''}`,
    })
    const domainExpiry = id => fixture('HOSTING', {
      dedupeKey: `domain:${id}:expired:${serviceTerm}`, href: `/dashboard/domains/${id}`,
      titleFa: 'دامنهٔ شما منقضی شد', titleEn: '', bodyEn: '',
      bodyFa: `${domainName} منقضی شد. هرچه زودتر تمدید کنید تا از دست نرود.`,
    })
    const domainNotices = [domainReminder(411, 1, false), domainReminder(412, 120, true), domainExpiry(413)]
    const invalidDomains = [
      { ...domainExpiry(414), href: '/dashboard/domains/413' },
      { ...domainReminder(415, 10, true), dedupeKey: `domain:415:due:7:${serviceTerm}` },
      { ...domainExpiry(416), bodyFa: `${domainName}\n${domainExpiry(416).bodyFa}` },
      { ...domainExpiry(417), dedupeKey: 'domain:417:expired:invalid' },
      domainReminder(418, 121, false),
    ]
    for (const locale of codes) {
      const translations = domainNotices.map(row => hostingRenewalNoticeCopy(row, locale))
      assert.equal(new Set(translations.map(row => row.body)).size, domainNotices.length)
      assert.ok(translations.every(row => row.lang.toLowerCase() === locale && row.body.includes(domainName)))
      assert.ok(translations[1].body.includes((120).toLocaleString(translations[1].lang)))
      for (const row of invalidDomains) assert.equal(hostingRenewalNoticeCopy(row, locale), undefined)
    }
    assert.match(hostingRenewalNoticeCopy(domainNotices[1], 'en').body, /Check your wallet balance/)
    assert.doesNotMatch(hostingRenewalNoticeCopy(domainNotices[0], 'en').body, /wallet/)
    await db.userNotification.createMany({ data: [...originals, ...invalid, ...renewalNotices, ...mismatchedRenewals, ...domainNotices, ...invalidDomains,
      { ...originals[0], dedupeKey: randomUUID(), expiresAt: new Date(0) },
      { ...manualRenewal(410, 'سررسید سرویس گذشته است'), expiresAt: new Date(0) },
      { ...domainExpiry(419), expiresAt: new Date(0) },
    ] })
    const cloud = await page(admin, { after: support.until, until: (await page(admin)).until })
    assert.equal(cloud.total, 27)
    assert.equal(cloud.localizedSupport, 0)
    assert.equal(cloud.localized, 12)
    assert.equal(cloud.modules.find(row => row.id === 'hosting').localized, 12)
    assert.equal(cloud.modules.find(row => row.id === 'hosting').english, 7)
    const { cloudResourceNoticeCopy } = load('src/modules/notifications/domain/cloud-resource-notice-copy.ts')
    const resource = (id, kind, titleFa, bodyFa) => fixture('HOSTING', {
      href: `/cloud/dashboard/services/${id}`, titleFa, bodyFa, titleEn: '', bodyEn: '',
      dedupeKey: `hosting:resource-${kind}:${id}:${'a'.repeat(64)}:2026-12${kind === 'traffic' ? '' : '-25'}`,
    })
    const resourceNotices = [
      ...[['cpu', 'پردازنده'], ['memory', 'حافظه'], ['disk', 'فضای دیسک اصلی'], ['disk', 'فضای دیسک حساب']].map(([key, label], index) =>
        resource(420 + index, key, `مصرف بالای ${label} در سرویس`, `مصرف ${label} در دو استعلام دوره‌ای متوالی به ۹۰٪ یا بیشتر رسید.`)),
      resource(424, 'traffic', 'هشدار مصرف ترافیک حساب', 'ترافیک حساب در دو استعلام دوره‌ای متوالی به ۱۰۰٪ یا بیشتر از سهمیهٔ ماهانهٔ cPanel رسید.'),
      resource(425, 'traffic', 'هشدار ترافیک خروجی سرویس', 'ترافیک خروجی در دو استعلام دوره‌ای متوالی به ۱٪ یا بیشتر از سهمیهٔ گزارش‌شدهٔ هتزنر رسید.'),
      resource(426, 'bandwidth', 'هشدار سرعت ارسال سرویس', 'میانگین سرعت ارسال در دو بازهٔ متوالی به ۷۸٪ یا بیشتر از سرعت پورت پلن (۱٬۰۰۰ مگابیت‌برثانیه) رسید.'),
    ]
    const wrongService = resource(427, 'cpu', resourceNotices[0].titleFa, resourceNotices[0].bodyFa)
    const wrongThreshold = resource(428, 'traffic', resourceNotices[4].titleFa, resourceNotices[4].bodyFa.replace('۱۰۰', '۱۰۱'))
    const wrongBody = resource(429, 'bandwidth', resourceNotices[6].titleFa, resourceNotices[6].bodyFa + '\n')
    const wrongKey = resource(430, 'memory', resourceNotices[0].titleFa, resourceNotices[0].bodyFa)
    const invalidResources = [{ ...wrongService, href: '/cloud/dashboard/services/420' }, wrongThreshold, wrongBody, wrongKey]
    for (const locale of codes.filter(code => code !== 'en')) {
      const translations = resourceNotices.map(row => cloudResourceNoticeCopy(row, locale))
      const lang = translations[0].lang
      assert.equal(lang.toLowerCase(), locale)
      assert.equal(new Set(translations.map(row => row.title)).size, resourceNotices.length)
      translations.forEach((row, index) => {
        const percent = [90, 90, 90, 90, 100, 1, 78][index]
        assert.ok(row.body.includes(new Intl.NumberFormat(lang, { style: 'percent' }).format(percent / 100)))
        assert.doesNotMatch(row.body, /\{(?:percent|port)\}/)
      })
      assert.ok(translations.at(-1).body.includes((1000).toLocaleString(lang)))
      for (const row of invalidResources) assert.equal(cloudResourceNoticeCopy(row, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...resourceNotices, ...invalidResources] })
    const resourceReport = await page(admin, { after: cloud.until, until: (await page(admin)).until })
    assert.equal(resourceReport.total, 11)
    assert.equal(resourceReport.localized, 7)
    assert.equal(resourceReport.modules.find(row => row.id === 'hosting').localized, 7)

    const { nameserverNoticeCopy } = load('src/modules/notifications/domain/cloud-nameserver-notice-copy.ts')
    const nameserver = (id, name) => fixture('HOSTING', {
      href: `/cloud/dashboard/domains/${id}`, dedupeKey: `cloud-result:${randomUUID()}`,
      titleFa: 'نیم‌سرورها در ثبت‌کننده اعمال شدند', titleEn: 'Registrar nameservers updated',
      bodyFa: `ثبت‌کننده تغییر نیم‌سرورهای ${name} را تأیید کرد.`,
      bodyEn: `The registrar confirmed the nameserver change for ${name}.`,
    })
    const registrarDomains = ['xn--mgbh0fb.xn--mgba3a4f16a', 'نمونه.ایران']
    const confirmedNameservers = registrarDomains.map((name, index) => nameserver(index + 510, name))
    const noticesWithWrongEnvelope = [
      { ...nameserver(512, 'sample.example'), href: '/cloud/dashboard/services/512' },
      { ...nameserver(513, 'sample.example'), href: '/cloud/dashboard/domains/513?mode=all' },
      { ...nameserver(514, 'sample.example'), dedupeKey: 'cloud-result:514' },
      { ...nameserver(515, 'sample.example'), titleFa: 'یادداشت کارشناس' },
      nameserver(516, 'sample..example'),
      nameserver(517, 'sample.example/path'),
      nameserver(518, 'sample.example\nother'),
    ]
    for (const locale of codes) {
      const translations = confirmedNameservers.map(row => nameserverNoticeCopy(row, locale))
      translations.forEach((result, index) => {
        assert.ok(result?.body.includes(registrarDomains[index]), locale)
        assert.equal(result.lang.toLowerCase(), locale)
        assert.equal(result.body.includes('{domain}'), false)
      })
      assert.equal(translations[0].title === 'Registrar nameservers updated', locale === 'en')
      for (const row of noticesWithWrongEnvelope) assert.equal(nameserverNoticeCopy(row, locale), undefined, locale)
    }
    await db.userNotification.createMany({ data: [
      ...confirmedNameservers, ...noticesWithWrongEnvelope,
      { ...nameserver(519, 'expired.example'), expiresAt: new Date(0) },
    ] })
    const nameserverReport = await page(admin, { after: resourceReport.until, until: (await page(admin)).until })
    assert.equal(nameserverReport.total, confirmedNameservers.length + noticesWithWrongEnvelope.length)
    assert.equal(nameserverReport.localized, confirmedNameservers.length)
    assert.equal(nameserverReport.modules.find(row => row.id === 'hosting').localized, confirmedNameservers.length)

    const manualNameserver = (id, name, english = {}) => fixture('HOSTING', {
      href: `/dashboard/domains/${id}`, dedupeKey: `domain:${id}:task:11`,
      titleFa: 'تغییر نیم‌سرور ثبت شد', titleEn: 'Nameserver change recorded',
      bodyFa: `کارشناس اعمال نیم‌سرورهای ${name} را تأیید کرد.`, bodyEn: '', ...english,
    })
    const manualNotices = [
      manualNameserver(520, registrarDomains[0], { bodyEn: `A specialist confirmed that the nameservers for ${registrarDomains[0]} were applied.` }),
      manualNameserver(521, registrarDomains[1]),
    ]
    const invalidManual = [
      { ...manualNameserver(522, 'sample.example'), href: '/dashboard/domains/521' },
      { ...manualNameserver(523, 'sample.example'), href: '/cloud/dashboard/domains/523' },
      { ...manualNameserver(524, 'sample.example'), dedupeKey: `cloud-result:${randomUUID()}` },
      { ...manualNameserver(525, 'sample.example'), bodyFa: 'کارشناس توضیحات دیگری ثبت کرد.' },
      { ...manualNameserver(526, 'sample.example'), dedupeKey: 'domain:526:task:11\n' },
    ]
    for (const locale of codes) {
      manualNotices.forEach((row, index) => {
        const copy = nameserverNoticeCopy(row, locale)
        assert.ok(copy?.body.includes(registrarDomains[index]), locale)
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.notEqual(copy.title, nameserverNoticeCopy(confirmedNameservers[index], locale).title)
      })
      for (const row of invalidManual) assert.equal(nameserverNoticeCopy(row, locale), undefined, locale)
    }
    assert.equal(nameserverNoticeCopy(manualNotices[0], 'en').body, manualNotices[0].bodyEn)
    assert.equal(nameserverNoticeCopy(manualNotices[1], 'en').body, `A specialist confirmed that the nameservers for ${registrarDomains[1]} were applied.`)
    await db.userNotification.createMany({ data: [
      ...manualNotices, ...invalidManual,
      { ...manualNameserver(527, 'expired.example'), expiresAt: new Date(0) },
    ] })
    const manualReport = await page(admin, { after: nameserverReport.until, until: (await page(admin)).until })
    assert.deepEqual([manualReport.total, manualReport.localized, manualReport.english],
      [manualNotices.length + invalidManual.length, manualNotices.length, manualNotices.length])
    assert.equal(manualReport.modules.find(row => row.id === 'hosting').localized, manualNotices.length)
    console.log('Nameserver notice coverage: registrar and manual confirmations in 25 locales, legacy English, retained totals and rejected mismatches passed.')

    const { dnsRecordNoticeCopy, dnsRecordNoticeSource } = load('src/modules/notifications/domain/dns-record-notice-copy.ts')
    const reviewCopy = (id, titleFa, bodyFa) => fixture('HOSTING', {
      href: `/dashboard/domains/${id}`, dedupeKey: `domain:${id}:task:11`, titleFa,
      bodyFa, bodyEn: '', titleEn: titleFa === 'درخواست رکورد DNS رد شد' ? 'DNS record request rejected' : 'DNS record change recorded',
    })
    const reviewedDomain = 'نمونه.ایران'
    const reviewNote = 'اصل یادداشت · $&\nخط دوم <به‌صورت متن>'
    const appliedRecord = reviewCopy(530, 'اعمال رکورد DNS تأیید شد', reviewedDomain)
    const rejectedRecord = reviewCopy(531, 'درخواست رکورد DNS رد شد', reviewedDomain + ' · ' + reviewNote)
    const notedRecord = {
      ...reviewCopy(532, 'اعمال رکورد DNS تأیید شد', reviewedDomain + ' · ' + reviewNote),
      ...dnsRecordNoticeSource('applied', reviewedDomain, reviewNote),
    }
    const invalidReviews = [
      { ...reviewCopy(533, appliedRecord.titleFa, reviewedDomain), href: '/dashboard/domains/530' },
      { ...reviewCopy(534, rejectedRecord.titleFa, reviewedDomain + ' · ' + reviewNote), dedupeKey: 'domain:534:task:11:suffix' },
      reviewCopy(535, rejectedRecord.titleFa, reviewedDomain),
      reviewCopy(536, appliedRecord.titleFa, 'not a domain'),
      reviewCopy(537, appliedRecord.titleFa, reviewedDomain + ' · '),
      { ...reviewCopy(538, appliedRecord.titleFa, reviewedDomain), href: '/dashboard/domains/538?tab=dns' },
    ]
    for (const locale of codes) {
      const applied = dnsRecordNoticeCopy(appliedRecord, locale)
      const rejected = dnsRecordNoticeCopy(rejectedRecord, locale)
      assert.equal(applied?.lang.toLowerCase(), locale)
      assert.ok(applied.body.includes(reviewedDomain) && rejected?.body.includes(reviewedDomain), locale)
      assert.notEqual(applied.title, rejected.title)
      assert.equal(applied.note, undefined)
      assert.equal(rejected.note, reviewNote)
      assert.equal(dnsRecordNoticeCopy(notedRecord, locale)?.note, reviewNote)
      assert.ok(!rejected.body.includes(reviewNote))
      for (const row of invalidReviews) assert.equal(dnsRecordNoticeCopy(row, locale), undefined, locale)
    }
    assert.equal(notedRecord.bodyEn, `The DNS record change for ${reviewedDomain} was recorded. · ${reviewNote}`)
    await db.userNotification.createMany({ data: [
      appliedRecord, rejectedRecord, notedRecord, ...invalidReviews,
      { ...reviewCopy(539, appliedRecord.titleFa, reviewedDomain), expiresAt: new Date(0) },
    ] })
    const dnsRecordReport = await page(admin, { after: manualReport.until, until: (await page(admin)).until })
    assert.deepEqual([dnsRecordReport.total, dnsRecordReport.localized, dnsRecordReport.english],
      [3 + invalidReviews.length, 3, 3])
    assert.equal(dnsRecordReport.modules.find(row => row.id === 'hosting').localized, 3)
    assert.ok(!JSON.stringify(dnsRecordReport).includes(reviewedDomain))
    console.log('DNS record review notice coverage: both decisions in 25 locales, exact note, bound destination, and aggregate privacy passed.')

    const { domainOrderNoticeCopy, domainCancellationNoticeSource } = load('src/modules/notifications/domain/domain-order-notice-copy.ts')
    const orderNotice = (id, stage, titleFa, bodyFa, bodyEn = '') => fixture('HOSTING', {
      href: `/dashboard/domains/${id}`, dedupeKey: `domain:${id}:${stage}`, titleFa, bodyFa, bodyEn, titleEn: '',
    })
    const orderName = 'فروشگاه.ایران'
    const registration = orderNotice(540, 'received', 'سفارش دامنه ثبت شد', `${orderName} در حال ثبت است. پس از تکمیل اطلاع می‌دهیم.`)
    const moving = orderNotice(541, 'received', 'سفارش دامنه ثبت شد', `${orderName} در حال انتقال است. پس از تکمیل اطلاع می‌دهیم.`)
    const active = orderNotice(542, 'active', 'دامنهٔ شما فعال شد', `${orderName} ثبت شد و تا ۱۰ اسفند ۱۴۰۶ اعتبار دارد.`,
      `${orderName} is active and valid until 29 February 2028.`)
    const cancellationReason = 'متن اصلی · $&\nخط بعد'
    const cancellation = { ...orderNotice(543, 'cancelled'), ...domainCancellationNoticeSource(orderName, cancellationReason, true) }
    const legacyCancellation = orderNotice(544, 'cancelled', 'سفارش دامنه لغو شد',
      `${orderName} ثبت نشد: ${cancellationReason}. مبلغ به کیف پول شما برگشت.`)
    const orderFixtures = [registration, moving, active, cancellation, legacyCancellation]
    const invalidOrders = [
      { ...registration, href: '/dashboard/domains/541' },
      { ...moving, dedupeKey: 'domain:541:active' },
      { ...active, bodyEn: active.bodyEn.replace('2028', '2027') },
      { ...active, bodyEn: active.bodyEn.replace('29 February', '31 April') },
      { ...active, bodyEn: active.bodyEn.replace(orderName, 'other.example') },
      { ...legacyCancellation, bodyFa: legacyCancellation.bodyFa + '\n' },
    ].map((row, index) => {
      const id = 545 + index
      return { ...row, dedupeKey: row.dedupeKey.replace(/^domain:[0-9]+:/, `domain:${id}:`),
        href: index ? `/dashboard/domains/${id}` : row.href }
    })
    for (const locale of codes) {
      const [registered, transferred, activated, refunded, historical] = orderFixtures.map(row => domainOrderNoticeCopy(row, locale))
      for (const copy of [registered, transferred, activated, refunded, historical]) assert.equal(copy?.lang.toLowerCase(), locale)
      assert.notEqual(registered.body, transferred.body)
      const expectedDate = new Intl.DateTimeFormat(activated.lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date('2028-02-29T00:00:00.000Z'))
      assert.ok(activated.body.includes(expectedDate) && activated.body.includes(orderName))
      assert.equal(refunded.note, cancellationReason)
      assert.equal(historical.note, cancellationReason)
      assert.notEqual(refunded.body, historical.body)
      for (const row of invalidOrders) assert.equal(domainOrderNoticeCopy(row, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...orderFixtures, ...invalidOrders] })
    const domainOrderReport = await page(admin, { after: dnsRecordReport.until, until: (await page(admin)).until })
    assert.deepEqual([domainOrderReport.total, domainOrderReport.localized, domainOrderReport.english],
      [orderFixtures.length + invalidOrders.length, orderFixtures.length, orderFixtures.length])
    assert.ok(!JSON.stringify(domainOrderReport).includes(orderName))
    console.log('Domain order notices: 25 locales, registration/transfer, leap date, refund copy and original note passed.')

    const { domainRenewalNoticeCopy } = load('src/modules/notifications/domain/domain-renewal-notice-copy.ts')
    const pendingRenewal = orderNotice(560, 'renewed:100', 'تمدید دامنه در انتظار ثبت است',
      `سررسید ${orderName} در موبوکام تا ۱۰ اسفند ۱۴۰۶ به‌روزرسانی شد. ثبت تمدید در رجیستری در انتظار تأیید است.`,
      `The local expiry for ${orderName} is now 29 February 2028. Registry renewal is awaiting confirmation.`)
    const renewalNote = 'جزئیات ثبت · $&\nخط دوم'.padEnd(500, 'م')
    const confirmedRenewal = orderNotice(561, 'task:101', 'درخواست دامنه انجام شد',
      `تمدید ۱ ساله در رجیستری برای ${orderName} انجام شد. ${renewalNote}`)
    const failedRenewal = orderNotice(562, 'renew-failed:2028-02-28T00:00:00.000Z', 'تمدید خودکار دامنه انجام نشد',
      `${orderName}: موجودی کیف پول کافی نبود. کیف پول را شارژ کنید یا دستی تمدید کنید.`)
    const paymentRenewal = orderNotice(563, 'renew-failed:2028-02-28T00:00:00.000Z', failedRenewal.titleFa,
      `${orderName}: پرداخت از کیف پول تکمیل نشد. کیف پول را بررسی کنید یا دستی تمدید کنید.`)
    const legacyPaymentRenewal = { ...paymentRenewal, dedupeKey: paymentRenewal.dedupeKey.replace(':563:', ':564:'),
      href: '/dashboard/domains/564', bodyFa: paymentRenewal.bodyFa.replace('بررسی', 'شارژ') }
    const renewals = [pendingRenewal, confirmedRenewal, failedRenewal, paymentRenewal, legacyPaymentRenewal]
    const invalidRenewals = [
      { ...pendingRenewal, bodyEn: pendingRenewal.bodyEn.replace('2028', '2027') },
      { ...pendingRenewal, bodyEn: pendingRenewal.bodyEn.replace(orderName, 'other.example') },
      { ...confirmedRenewal, bodyFa: confirmedRenewal.bodyFa.replace('تمدید ۱ ساله در رجیستری', 'درخواست کد انتقال') },
      { ...paymentRenewal, href: '/dashboard/domains/560' },
      { ...failedRenewal, bodyFa: failedRenewal.bodyFa + '\n' },
      { ...failedRenewal, dedupeKey: failedRenewal.dedupeKey.replace('2028-02-28T00:00:00.000Z', 'invalid') },
      { ...confirmedRenewal, bodyFa: confirmedRenewal.bodyFa + 'م' },
    ].map((row, index) => {
      const id = 565 + index
      return { ...row, dedupeKey: row.dedupeKey.replace(/^domain:[0-9]+:/, `domain:${id}:`),
        href: index === 3 ? row.href : `/dashboard/domains/${id}` }
    })
    for (const locale of codes) {
      const [pending, confirmed, insufficient, failed, legacy] = renewals.map(row => domainRenewalNoticeCopy(row, locale))
      for (const copy of [pending, confirmed, insufficient, failed, legacy]) {
        assert.equal(copy?.lang.toLowerCase(), locale)
        assert.ok(copy.body.includes(orderName))
      }
      const date = new Intl.DateTimeFormat(pending.lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date('2028-02-29T00:00:00.000Z'))
      assert.ok(pending.body.includes(date))
      assert.equal(confirmed.note, renewalNote)
      assert.notEqual(pending.title, confirmed.title)
      assert.notEqual(insufficient.body, failed.body)
      assert.deepEqual(failed, legacy)
      for (const row of invalidRenewals) assert.equal(domainRenewalNoticeCopy(row, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...renewals, ...invalidRenewals] })
    const domainRenewalReport = await page(admin, { after: domainOrderReport.until, until: (await page(admin)).until })
    assert.deepEqual([domainRenewalReport.total, domainRenewalReport.localized, domainRenewalReport.english],
      [renewals.length + invalidRenewals.length, renewals.length, renewals.length])
    assert.ok(!JSON.stringify(domainRenewalReport).includes(renewalNote) && !JSON.stringify(domainRenewalReport).includes(orderName))
    console.log('Domain renewal notices: 25 locales, local date, registry confirmation, original note, low balance and payment failure passed.')

    const { domainTransferNoticeCopy, domainTransferNoticeSource } = load('src/modules/notifications/domain/domain-transfer-notice-copy.ts')
    const transferSaved = { ...orderNotice(580, 'task:100'), ...domainTransferNoticeSource(orderName, true) }
    const transferClosed = { ...orderNotice(581, 'task:101'), ...domainTransferNoticeSource(orderName, false) }
    const legacyBody = `درخواست کد انتقال برای ${orderName} انجام شد.`
    const legacySaved = orderNotice(582, 'task:102', 'درخواست دامنه انجام شد', legacyBody + ' کد در صفحهٔ دامنه قابل مشاهده است.')
    const legacyClosed = orderNotice(583, 'task:103', 'درخواست دامنه انجام شد', legacyBody)
    const transferNotices = [transferSaved, transferClosed, legacySaved, legacyClosed]
    const invalidTransfers = [
      { ...legacySaved, dedupeKey: 'domain:584:task:104', href: '/dashboard/domains/585' },
      orderNotice(585, 'task:105', legacySaved.titleFa, legacyBody + ' synthetic-sensitive-extra'),
      orderNotice(586, 'renewed:106', transferSaved.titleFa, transferSaved.bodyFa),
      orderNotice(587, 'task:107', legacyClosed.titleFa, legacyBody + '\n'),
    ]
    for (const locale of [...codes, 'fa']) {
      const [saved, closed, historicalSaved, historicalClosed] = transferNotices.map(row => domainTransferNoticeCopy(row, locale))
      for (const copy of [saved, closed, historicalSaved, historicalClosed]) {
        assert.equal(copy?.lang.toLowerCase(), locale)
        assert.ok(copy.body.includes(orderName))
      }
      assert.deepEqual(saved, historicalSaved)
      assert.deepEqual(closed, historicalClosed)
      assert.notEqual(saved.body, closed.body)
      for (const row of invalidTransfers) assert.equal(domainTransferNoticeCopy(row, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...transferNotices, ...invalidTransfers] })
    const transferReport = await page(admin, { after: domainRenewalReport.until, until: (await page(admin)).until })
    assert.deepEqual([transferReport.total, transferReport.localized, transferReport.english],
      [transferNotices.length + invalidTransfers.length, transferNotices.length, transferNotices.length])
    assert.doesNotMatch(JSON.stringify(transferReport), /synthetic-sensitive-extra/)
    assert.ok(!JSON.stringify(transferReport).includes(orderName))
    console.log('Domain transfer notices: 25 target locales and Persian, saved and no-code completions, legacy parity and aggregate privacy passed.')

    const { storeNoticeCopy, stockBackNotice, priceDropNotice } = load('src/modules/notifications/domain/store-notice-copy.ts')
    const name = 'کالای آزمایشی ($&) {price}'
    const amount = '۱۲۳٬۴۵۶ تومان'
    const stock = fixture(stockBackNotice.kind, {
      href: '/products/fixture?variant=42', titleFa: `«${name}» موجود شد`, bodyFa: stockBackNotice.body,
    })
    const price = fixture(priceDropNotice.kind, {
      href: '/products/fixture', titleFa: `قیمت ${name} کاهش یافت`,
      bodyFa: priceDropNotice.bodyPrefix + name + priceDropNotice.bodyMiddle + amount + priceDropNotice.bodySuffix,
    })
    const invalidStore = [
      { ...stock, href: '/products/fixture?variant=0' }, { ...stock, bodyFa: 'متن آزاد' },
      { ...stock, titleFa: stock.titleFa + '\n' }, { ...price, href: '/products/fixture?variant=42' },
      { ...price, bodyFa: price.bodyFa.replace(name, 'کالای دیگر') },
      { ...price, bodyFa: price.bodyFa.replace(amount, '') }, { ...price, bodyFa: price.bodyFa + '\n' },
    ].map(row => ({ ...row, dedupeKey: randomUUID() }))
    for (const locale of codes.filter(code => code !== 'en')) {
      const localizedStock = storeNoticeCopy(stock, locale)
      const localizedPrice = storeNoticeCopy(price, locale)
      assert.equal(localizedStock.lang.toLowerCase(), locale)
      assert.equal(localizedPrice.lang.toLowerCase(), locale)
      assert.ok(localizedStock.title.includes(name))
      assert.ok(localizedPrice.title.includes(name) && localizedPrice.body.includes(name) && localizedPrice.body.includes(amount))
      assert.notEqual(localizedStock.body, stock.bodyFa)
      assert.notEqual(localizedPrice.body, price.bodyFa)
      for (const row of invalidStore) assert.equal(storeNoticeCopy(row, locale), undefined)
    }
    await db.userNotification.createMany({ data: [stock, price, ...invalidStore, { ...price, dedupeKey: randomUUID(), expiresAt: new Date(0) }] })
    const store = await page(admin, { after: transferReport.until, until: (await page(admin)).until })
    assert.equal(store.total, 2 + invalidStore.length)
    assert.equal(store.localizedSupport, 0)
    assert.equal(store.localized, 2)
    assert.equal(store.modules.find(row => row.id === 'store').localized, 2)
    const { DEFAULT_RECOVERY } = load('src/modules/store/domain/marketing.ts')
    const { cartReminderBody, cartReminderNotice, localizedCartReminder } = load('src/modules/notifications/domain/cart-reminder-copy.ts')
    const cart = (bodyFa, fields = {}) => fixture(cartReminderNotice.kind, {
      href: cartReminderNotice.href, titleFa: cartReminderNotice.title, titleEn: 'Your cart is waiting',
      bodyFa, bodyEn: 'Items are still in your cart.', ...fields,
    })
    const names = ['کالای آزمایشی {code}', 'Fixture second', 'Third']
    const coupon = 'BACK-123'
    const defaultCarts = DEFAULT_RECOVERY.steps.map(step => cart(cartReminderBody(step.message, names, coupon)))
    const customCart = cart(cartReminderBody('متن سفارشی ' + 'آ'.repeat(180), ['ب'.repeat(200), 'Second', 'Third'], coupon))
    const legacyCart = cart('پیام قدیمی، کد تخفیف BACK-123')
    const invalidCart = { ...defaultCarts[0], dedupeKey: randomUUID(), bodyFa: defaultCarts[0].bodyFa + '\n' }
    assert.ok(customCart.bodyFa.length <= 300 && customCart.bodyFa.includes(coupon))
    for (const locale of codes) {
      for (const original of defaultCarts) {
        const copy = localizedCartReminder(original, locale)
        assert.equal(copy.bodyLang.toLowerCase(), locale)
        assert.ok(copy.body.includes(names[0]) && copy.body.includes(names[1]) && copy.body.includes(coupon))
      }
      for (const original of [customCart, legacyCart, invalidCart]) {
        const copy = localizedCartReminder(original, locale)
        assert.equal(copy.bodyLang, 'fa')
        assert.equal(copy.body, original.bodyFa)
      }
    }
    await db.userNotification.createMany({ data: [...defaultCarts, customCart, legacyCart, invalidCart] })
    const carts = await page(admin, { after: store.until, until: (await page(admin)).until })
    assert.equal(carts.total, 5)
    assert.equal(carts.localized, 2)
    assert.equal(carts.english, 2, 'legacy generic English text does not count as a translated cart reminder')
    assert.equal(carts.modules.find(row => row.id === 'store').localized, 2)
    const { shipmentNoticeCopy, shipmentNotice } = load('src/modules/notifications/domain/shipment-notice-copy.ts')
    const shipments = ['shared', 'ready', 'updated', 'failed', 'redelivery', 'declined'].map(key => fixture(shipmentNotice.kind, {
      href: '/dashboard/orders/42', titleFa: shipmentNotice[key][0], bodyFa: shipmentNotice[key][1],
    }))
    const invalidShipments = [
      { ...shipments[0], href: '/dashboard/orders' },
      { ...shipments[1], href: '/dashboard/orders/42?next=/other' },
      { ...shipments[2], bodyFa: 'متن سفارشی رهگیری و شمارهٔ خصوصی' },
      { ...shipments[3], titleFa: shipmentNotice.redelivery[0] + ' ' },
      { ...shipments[4], href: '/dashboard/orders/0' },
      { ...shipments[5], bodyFa: 'متن اختصاصی فروشگاه' },
    ].map(row => ({ ...row, dedupeKey: randomUUID() }))
    for (const locale of codes.filter(code => code !== 'en')) {
      for (const shipment of shipments) {
        const translated = shipmentNoticeCopy(shipment, locale)
        assert.equal(translated.lang.toLowerCase(), locale)
        assert.notEqual(translated.title, shipment.titleFa)
        assert.notEqual(translated.body, shipment.bodyFa)
      }
      for (const shipment of invalidShipments) assert.equal(shipmentNoticeCopy(shipment, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...shipments, ...invalidShipments,
      { ...shipments[0], dedupeKey: randomUUID(), expiresAt: new Date(0) }] })
    const shipping = await page(admin, { after: carts.until, until: (await page(admin)).until })
    assert.equal(shipping.total, 12)
    assert.equal(shipping.localized, 6)
    assert.equal(shipping.modules.find(row => row.id === 'store').localized, 6)
    const { communityNoticeCopy } = load('src/modules/notifications/domain/community-notice-copy.ts')
    const social = [
      ['COMMUNITY_LIKE', '@member_1 پست شما را پسندید'],
      ['COMMUNITY_COMMENT', '@member_1 برای پست شما دیدگاه گذاشت'],
      ['COMMUNITY_MENTION', '@member_1 در یک پست از شما نام برد'],
      ['COMMUNITY_MENTION', '@member_1 در یک دیدگاه از شما نام برد'],
    ].map(([kind, titleFa]) => fixture(kind, { href: '/feed/p/42', titleFa, titleEn: '', bodyFa: 'متن اصلی کاربر', bodyEn: '' }))
    const invalidSocial = [
      { ...social[0], href: '/feed/p/42?next=/other' },
      { ...social[1], titleFa: social[1].titleFa + ' ' },
      { ...social[2], titleFa: '@invalid-user در یک پست از شما نام برد' },
      { ...social[3], kind: 'FORUM_MENTION' },
    ].map(row => ({ ...row, dedupeKey: randomUUID() }))
    for (const locale of codes) {
      for (const original of social) {
        const translated = communityNoticeCopy(original, locale)
        assert.equal(translated.lang.toLowerCase(), locale)
        assert.ok(translated.title.includes('@member_1'))
        assert.notEqual(translated.title, original.titleFa)
        assert.equal(translated.body, original.bodyFa)
        assert.equal(translated.bodyLang, 'fa')
      }
      for (const original of invalidSocial) assert.equal(communityNoticeCopy(original, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...social, ...invalidSocial,
      { ...social[0], dedupeKey: randomUUID(), expiresAt: new Date(0) }] })
    const community = await page(admin, { after: shipping.until, until: (await page(admin)).until })
    assert.equal(community.total, 8)
    assert.equal(community.localized, 4)
    assert.equal(community.modules.find(row => row.id === 'community').localized, 4)
    assert.equal(community.modules.find(row => row.id === 'community').english, 4)

    const { journalNoticeCopy } = load('src/modules/notifications/domain/journal-notice-copy.ts')
    const article = 'عنوان مقالهٔ آزمایشی $&'
    const bodyFa = 'یادداشت اصلی سردبیر یا عضو بدون بازنویسی'
    const journal = [
      'نوشتهٔ شما تأیید شد', 'نوشتهٔ شما برای اصلاح برگشت', 'پیشنهاد ویرایش شما اعمال شد', 'پیشنهاد ویرایش شما پذیرفته نشد',
    ].map(titleFa => fixture('POST_REVIEW', { href: '/admin/posts?edit=42', titleFa, titleEn: '', bodyFa, bodyEn: '' }))
    journal.push(
      fixture('COMMENT_APPROVED', { href: '/blog/%D8%A2%D8%B2%D9%85%D9%88%D9%86', titleFa: 'دیدگاه شما منتشر شد',
        titleEn: 'Your comment is live', bodyFa, bodyEn: 'Your comment was approved and published.' }),
      fixture('COMMENT_REPLY', { href: '/blog/fixture-article', titleFa: `پاسخ تازه به دیدگاه شما زیر «${article}»`, titleEn: '', bodyFa, bodyEn: '' }),
    )
    const invalidJournal = [
      { ...journal[0], href: '/admin/posts?edit=42&next=/other' },
      { ...journal[1], titleFa: journal[1].titleFa + ' ' },
      { ...journal[4], href: '/blog/fixture-article/comments' },
      { ...journal[5], titleFa: 'متن سفارشی اعلان مقاله' },
      { ...journal[5], kind: 'FORUM_REPLY' },
    ].map(row => ({ ...row, dedupeKey: randomUUID() }))
    for (const locale of codes.filter(code => code !== 'en')) {
      for (const original of journal) {
        const translated = journalNoticeCopy(original, locale)
        assert.equal(translated.lang.toLowerCase(), locale)
        assert.notEqual(translated.title, original.titleFa)
        assert.equal(translated.body, bodyFa)
        assert.equal(translated.bodyLang, 'fa')
      }
      assert.ok(journalNoticeCopy(journal[5], locale).title.includes(article))
      for (const original of invalidJournal) assert.equal(journalNoticeCopy(original, locale), undefined)
    }
    assert.equal(journalNoticeCopy(journal[0], 'fr').title, 'Votre article a été approuvé')
    assert.equal(journalNoticeCopy(journal[4], 'zh-cn').title, '你的评论已发布')
    await db.userNotification.createMany({ data: [...journal, ...invalidJournal,
      { ...journal[0], dedupeKey: randomUUID(), expiresAt: new Date(0) }] })
    const editorial = await page(admin, { after: community.until, until: (await page(admin)).until })
    assert.equal(editorial.total, 11)
    assert.equal(editorial.localized, 6)
    const journalModule = editorial.modules.find(row => row.id === 'journal')
    assert.equal(journalModule.total, 10)
    assert.equal(journalModule.localized, 6)
    // The older English copy still counts on the item with a noncanonical comment path.
    assert.equal(journalModule.english, 2)

    const { followedNoticeCopy } = load('src/modules/notifications/domain/followed-notice-copy.ts')
    const originalName = 'نام اصلی $&'
    const follows = [
      [`title:41:s1e2:aired:${member}`, '/cinema/series', `قسمت تازهٔ ${originalName}`],
      [`cinema:person:42:title:41:${member}`, '/cinema/film', `اثر تازه با حضور ${originalName}`],
      [`music:track:43:release:${member}`, '/sounds/artist/track', `آهنگ تازه از ${originalName}`],
      [`game:update:44:release:${member}`, '/games/game', `آپدیت تازهٔ ${originalName}`],
      [`software:release:45:${member}`, '/software/program', `نسخهٔ تازهٔ ${originalName}`],
      [`studio:game:46:published:${member}`, '/games/other-game', 'بازی تازهٔ سازندهٔ دنبال‌شده'],
      [`studio:software:47:published:${member}`, '/software/other-program', 'نرم‌افزار تازهٔ سازندهٔ دنبال‌شده'],
    ].map(([dedupeKey, href, titleFa]) => fixture('FOLLOWED_UPDATE', { dedupeKey, href, titleFa, bodyFa }))
    const unknownFollow = [
      { ...follows[0], dedupeKey: 'fixture-private-custom', href: '/cinema/custom' },
      { ...follows[3], dedupeKey: `game:update:48:release:${member}`, href: '/software/wrong-owner' },
      { ...follows[5], dedupeKey: `studio:game:49:published:${member}`, titleFa: follows[5].titleFa + '\n' },
      { ...follows[2], dedupeKey: `music:track:50:release:${member}`, href: '//example.invalid/track' },
    ]
    for (const locale of codes.filter(code => code !== 'en')) {
      for (const [index, original] of follows.entries()) {
        const copy = followedNoticeCopy(original, locale)
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.notEqual(copy.title, original.titleFa)
        if (index < 5) assert.ok(copy.title.includes(originalName))
        assert.equal(copy.body, bodyFa)
        assert.equal(copy.bodyLang, 'fa')
      }
      for (const original of unknownFollow) assert.equal(followedNoticeCopy(original, locale), undefined)
    }
    assert.equal(followedNoticeCopy(follows[2], 'fr').title, `Nouveau titre de ${originalName}`)
    await db.userNotification.createMany({ data: [...follows, ...unknownFollow,
      { ...follows[0], dedupeKey: `title:51:s1e2:aired:${member}`, expiresAt: new Date(0) }] })
    const followReport = await page(admin, { after: editorial.until, until: (await page(admin)).until })
    assert.equal(followReport.total, 11)
    assert.equal(followReport.localized, 7)
    assert.deepEqual(Object.fromEntries(followReport.modules.filter(row => row.localized).map(row => [row.id, row.localized])),
      { cinema: 2, music: 1, games: 1, software: 1, studios: 2 })

    const { formSubmissionNoticeCopy } = load('src/modules/notifications/domain/form-submission-notice-copy.ts')
    const formName = 'نام فرم $&\nخط دوم'
    const submission = fixture('FORM', {
      dedupeKey: `form:61:${member}`, href: '/admin/forms?form=21&tab=inbox',
      titleFa: `پاسخ تازه در «${formName}»`, bodyFa,
    })
    const otherFormEvents = [
      { ...submission, dedupeKey: `form:paid:62:${member}` },
      { ...submission, dedupeKey: `form:63:${member}`, href: '/admin/forms?form=21&tab=settings' },
      { ...submission, dedupeKey: `form:64:${member}`, titleFa: submission.titleFa + '\n' },
    ]
    for (const locale of codes.filter(code => code !== 'en')) {
      const localized = formSubmissionNoticeCopy(submission, locale)
      assert.ok(localized.title.includes(formName))
      assert.notEqual(localized.title, submission.titleFa)
      assert.equal(localized.body, bodyFa)
      assert.equal(localized.bodyLang, 'fa')
      assert.equal(localized.lang.toLowerCase(), locale)
      for (const event of otherFormEvents) assert.equal(formSubmissionNoticeCopy(event, locale), undefined)
    }
    await db.userNotification.createMany({ data: [submission, ...otherFormEvents,
      { ...submission, dedupeKey: `form:65:${member}`, expiresAt: new Date(0) }] })
    const forms = await page(admin, { after: followReport.until, until: (await page(admin)).until })
    assert.equal(forms.total, 4)
    assert.equal(forms.localized, 1)
    assert.equal(forms.modules.find(row => row.id === 'forms')?.localized, 1)

    const { forumPostNoticeCopy } = load('src/modules/notifications/domain/forum-post-notice-copy.ts')
    const forumTitle = 'عنوان نویسنده $&'
    const forum = [
      ['FORUM_REPLY', 'forum:71:2:reply', '/forum/t/71?post=2', '@member_1 به پیام شما پاسخ داد', '@member_1'],
      ['FORUM_MENTION', `forum:71:3:mention:${member}`, '/forum/t/71?post=3', '@member_1 از شما نام برد', '@member_1'],
      ['FORUM_POSTED', `forum:71:4:watch:${member}`, '/forum/t/71?post=4', `پاسخ تازه در «${forumTitle}»`, forumTitle],
      ['FORUM_NEW_TOPIC', `forum:71:new:${member}`, '/forum/t/71?post=1', `موضوع تازه: «${forumTitle}»`, forumTitle],
    ].map(([kind, dedupeKey, href, titleFa, expected]) => ({ row: fixture(kind, { dedupeKey, href, titleFa, bodyFa }), expected }))
    const unknownForum = [
      { ...forum[0].row, dedupeKey: 'forum:72:2:reply' },
      { ...forum[1].row, dedupeKey: `forum:71:5:mention:${member}` },
      { ...forum[2].row, dedupeKey: `forum:71:6:watch:${member}`, href: '/forum/t/71?post=6', titleFa: forum[2].row.titleFa + '\n' },
      { ...forum[3].row, dedupeKey: `forum:73:new:${member}`, href: '/forum/t/73?post=2' },
      { ...forum[0].row, kind: 'FORUM_MESSAGE', dedupeKey: 'forum:pm:71:2' },
    ]
    for (const locale of codes.filter(code => code !== 'en')) {
      for (const { row, expected } of forum) {
        const copy = forumPostNoticeCopy(row, locale)
        assert.ok(copy.title.includes(expected))
        assert.notEqual(copy.title, row.titleFa)
        assert.equal(copy.body, bodyFa)
        assert.equal(copy.bodyLang, 'fa')
        assert.equal(copy.lang.toLowerCase(), locale)
      }
      for (const row of unknownForum) assert.equal(forumPostNoticeCopy(row, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...forum.map(({ row }) => row), ...unknownForum,
      { ...forum[0].row, dedupeKey: 'forum:74:2:reply', href: '/forum/t/74?post=2', expiresAt: new Date(0) }] })
    const forumCoverage = await page(admin, { after: forms.until, until: (await page(admin)).until })
    assert.equal(forumCoverage.total, 9)
    assert.equal(forumCoverage.localized, 4)
    assert.equal(forumCoverage.modules.find(row => row.id === 'forum')?.localized, 4)

    const moderation = [
      ['FORUM_REACTION', `forum:react:80:${member}`, '/forum/t/75?post=2', '@member_1 به پیام شما واکنش نشان داد'],
      ['FORUM_SOLVED', 'forum:solved:80', '/forum/t/75?post=2', 'پاسخ شما به‌عنوان راه‌حل انتخاب شد ✅'],
      ['FORUM_APPROVED', 'forum:approved:81', '/forum/t/75?post=3', 'پیام شما تأیید و منتشر شد'],
      ['FORUM_MOVED', `forum:moved:76:${member}:1760000000000`, '/forum/t/76', 'پیام شما به موضوع دیگری منتقل شد'],
      ['FORUM_REJECTED', 'forum:rejected:82', '/forum', 'پیام شما در تالار تأیید نشد'],
      ['FORUM_HIDDEN', 'forum:hidden:83', '/forum/t/75', 'پیام شما با گزارش کاربران پنهان شد'],
    ].map(([kind, dedupeKey, href, titleFa]) => fixture(kind, { dedupeKey, href, titleFa, bodyFa }))
    const malformedModeration = [
      { ...moderation[0], dedupeKey: `forum:react:90:${member}`, href: '/forum/t/75' },
      { ...moderation[1], dedupeKey: 'forum:solved:91', titleFa: moderation[1].titleFa + '\n' },
      { ...moderation[2], dedupeKey: 'forum:approved:92', href: '//forum/t/75?post=3' },
      { ...moderation[3], dedupeKey: `forum:moved:93:${member}:1760000000000` },
      { ...moderation[4], dedupeKey: 'forum:rejected:94', href: '/forum/t/75?post=5' },
      { ...moderation[5], dedupeKey: 'forum:hidden:95', href: '/forum/t/75?post=6' },
    ]
    for (const locale of codes.filter(code => code !== 'en')) {
      for (const [index, row] of moderation.entries()) {
        const copy = forumPostNoticeCopy(row, locale)
        assert.ok(copy.title && copy.title !== row.titleFa && !copy.title.includes('{name}'))
        if (index === 0) assert.ok(copy.title.includes('@member_1'))
        if (index === 1) assert.ok(copy.title.endsWith('✅'))
        assert.equal(copy.body, bodyFa)
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.equal(copy.bodyLang, 'fa')
      }
      for (const row of malformedModeration) assert.equal(forumPostNoticeCopy(row, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...moderation, ...malformedModeration] })
    const moderationCoverage = await page(admin, { after: forumCoverage.until, until: (await page(admin)).until })
    assert.equal(moderationCoverage.total, 12)
    assert.equal(moderationCoverage.modules.find(row => row.id === 'forum')?.localized, 6)

    const groupName = 'نام گروه $&'
    const groupPath = '/forum/g/source-group'
    const privatePath = '/forum/messages/101'
    const membership = [
      ['FORUM_GROUP', `forum:group:100:request:${member}`, groupPath, `درخواست عضویت در «${groupName}»`, groupName],
      ['FORUM_GROUP', `forum:group:100:added:${member}`, groupPath, `به گروه «${groupName}» اضافه شدید 🧩`, groupName],
      ['FORUM_GROUP', `forum:group:100:accepted:${member}`, groupPath, `عضویت شما در «${groupName}» پذیرفته شد`, groupName],
      ['FORUM_MESSAGE', `forum:pm:101:1:${member}`, privatePath, '@member_1 به شما پیام خصوصی داد', '@member_1'],
      ['FORUM_MESSAGE', `forum:pm:101:2:${member}`, privatePath, 'پیام تازه از @member_1', '@member_1'],
      ['FORUM_MESSAGE', `forum:pm:101:invite:${member}`, privatePath, 'به یک گفت‌وگوی خصوصی دعوت شدید', null],
    ].map(([kind, dedupeKey, href, titleFa, expected]) => ({ row: fixture(kind, { dedupeKey, href, titleFa, bodyFa }), expected }))
    const invalidMembership = [
      { ...membership[0].row, dedupeKey: `forum:group:102:request:${member}`, href: '/forum/g/source-group/extra' },
      { ...membership[2].row, dedupeKey: `forum:group:102:accepted:${member}`, titleFa: membership[0].row.titleFa },
      { ...membership[3].row, dedupeKey: `forum:pm:104:1:${member}` },
      { ...membership[4].row, dedupeKey: `forum:pm:101:3:${member}`, href: privatePath + '#m-3' },
      { ...membership[5].row, dedupeKey: `forum:pm:101:4:${member}` },
    ]
    for (const locale of codes.filter(code => code !== 'en')) {
      for (const [index, { row, expected }] of membership.entries()) {
        const copy = forumPostNoticeCopy(row, locale)
        assert.ok(copy.title && copy.title !== row.titleFa && !copy.title.includes('{name}'))
        if (expected) assert.ok(copy.title.includes(expected))
        if (index === 1) assert.ok(copy.title.endsWith(' 🧩'))
        assert.equal(copy.body, bodyFa)
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.equal(copy.bodyLang, 'fa')
      }
      for (const row of invalidMembership) assert.equal(forumPostNoticeCopy(row, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...membership.map(({ row }) => row), ...invalidMembership] })
    const memberCoverage = await page(admin, { after: moderationCoverage.until, until: (await page(admin)).until })
    assert.equal(memberCoverage.total, 11)
    assert.equal(memberCoverage.localized, 6)
    assert.equal(memberCoverage.modules.find(row => row.id === 'forum')?.localized, 6)

    const { forumPostNotice } = load('src/modules/notifications/domain/forum-post-notice-copy.ts')
    const { prefix: trustPrefix, suffix: trustSuffix } = forumPostNotice.trustBody
    const trustNotices = [1, 2, 3].map(level => fixture('FORUM_TRUST', {
      dedupeKey: `trust:${member}:${level}`, href: '/u/member_1', titleFa: 'سطح اعتماد شما بالا رفت',
      bodyFa: trustPrefix + new Intl.NumberFormat('fa-IR').format(level) + trustSuffix,
    }))
    const badge = fixture('FORUM_BADGE', {
      dedupeKey: `badge:${member}:110`, href: '/u/member_1?tab=forum&f=badges', titleFa: 'نشان «نام نشان $&» را گرفتید 🏅', bodyFa,
    })
    const malformedProfile = [
      { ...trustNotices[0], dedupeKey: `trust:${other}:1`, bodyFa: trustNotices[1].bodyFa },
      { ...trustNotices[1], dedupeKey: `trust:${other}:2`, href: '/u/member_1?tab=forum' },
      { ...badge, dedupeKey: `badge:${member}:111`, href: '/u/member_1?tab=forum&f=topics' },
      { ...badge, dedupeKey: `badge:${member}:112`, href: '/u/?tab=forum&f=badges' },
    ]
    for (const locale of codes.filter(code => code !== 'en')) {
      for (const [index, notice] of trustNotices.entries()) {
        const copy = forumPostNoticeCopy(notice, locale)
        const level = new Intl.NumberFormat(copy.lang).format(index + 1)
        assert.ok(copy.body.includes(level) && copy.body !== notice.bodyFa)
        assert.notEqual(copy.title, notice.titleFa)
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.equal(copy.bodyLang, copy.lang)
      }
      const localizedBadge = forumPostNoticeCopy(badge, locale)
      assert.ok(localizedBadge.title.includes('نام نشان $&') && localizedBadge.title.endsWith(' 🏅'))
      assert.equal(localizedBadge.body, bodyFa)
      assert.equal(localizedBadge.bodyLang, 'fa')
      for (const row of malformedProfile) assert.equal(forumPostNoticeCopy(row, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...trustNotices, badge, ...malformedProfile] })
    const profileCoverage = await page(admin, { after: memberCoverage.until, until: (await page(admin)).until })
    assert.equal(profileCoverage.total, 8)
    assert.equal(profileCoverage.localized, 4)
    assert.equal(profileCoverage.modules.find(row => row.id === 'forum')?.localized, 4)

    const { reviewApprovalNoticeCopy } = load('src/modules/notifications/domain/review-approval-notice-copy.ts')
    const reviewName = 'عنوان اصلی $&\nخط دوم'
    const reviews = ['/games/game', '/software/program', '/cinema/film', '/music/album/album', '/sounds/artist/track',
      '/custom-music/%D8%A2%D9%87%D9%86%DA%AF'].map((href, index) => fixture('REVIEW_APPROVED', {
      href, dedupeKey: `review:${81 + index}:approved`, titleFa: 'نظر شما منتشر شد',
      bodyFa: `نظر شما دربارهٔ «${reviewName}» تأیید و منتشر شد.`,
    }))
    const customReviews = [
      { ...reviews[0], dedupeKey: 'fixture-review-manual' },
      { ...reviews[1], dedupeKey: 'review:90:approved', href: '//example.invalid/review' },
      { ...reviews[2], dedupeKey: 'review:91:approved', bodyFa: 'متن دلخواه مدیر' },
      { ...reviews[3], dedupeKey: 'review:92:approved', bodyFa: reviews[3].bodyFa + '\n' },
    ]
    for (const locale of codes.filter(code => code !== 'en')) {
      for (const notice of reviews) {
        const copy = reviewApprovalNoticeCopy(notice, locale)
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.equal(copy.bodyLang, copy.lang)
        assert.ok(copy.body.includes(reviewName))
        assert.notEqual(copy.body, notice.bodyFa)
      }
      for (const notice of customReviews) assert.equal(reviewApprovalNoticeCopy(notice, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...reviews, ...customReviews,
      { ...reviews[0], dedupeKey: 'review:93:approved', expiresAt: new Date(0) }] })
    const reviewCoverage = await page(admin, { after: profileCoverage.until, until: (await page(admin)).until })
    assert.equal(reviewCoverage.total, 10)
    assert.equal(reviewCoverage.localized, 6)
    assert.equal(reviewCoverage.modules.find(row => row.id === 'reviews')?.localized, 6)

    const { trashDecisionNoticeCopy } = load('src/modules/notifications/domain/trash-decision-notice-copy.ts')
    const trashName = 'نام اصلی $&\nخط دوم'
    const trashCases = ['post', 'games', 'software', 'cinema-titles', 'music-albums', 'music-tracks', 'prompts'].flatMap((kind, index) => {
      const base = ['/admin/posts', '/admin/games/titles', '/admin/software/titles', '/admin/cinema/titles', '/admin/music/library', '/admin/music/library', '/admin/prompts'][index]
      return ['restored', 'deleted'].map(decision => {
        const restored = decision === 'restored'
        return fixture('TRASH_DECISION', {
          dedupeKey: `trash:${kind}:${index + 1}:1760000000000:${decision}`,
          href: restored && kind === 'prompts' ? base + '?edit=' + (index + 1) : base,
          titleFa: restored ? 'درخواست حذف شما پذیرفته نشد' : 'مطلب شما حذف شد',
          bodyFa: restored ? `«${trashName}» از سطل زباله برگشت و دوباره همان‌طور که بود در دسترس است.` : `درخواست حذف «${trashName}» تأیید و برای همیشه حذف شد.`,
        })
      })
    })
    const customTrash = [
      { ...trashCases[0], dedupeKey: 'trash:post:81:1760000000000:deleted' },
      { ...trashCases[1], dedupeKey: 'trash:post:82:1760000000000:deleted', bodyFa: 'متن سفارشی' },
      { ...trashCases[12], dedupeKey: 'trash:prompts:83:1760000000000:restored', href: '/admin/prompts?edit=84' },
      { ...trashCases[2], dedupeKey: 'trash:games:85:1760000000000:restored', href: '/admin/software/titles' },
    ]
    for (const locale of codes.filter(code => code !== 'en')) {
      for (const notice of trashCases) {
        const copy = trashDecisionNoticeCopy(notice, locale)
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.equal(copy.bodyLang, copy.lang)
        assert.ok(copy.body.includes(trashName))
        assert.notEqual(copy.body, notice.bodyFa)
      }
      for (const notice of customTrash) assert.equal(trashDecisionNoticeCopy(notice, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...trashCases, ...customTrash] })
    const trashReport = await page(admin, { after: reviewCoverage.until, until: (await page(admin)).until })
    assert.equal(trashReport.total, 18)
    assert.equal(trashReport.localized, 14)
    assert.deepEqual(Object.fromEntries(trashReport.modules.filter(row => row.localized).map(row => [row.id, row.localized])),
      { journal: 2, games: 2, software: 2, cinema: 2, music: 4, 'prompt-master': 2 })

    const { entitlementNoticeCopy } = load('src/modules/notifications/domain/entitlement-notice-copy.ts')
    const stampDate = '2026-12-23T12:00:00.000Z'
    const accountNotice = (key, titleFa, bodyFa, href = '/vip/account') => fixture('MEMBERSHIP', {
      dedupeKey: 'membership:' + key, href, titleFa, bodyFa, titleEn: '', bodyEn: '',
    })
    const customReason = 'توضیح کارشناس $&\nخط دوم'
    const tierName = 'سطح طلایی $& {balance}'
    const contentName = 'نام محتوای اصلی $& {name}'
    const members = [
      accountNotice('101', 'اشتراک ویژهٔ شما فعال شد', 'عضویت ویژهٔ شما تا ۱۴۰۵/۱۰/۲ معتبر است.'),
      accountNotice('102', 'اشتراک ویژه هدیه گرفتید', 'اشتراک ویژهٔ شما مادام‌العمر فعال شد.'),
      accountNotice('gift:103', 'هدیهٔ شما آماده است', 'کد هدیه را در صفحهٔ اشتراک من ببینید و برای گیرنده بفرستید.'),
      accountNotice('application:104', 'درخواست عضویت شما ثبت شد', 'پس از تأیید تیم، اشتراک شما فعال می‌شود.'),
      accountNotice('decision:105', 'درخواست عضویت شما تأیید شد', 'اشتراک شما فعال است.'),
      accountNotice('decision:106', 'درخواست عضویت شما پذیرفته نشد', ''),
      accountNotice('decision:107', 'درخواست عضویت شما پذیرفته نشد', customReason),
      accountNotice('decision:108', 'درخواست عضویت شما پذیرفته نشد', 'مبلغ پرداختی به کیف پول شما برگشت.'),
      accountNotice('decision:109', 'درخواست عضویت شما پذیرفته نشد', customReason + ' مبلغ پرداختی به کیف پول شما برگشت.'),
      accountNotice('renew-failed:101:' + stampDate, 'تمدید خودکار انجام نشد', customReason + ' می‌توانید پیش از پایان اشتراک، دستی تمدید کنید.'),
      accountNotice('expiring:101:3:' + stampDate, 'اشتراک ویژهٔ شما رو به پایان است', '۳ روز تا پایان اشتراک باقی مانده است.'),
      accountNotice('expiring:102:3:' + stampDate, 'اشتراک ویژهٔ شما رو به پایان است', '۳ روز تا پایان اشتراک باقی مانده است. از کیف پول تمدید می‌شود؛ موجودی را بررسی کنید.'),
      accountNotice('expired:101:' + stampDate, 'اشتراک ویژهٔ شما تمام شد', 'برای ادامهٔ دسترسی، اشتراک را تمدید کنید.', '/vip'),
      accountNotice('winback:101:' + stampDate, 'جایتان در اعضای ویژه خالی است', 'هر وقت خواستید می‌توانید اشتراک ویژه را دوباره فعال کنید.', '/vip'),
    ]
    const club = [
      fixture('LOYALTY', { dedupeKey: 'loyalty:order:201', href: '/dashboard/club', titleFa: 'تبریک! به سطح ' + tierName + ' باشگاه مشتریان رسیدید',
        bodyFa: 'بابت سفارش #201. موجودی امتیاز: ۲٬۰۰۰', titleEn: '', bodyEn: '' }),
      fixture('LOYALTY', { dedupeKey: 'loyalty:order:202', href: '/dashboard/club', titleFa: '۱٬۰۰۰ امتیاز باشگاه مشتریان گرفتید',
        bodyFa: 'بابت سفارش #202. موجودی امتیاز: ' + (-50).toLocaleString('fa-IR'), titleEn: '', bodyEn: '' }),
    ]
    const purchase = fixture('CONTENT_PURCHASE', { dedupeKey: 'content:order:203', href: '/dashboard/purchases', titleFa: 'خرید «' + contentName + '» انجام شد',
      bodyFa: 'دسترسی دائمی شما فعال شد؛ همیشه از «خریدهای من» در دسترس است.', titleEn: '', bodyEn: '' })
    const entitlementCases = [...members, ...club, purchase]
    const customEntitlements = [
      { ...members[0], dedupeKey: 'membership:110', href: '/vip' },
      { ...members[3], dedupeKey: 'membership:application:111', bodyFa: 'متن سفارشی' },
      { ...club[0], dedupeKey: 'loyalty:order:204' },
      { ...purchase, dedupeKey: 'content:order:205', href: '//example.invalid/purchases' },
    ]
    for (const locale of codes) {
      const rendered = entitlementCases.map(notice => {
        const copy = entitlementNoticeCopy(notice, locale)
        assert.ok(copy, locale + ' ' + notice.dedupeKey)
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.notEqual(copy.title, notice.titleFa)
        return copy
      })
      assert.ok(rendered[0].body.includes('۱۴۰۵/۱۰/۲'))
      assert.equal(rendered[5].body, '')
      assert.equal(rendered[6].body, customReason)
      assert.equal(rendered[6].bodyLang, 'fa')
      assert.ok(rendered[8].body.startsWith(customReason + ' '))
      assert.ok(rendered[9].body.startsWith(customReason + ' '))
      assert.notEqual(rendered[10].body, rendered[11].body)
      assert.ok(rendered[14].title.includes(tierName) && rendered[14].body.includes('201') && rendered[14].body.includes('۲٬۰۰۰'))
      assert.ok(rendered[15].title.includes('۱٬۰۰۰') && rendered[15].body.includes((-50).toLocaleString('fa-IR')))
      assert.ok(rendered[16].title.includes(contentName))
      for (const notice of customEntitlements) assert.equal(entitlementNoticeCopy(notice, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...entitlementCases, ...customEntitlements] })
    const entitlementReport = await page(admin, { after: trashReport.until, until: (await page(admin)).until })
    assert.equal(entitlementReport.total, 21)
    assert.equal(entitlementReport.localized, 17)
    assert.equal(entitlementReport.english, 17)
    assert.deepEqual(Object.fromEntries(entitlementReport.modules.filter(row => row.localized).map(row => [row.id, row.localized])),
      { membership: 14, store: 2, paywall: 1 })

    const { storeTransactionNoticeCopy } = load('src/modules/notifications/domain/store-transaction-notice-copy.ts')
    const receiptHref = '/receipt/store/' + 'a'.repeat(48)
    const recipient = 'fixture-private-gift@example.invalid'
    const gift = (id, bodyFa) => fixture('GIFT_CARD', {
      dedupeKey: 'gift-card:bought:' + id, href: '/dashboard/gift-cards',
      titleFa: 'کارت هدیهٔ ۱۰۰٬۰۰۰ تومانی خریداری شد', bodyFa, titleEn: 'Gift card purchased', bodyEn: '',
    })
    const storeCases = [
      gift(501, 'کد کارت در «کارت‌های هدیهٔ من» در دسترس است.'),
      gift(502, 'کد برای ' + recipient + ' ایمیل شد و در «کارت‌های هدیهٔ من» هم هست.'),
      ...['فاکتور خرید حضوری', 'فاکتور تعمیر'].map((title, index) => fixture('STORE_RECEIPT', {
        dedupeKey: 'counter:receipt:' + (503 + index), href: receiptHref,
        titleFa: title + ' INV-$&-504', bodyFa: 'رسید و وضعیت خرید شما', titleEn: 'Counter purchase invoice', bodyEn: '',
      })),
      fixture('STORE_PICKUP_READY', {
        dedupeKey: 'pickup:ready:505', href: receiptHref, titleFa: 'سفارش شما آمادهٔ تحویل از فروشگاه است',
        bodyFa: 'برای مراجعه، کد تحویل پیامک‌شده را همراه داشته باشید.', titleEn: 'Ready for store collection', bodyEn: '',
      }),
      fixture('STORE_PICKUP_READY', {
        dedupeKey: 'pickup:reissue:506:' + 'b'.repeat(64), href: receiptHref, titleFa: 'کد تازهٔ تحویل سفارش شما',
        bodyFa: 'کد قبلی دیگر معتبر نیست.', titleEn: 'New collection code', bodyEn: '',
      }),
    ]
    const customStore = [
      { ...storeCases[0], dedupeKey: 'gift-card:bought:507', bodyFa: 'متن سفارشی' },
      { ...storeCases[1], dedupeKey: 'gift-card:bought:508', href: '/dashboard' },
      { ...storeCases[2], dedupeKey: 'counter:receipt:509', href: receiptHref + '/extra' },
      { ...storeCases[4], dedupeKey: 'pickup:ready:510', bodyFa: storeCases[5].bodyFa },
    ]
    for (const locale of codes) {
      const rendered = storeCases.map(notice => {
        const copy = storeTransactionNoticeCopy(notice, locale)
        assert.ok(copy, locale + ' ' + notice.kind)
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.equal(copy.bodyLang, copy.lang)
        return copy
      })
      assert.ok(rendered[0].title.includes('۱۰۰٬۰۰۰'))
      assert.ok(rendered[1].body.includes(recipient))
      assert.ok(rendered[2].title.includes('INV-$&-504') && rendered[3].title.includes('INV-$&-504'))
      assert.notEqual(rendered[2].title, rendered[3].title)
      assert.notEqual(rendered[4].body, rendered[5].body)
      for (const notice of customStore) assert.equal(storeTransactionNoticeCopy(notice, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...storeCases, ...customStore] })
    const storeReport = await page(admin, { after: entitlementReport.until, until: (await page(admin)).until })
    assert.deepEqual([storeReport.total, storeReport.localized, storeReport.english], [10, 6, 6])
    assert.equal(storeReport.modules.find(row => row.id === 'store')?.localized, 6)

    const orderNumber = (1234567).toLocaleString('fa-IR')
    const orderNotices = [
      fixture('STORE_ACTION_REQUIRED', { dedupeKey: 'store-order:1234567:action:521', href: '/dashboard/tickets/631',
        titleFa: 'سفارش ' + orderNumber + ' منتظر پاسخ شماست',
        bodyFa: 'برای ادامهٔ انجام سفارش، پیام کارشناس را در گفت‌وگوی سفارش پاسخ دهید.', titleEn: 'Your order needs a reply', bodyEn: '' }),
      fixture('STORE_CUSTOMER_REPLY', { dedupeKey: 'store-order:1234567:customer:522', href: '/admin/store/orders/1234567',
        titleFa: 'پاسخ مشتری سفارش ' + orderNumber,
        bodyFa: 'مشتری پاسخ داد؛ گفت‌وگوی سفارش را بررسی کنید.', titleEn: 'Customer replied', bodyEn: '' }),
      fixture('STORE_ACTION_REQUIRED', { dedupeKey: 'store-order:1234567:action:521:reminder', href: '/dashboard/tickets/631',
        titleFa: 'یادآوری پاسخ سفارش ' + orderNumber,
        bodyFa: 'کارشناس برای ادامهٔ انجام سفارش منتظر پاسخ شماست.', titleEn: 'Order reply reminder', bodyEn: '' }),
      fixture('STORE_DIGITAL_GIFT', { dedupeKey: 'store:gift:524', href: '/dashboard/purchases',
        titleFa: 'هدیهٔ دیجیتال شما آماده است', bodyFa: 'هدیه را در حساب کاربری خود باز کنید.',
        titleEn: 'Your digital gift is ready', bodyEn: '' }),
    ]
    const customOrderNotices = [
      { ...orderNotices[0], dedupeKey: 'store-order:1234568:action:525' },
      { ...orderNotices[1], dedupeKey: 'store-order:1234567:customer:526', href: '/admin/store/orders/1234568' },
      { ...orderNotices[2], dedupeKey: 'store-order:1234567:action:527', bodyFa: 'متن اصلی آزمایشی' },
      { ...orderNotices[3], dedupeKey: 'store:gift:528', href: '/dashboard/purchases?gift=528' },
    ]
    for (const locale of codes) {
      const localized = orderNotices.map(notice => storeTransactionNoticeCopy(notice, locale))
      assert.ok(localized.every(copy => copy?.lang.toLowerCase() === locale && copy.bodyLang === copy.lang), locale)
      assert.ok(localized.slice(0, 3).every(copy => copy.title.includes(orderNumber)), locale)
      assert.equal(new Set(localized.map(copy => copy.title)).size, 4)
      for (const notice of customOrderNotices) assert.equal(storeTransactionNoticeCopy(notice, locale), undefined)
    }
    const expiredOrderNotice = { ...orderNotices[0], dedupeKey: 'store-order:1234567:action:529', expiresAt: new Date(0) }
    await db.userNotification.createMany({ data: [...orderNotices, ...customOrderNotices, expiredOrderNotice] })
    const ordersReport = await page(admin, { after: storeReport.until, until: (await page(admin)).until })
    assert.deepEqual([ordersReport.total, ordersReport.localized, ordersReport.english], [8, 4, 4])
    assert.equal(ordersReport.modules.find(row => row.id === 'store')?.localized, 4)

    const { secureStore, repository } = require('./notification-localized-system-fixture.cjs')
    const verifiedInboxCopy = [...secureStore, ...repository].map(({ kind, ...copy }) => fixture(kind, {
      ...copy, titleEn: '', bodyEn: '',
    }))
    const fallbackInboxCopy = [
      { ...verifiedInboxCopy[0], dedupeKey: 'store:input-ready:not-a-readiness-id' },
      { ...verifiedInboxCopy[1], dedupeKey: 'store-secure-document:738:request', href: '/admin/store/orders/723' },
      { ...verifiedInboxCopy[3], dedupeKey: 'store-secure-document:739:submitted', bodyFa: 'متن اصلی آزمایشی' },
      { ...verifiedInboxCopy[6], dedupeKey: 'repository:platform:740:expiring:2026-12-24T12:00:00.000Z' },
    ]
    const expiredInboxCopy = { ...verifiedInboxCopy[6], dedupeKey: 'repository:platform:741:expired:2026-12-24T12:00:00.000Z',
      expiresAt: new Date(0) }
    await db.userNotification.createMany({ data: [...verifiedInboxCopy, ...fallbackInboxCopy, expiredInboxCopy] })
    const localizedInboxReport = await page(admin, { after: ordersReport.until, until: (await page(admin)).until })
    assert.deepEqual([localizedInboxReport.total, localizedInboxReport.localized, localizedInboxReport.english], [11, 7, 7])
    assert.deepEqual(Object.fromEntries(localizedInboxReport.modules.map(row => [row.id, [row.total, row.localized]])),
      { store: [8, 5], repository: [3, 2] })
    const serializedReport = JSON.stringify(localizedInboxReport)
    for (const { bodyFa, dedupeKey, href } of verifiedInboxCopy) {
      assert.ok(!serializedReport.includes(bodyFa) && !serializedReport.includes(dedupeKey) && !serializedReport.includes(href))
    }

    const refundInvoices = [
      fixture('ORDER_REFUND', {
        dedupeKey: 'invoice-refund:752', href: '/dashboard/orders/753', titleFa: 'بازپرداخت فاکتور INV-$&-752',
        bodyFa: 'بازپرداخت ۲۴۶٫۹۰ USD ثبت شد و سفارش شما بسته شد.', titleEn: '', bodyEn: '',
      }),
      fixture('ORDER_REFUND', {
        dedupeKey: 'store-express-deadline:754', href: '/dashboard/orders/754', titleFa: 'هزینهٔ سرویس فوری برگشت',
        bodyFa: 'هزینهٔ سرویس فوری به کیف پول شما برگشت و رسیدگی به سفارش ادامه دارد.', titleEn: '', bodyEn: '',
      }),
    ]
    const customRefunds = [
      { ...refundInvoices[0], dedupeKey: 'invoice-refund:755', bodyFa: 'بازپرداخت انجام نشد' },
      { ...refundInvoices[1], dedupeKey: 'store-express-deadline:756', href: '/dashboard/orders/757' },
      { ...refundInvoices[1], dedupeKey: 'return:758:REFUNDED' },
    ]
    const customerReturns = ['نقد', 'کارت', 'کیف پول'].map((method, index) => {
      const request = 760 + index
      return fixture('ORDER_REFUND', {
        dedupeKey: `return:${request}:REFUNDED`, href: '/dashboard/orders/1502', titleFa: `برگشت وجه RMA-000${request}`,
        bodyFa: `۱۲۳٬۴۵۶ تومان بابت سفارش ۱٬۵۰۲ به ${method} برگشت داده شد.`, titleEn: '', bodyEn: '',
      })
    })
    customRefunds.push(
      { ...customerReturns[0], dedupeKey: 'return:763:REFUNDED' },
      { ...customerReturns[1], dedupeKey: 'return:764:REFUNDED', titleFa: 'برگشت وجه RMA-000764', href: '/dashboard/orders/1503' },
      { ...customerReturns[2], dedupeKey: 'return:765:REFUNDED', titleFa: 'برگشت وجه RMA-0000765' },
    )
    const requestNote = 'یادداشت $& ثابت\nخط دوم'
    const returnDecisions = [
      fixture('ORDER_REFUND', {
        dedupeKey: 'return:766:APPROVED', href: '/dashboard/orders/1502', titleFa: 'درخواست RMA-000766: تأیید شد؛ در انتظار دریافت کالا',
        bodyFa: `درخواست شما تأیید شد. ${requestNote} پس از دریافت کالا، مبلغ به کیف پول شما برمی‌گردد.`, titleEn: '', bodyEn: '',
      }),
      fixture('ORDER_REFUND', {
        dedupeKey: 'return:767:REJECTED', href: '/dashboard/orders/1502', titleFa: 'درخواست RMA-000767: رد شد',
        bodyFa: 'درخواست شما رد شد: ' + requestNote, titleEn: '', bodyEn: '',
      }),
    ]
    for (const locale of codes) {
      const [invoice, express] = refundInvoices.map(row => storeTransactionNoticeCopy(row, locale))
      assert.equal(invoice.lang.toLowerCase(), locale)
      assert.equal(express.lang.toLowerCase(), locale)
      assert.ok(invoice.title.includes('INV-$&-752'))
      assert.ok(invoice.body.includes('۲۴۶٫۹۰ USD'))
      assert.notEqual(invoice.title, express.title)
      const methods = customerReturns.map(row => storeTransactionNoticeCopy(row, locale))
      assert.equal(new Set(methods.map(copy => copy.body)).size, 3)
      methods.forEach((copy, i) => {
        assert.equal(copy.lang.toLowerCase(), locale)
        assert.ok(copy.title.includes(`RMA-000${760 + i}`))
        assert.ok(copy.body.includes('۱۲۳٬۴۵۶ تومان'))
      })
      const [approved, rejected] = returnDecisions.map(row => storeTransactionNoticeCopy(row, locale))
      assert.equal(approved.note, requestNote)
      assert.equal(rejected.note, requestNote)
      assert.equal(approved.bodyLang.toLowerCase(), locale)
      assert.ok(approved.body.trim())
      assert.equal(rejected.body, '')
      assert.equal(storeTransactionNoticeCopy(returnDecisions[0], locale, 'delivery'), undefined)
      for (const notice of customRefunds) assert.equal(storeTransactionNoticeCopy(notice, locale), undefined)
    }
    await db.userNotification.createMany({ data: [...refundInvoices, ...customerReturns, ...customRefunds, ...returnDecisions] })
    const refundReport = await page(admin, { after: localizedInboxReport.until, until: (await page(admin)).until })
    assert.deepEqual([refundReport.total, refundReport.localized, refundReport.english], [13, 7, 7])
    assert.deepEqual(Object.fromEntries(refundReport.modules.map(row => [row.id, [row.total, row.localized]])),
      { billing: [1, 1], store: [6, 6], other: [6, 0] })

    const { invoiceNoticeCopy } = load('src/modules/notifications/domain/invoice-notice-copy.ts')
    const { closeMessage } = load('src/modules/billing/domain/invoice-rules.ts')
    const number = 'INV-$&-901'
    const issued = fixture('INVOICE', {
      dedupeKey: 'invoice:issued:901', href: '/invoice/' + number, titleFa: 'فاکتور تازه: نمونه $&',
      bodyFa: `سه‌ماهه — فاکتور ${number} برای شما صادر شد.`, titleEn: 'A new invoice', bodyEn: '',
    })
    const closed = [
      closeMessage('EXPIRED', number, null, false), closeMessage('EXPIRED', number),
      closeMessage('OVERDUE', number), closeMessage('FX_RATE', number),
      closeMessage('FX_RATE', number, { code: 'USD', from: 61000, to: 64000 }),
    ].map(({ title, body }, index) => fixture('INVOICE', {
      dedupeKey: `invoice:closed:${902 + index}`, href: index ? '/dashboard/invoices' : '/dashboard/requests',
      titleFa: title, bodyFa: body, titleEn: 'Your invoice was closed', bodyEn: '',
    }))
    const unmatched = [
      { ...issued, dedupeKey: 'invoice:issued:910', href: '/invoice/INV-OTHER' },
      { ...closed[0], dedupeKey: 'invoice:closed:911', bodyFa: 'متن سفارشی مدیر' },
      { ...closed[3], dedupeKey: 'invoice:closed:912', href: '/dashboard/orders/912' },
    ]
    for (const locale of codes) {
      const localized = [issued, ...closed].map(row => invoiceNoticeCopy(row, locale))
      assert.equal(localized.length, 6)
      assert.ok(localized.every(row => row?.lang.toLowerCase() === locale))
      assert.ok(localized[0].title.includes('نمونه $&') && localized[0].body.includes(number))
      assert.equal(new Set(localized.slice(1).map(row => row.body)).size, 5)
      assert.ok(localized.at(-1).body.includes('USD: ۶۱٬۰۰۰ → ۶۴٬۰۰۰ IRT'))
      assert.ok(unmatched.every(row => !invoiceNoticeCopy(row, locale)))
    }
    await db.userNotification.createMany({ data: [issued, ...closed, ...unmatched] })
    const invoiceReport = await page(admin, { after: refundReport.until, until: (await page(admin)).until })
    assert.deepEqual([invoiceReport.total, invoiceReport.localized, invoiceReport.english], [9, 6, 6])
    assert.deepEqual(invoiceReport.modules.map(row => [row.id, row.total, row.localized]), [['billing', 9, 6]])

    const { storeStatusNoticeCopy } = load('src/modules/notifications/domain/store-status-notice-copy.ts')
    const { FULFILMENT_LABEL } = load('src/modules/store/domain/store.ts')
    const orderId = 1931
    const orderPath = '/dashboard/orders/' + orderId
    const persianOrderId = orderId.toLocaleString('fa-IR')
    const orderStatus = (dedupeKey, titleFa, bodyFa, kind = 'ORDER_STATUS') =>
      fixture(kind, { dedupeKey, titleFa, bodyFa, titleEn: '', bodyEn: '', href: orderPath })
    const followup = orderStatus('store-followup-link:932', 'پیگیری سفارش به گفت‌وگوی اصلی متصل شد',
      'سوابق قبلی حفظ شده است؛ پیام‌های بعدی را در گفت‌وگوی اصلی همین سفارش ارسال کنید.')
    const accepted = orderStatus('store-input-amendment:933:ACCEPTED', 'اصلاح مشخصات سفارش پذیرفته شد',
      'نتیجه را در بخش اصلاح مشخصات سفارش ببینید.')
    const reviewed = orderStatus('store-input-amendment:934:REJECTED', 'نتیجهٔ بررسی اصلاح مشخصات',
      'نتیجه را در بخش اصلاح مشخصات سفارش ببینید.')
    const held = orderStatus(`store-expert-hold:${orderId}:2`, 'وضعیت سفارش ' + persianOrderId,
      'رسیدگی سفارش موقتاً متوقف شده و در زمان تعیین‌شده پیگیری می‌شود.')
    const trackingCode = 'IR-$&-935'
    const fulfilment = ['PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'].map(status => orderStatus(
      `store-order:${orderId}:${status}`, `سفارش ${persianOrderId}: ${FULFILMENT_LABEL[status]}`,
      status === 'SHIPPED' ? 'کد رهگیری: ' + trackingCode : 'جزئیات را در بخش سفارش‌های من ببینید.',
      status === 'DELIVERED' ? 'PRODUCT_DELIVERED' : 'ORDER_STATUS',
    ))
    const knownStatus = [followup, accepted, reviewed, held, ...fulfilment]
    const unknownStatus = [
      { ...held, dedupeKey: `store-expert-hold:${orderId}:3`, href: '/dashboard/orders/9999' },
      { ...held, dedupeKey: `store-expert-hold:${orderId}:4`, titleFa: 'وضعیت سفارش ۹۹۹' },
      { ...followup, dedupeKey: 'store-followup-link:936', href: '/dashboard/tickets/932' },
      { ...reviewed, dedupeKey: 'store-input-amendment:937:ACCEPTED' },
      { ...fulfilment[2], dedupeKey: 'store-order:1932:SHIPPED' },
      orderStatus(`store-order:${orderId}:note:937`, 'پیام دربارهٔ سفارش ' + persianOrderId, 'متن آزاد کارشناس'),
    ]
    for (const locale of codes) {
      const localized = knownStatus.map(row => storeStatusNoticeCopy(row, locale))
      assert.ok(localized.every(row => row?.lang.toLowerCase() === locale))
      assert.ok(localized.every(row => row.bodyLang === row.lang && row.body))
      assert.notEqual(localized[1].title, localized[2].title)
      assert.equal(new Set(localized.slice(4).map(row => row.title)).size, 6)
      assert.ok(localized[6].body.includes(trackingCode))
      assert.ok(unknownStatus.every(row => !storeStatusNoticeCopy(row, locale)))
    }
    await db.userNotification.createMany({ data: [...knownStatus, ...unknownStatus] })
    const statusReport = await page(admin, { after: invoiceReport.until, until: (await page(admin)).until })
    assert.deepEqual([statusReport.total, statusReport.localized, statusReport.english], [16, 10, 10])
    assert.deepEqual(statusReport.modules.map(row => [row.id, row.total, row.localized]), [['store', 16, 10]])
    assert.ok(!JSON.stringify(statusReport).includes(trackingCode))
    const codeRecall = orderStatus(`store-code-recall:81:${orderId}`, 'یکی از کدهای سفارش شما فراخوان شد', 'جزئیات پیگیری و جایگزینی را در سفارش ببینید.', 'PRODUCT_RECALL')
    const fileRecall = orderStatus(`store-file-recall:catalog:91:${orderId}`, 'یکی از فایل‌های سفارش شما فراخوان شد', 'وضعیت فایل را در جزئیات سفارش ببینید.', 'PRODUCT_RECALL')
    const replaced = orderStatus('code-replaced:82', 'کد سفارش شما جایگزین شد', 'کد تازه در صفحهٔ سفارش شماست.', 'PRODUCT_DELIVERED')
    const validRecalls = [codeRecall, fileRecall, { ...fileRecall, dedupeKey: `store-file-recall:delivery:91:${orderId}` }, replaced]
    const invalidRecalls = [
      { ...codeRecall, dedupeKey: `store-code-recall:82:${orderId}`, href: '/dashboard/orders/82' },
      { ...fileRecall, dedupeKey: `store-file-recall:delivery:92:${orderId}`, bodyFa: fileRecall.bodyFa + ' توضیح مالک' },
      { ...fileRecall, dedupeKey: `store-file-recall:catalog:93:${orderId + 1}` },
      { ...replaced, dedupeKey: 'code-replaced:83', bodyFa: 'اطلاعات سفارشی' },
    ]
    for (const locale of codes) {
      assert.ok(validRecalls.every(row => storeStatusNoticeCopy(row, locale)?.lang.toLowerCase() === locale))
      assert.ok(invalidRecalls.every(row => !storeStatusNoticeCopy(row, locale)))
    }
    await db.userNotification.createMany({ data: [...validRecalls, ...invalidRecalls] })
    const recalls = await page(admin, { after: statusReport.until, until: (await page(admin)).until })
    assert.deepEqual([recalls.total, recalls.localized, recalls.english], [8, 4, 4])
    assert.deepEqual(recalls.modules.map(row => [row.id, row.total, row.localized]), [['store', 8, 4]])
    const invoiceNumber = 'MBC-2026-001931'
    const delayed = fixture('DELIVERY_DELAYED', {
      dedupeKey: 'fulfillment:1931:delayed', titleFa: 'فعال‌سازی سرویس با تأخیر روبه‌رو شد',
      bodyFa: `پرداخت فاکتور ${invoiceNumber} تأیید شده است. تحویل سرویس دوباره تلاش می‌شود.`,
      titleEn: '', bodyEn: '', href: '/invoice/' + invoiceNumber,
    })
    const delayedWrongPath = { ...delayed, dedupeKey: 'fulfillment:1932:delayed', href: '/invoice/MBC-2026-001932' }
    const delayedCustomBody = { ...delayed, dedupeKey: 'fulfillment:1933:delayed', bodyFa: delayed.bodyFa + ' توضیح مالک' }
    for (const locale of codes) {
      const localized = invoiceNoticeCopy(delayed, locale)
      assert.equal(localized?.lang.toLowerCase(), locale)
      assert.ok(localized.body.includes(invoiceNumber))
      assert.equal(invoiceNoticeCopy(delayedWrongPath, locale), undefined)
      assert.equal(invoiceNoticeCopy(delayedCustomBody, locale), undefined)
    }
    await db.userNotification.createMany({ data: [delayed, delayedWrongPath, delayedCustomBody] })
    const delays = await page(admin, { after: recalls.until, until: (await page(admin)).until })
    assert.deepEqual([delays.total, delays.localized, delays.english], [3, 1, 1])
    assert.deepEqual(delays.modules.map(row => [row.id, row.total, row.localized]), [['store', 3, 1]])
    const { releaseNotice, releaseNoticeCopy } = load('src/modules/notifications/domain/release-notice-copy.ts')
    const version = '1.7.47'
    const release = fixture(releaseNotice.kind, {
      href: releaseNotice.path, dedupeKey: 'update:' + version + ':82',
      titleFa: releaseNotice.titlePrefix + version + releaseNotice.titleSuffix, bodyFa: releaseNotice.body,
      titleEn: 'Version 1.7.47 is available', bodyEn: '',
    })
    const otherSystem = [
      { ...release, dedupeKey: 'update:1.7.48:82' },
      { ...release, dedupeKey: 'update:1.7.47:83', bodyFa: 'پیام اختصاصی مدیر' },
      { ...release, dedupeKey: 'update:1.7.47:84', href: '/admin' },
    ]
    for (const locale of codes) {
      const notice = releaseNoticeCopy(release, locale)
      assert.equal(notice.lang.toLowerCase(), locale)
      assert.ok(notice.title.includes(version) && notice.body.trim())
      assert.ok(otherSystem.every(row => !releaseNoticeCopy(row, locale)))
    }
    await db.userNotification.createMany({ data: [release, ...otherSystem] })
    const updates = await page(admin, { after: delays.until, until: (await page(admin)).until })
    assert.deepEqual([updates.total, updates.localized, updates.english], [4, 1, 1])
    assert.equal(updates.modules.find(row => row.id === 'updater').localized, 1)
    assert.equal(updates.modules.find(row => row.id === 'other').localized, 0)
    const lateOrder = fixture('ORDER_LATE', {
      dedupeKey: 'store-order:1234567:late', titleFa: 'سفارش ۱٬۲۳۴٬۵۶۷ از زمان وعده‌داده گذشته است',
      bodyFa: 'مشتری منتظر تحویل است؛ سفارش را تکمیل کنید.', href: '/admin/store/orders/1234567', titleEn: '', bodyEn: '',
    })
    const feedback = fixture('STORE_DELIVERY_FEEDBACK', {
      dedupeKey: 'store-delivery-feedback:794', titleFa: 'از خریدتان چه تجربه‌ای داشتید؟',
      bodyFa: 'برای ثبت نظر دربارهٔ خرید، جزئیات سفارش را باز کنید.', href: '/dashboard/orders/794', titleEn: '', bodyEn: '',
    })
    await db.userNotification.createMany({ data: [
      lateOrder, feedback,
      { ...lateOrder, dedupeKey: 'store-order:1234568:late', href: '/admin/store/orders/1234568' },
      { ...feedback, dedupeKey: 'store-delivery-feedback:795' },
      { ...feedback, dedupeKey: 'store-delivery-feedback:796', href: '/dashboard/orders/796', bodyFa: 'متن اختصاصی' },
    ] })
    const deliveryCoverage = await page(admin, { after: updates.until, until: (await page(admin)).until })
    assert.deepEqual([deliveryCoverage.total, deliveryCoverage.localized, deliveryCoverage.english], [5, 2, 2])
    assert.deepEqual(deliveryCoverage.modules.map(row => [row.id, row.total, row.localized]), [['store', 5, 2]])
  } finally {
    await db.user.deleteMany({ where: { id: { in: users } } })
    await db.role.delete({ where: { id: editorRole.id } })
  }
  console.log('Notification translation coverage: all editions, module totals, privacy and cursor passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
