const assert = require('node:assert/strict')
const load = require('./connected-source-loader.cjs')()
const { translatedLocales } = load('src/i18n/publication-languages.ts')
const { languageTag } = load('src/i18n/language-direction.ts')
const { storeWorkflowNoticeCopy, storeWorkflowNoticeTemplates } = load('src/modules/notifications/domain/store-workflow-notice-copy.ts')

const order = 1234567
const persian = order.toLocaleString('fa-IR')
const href = '/admin/store/orders/' + order
const late = {
  kind: 'ORDER_LATE', dedupeKey: `store-order:${order}:late`, href,
  titleFa: `سفارش ${persian} از زمان وعده‌داده گذشته است`, bodyFa: 'مشتری منتظر تحویل است؛ سفارش را تکمیل کنید.',
}
const followup = {
  kind: 'STORE_EXPERT_FOLLOWUP', dedupeKey: `store-expert-followup:${order}:1`, href,
  titleFa: `زمان پیگیری سفارش ${persian} رسیده است`, bodyFa: 'گفت‌وگوی سفارش را بررسی و مرحلهٔ بعد را مشخص کنید.',
}
const request = {
  kind: 'STORE_EXPERT_CONSULTATION', dedupeKey: 'store-consultation:113:request', href: '/admin/store/consultations',
  titleFa: 'دعوت به مشاورهٔ داخلی', bodyFa: 'یک پرسش غیرمحرمانه برای بررسی شما ثبت شده است.',
}
const answer = {
  kind: 'STORE_EXPERT_CONSULTATION', dedupeKey: 'store-consultation:113:decision', href,
  titleFa: 'پاسخ مشاوره ثبت شد', bodyFa: 'مشاورهٔ داخلی سفارش را بررسی کنید.',
}
const decline = { ...answer, titleFa: 'دعوت مشاوره پذیرفته نشد' }

for (const [index, row] of [late, followup, request, answer, decline].entries()) {
  const template = storeWorkflowNoticeTemplates[index]
  assert.equal(template.kind, row.kind)
  for (const [pattern, field] of [['key', 'dedupeKey'], ['path', 'href'], ['title', 'titleFa'], ['body', 'bodyFa']]) {
    assert.match(row[field], new RegExp(template[pattern]))
    assert.equal(storeWorkflowNoticeCopy({ ...row, [field]: row[field] + '\n' }, 'en'), undefined)
  }
  for (const locale of translatedLocales) {
    const copy = storeWorkflowNoticeCopy(row, locale)
    const lang = languageTag(locale)
    assert.equal(copy.lang, lang)
    assert.equal(copy.bodyLang, lang)
    assert.ok(copy.title && copy.body)
    if (template.binding) assert.ok(copy.title.includes(new Intl.NumberFormat(lang).format(order)))
  }
  assert.equal(storeWorkflowNoticeCopy({ ...row, kind: 'AUTOMATION' }, 'en'), undefined)
  assert.equal(storeWorkflowNoticeCopy({ ...row, bodyFa: 'یادداشت دست‌نویس' }, 'en'), undefined)
}

for (const row of [late, followup]) {
  assert.equal(storeWorkflowNoticeCopy({ ...row, href: '/admin/store/orders/7654321' }, 'en'), undefined)
  assert.equal(storeWorkflowNoticeCopy({ ...row, titleFa: row.titleFa.replace(persian, (order + 1).toLocaleString('fa-IR')) }, 'en'), undefined)
  assert.equal(storeWorkflowNoticeCopy({ ...row, titleFa: row.titleFa.replace(persian, persian.replaceAll('٬', '')) }, 'en'), undefined)
}
assert.notEqual(storeWorkflowNoticeCopy(answer, 'en').title, storeWorkflowNoticeCopy(decline, 'en').title)
assert.equal(storeWorkflowNoticeCopy({ ...request, dedupeKey: 'store-consultation:113:decision' }, 'en'), undefined)
assert.equal(storeWorkflowNoticeCopy({ ...answer, href: '/dashboard/orders/' + order }, 'en'), undefined)
console.log('Five Store workflow notice variants passed in all 25 publication locales.')
