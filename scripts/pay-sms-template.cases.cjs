const { test } = require('node:test'), assert = require('node:assert/strict')
const { normalizeSmsTemplate, parseSmsTemplate, parseSmsAmount, smsBankPresets, invalidSmsCodePoints, canonicalSmsBankText } = require('./connected-source-loader.cjs')()('src/modules/billing/domain/pay-sms-template.ts')
const { smsSourceConfig, smsSourceStorage, forwardedSmsIdentity, canonicalForwardedSmsIdentity } = require('./connected-source-loader.cjs')()('src/modules/billing/domain/pay-sms-source.ts')
const config = { bankCode: 'fixture_bank', sender: 'fixture', creditTemplate: 'CREDIT {amount}', debitTemplate: 'DEBIT {amount}', unit: 'IRT', calendar: 'GREGORIAN' }
test('synthetic bank shapes normalize digits, Arabic letters and whitespace without returning balance', () => {
  const samples = [
    ['bankmellat', 'حساب۰۰۰۱۲۳۴۵۶ واریز۱,۲۳۴ مانده۹۹۹ ۰۵/۰۹/۰۳-۱۲:۳۴'],
    ['bankmehriran', '۰۰۰۱۲۳۴۵۶   ۱,۲۳۴+ ۱۴۰۵/۹/۳-۱۲:۳۴ مانده:۹۹۹'],
    ['bankmeli', 'بانك ملي ايران\nانتقال:۱,۲۳۴+ حساب:۱۲۳۴۵ مانده:۹۹۹ ۰۷۱۹-۱۲:۳۴'],
  ]
  for (const [bank, text] of samples) {
    const preset = smsBankPresets.find(item => item.bankCode === bank), result = parseSmsTemplate(preset, text)
    assert.equal(result.ok, true); assert.equal(result.notice.amountRial, '1234'); assert.equal(result.notice.direction, 'CREDIT')
    assert.equal(JSON.stringify(result).includes('999'), false)
    assert.deepEqual(parseSmsAmount(preset, text), { ok: true, amountRial: '1234', direction: 'CREDIT' })
  }
})
test('full match and explicit direction fail closed on unknown withdrawals', () => {
  assert.deepEqual(parseSmsAmount(config, 'CREDIT 1,234'), { ok: true, amountRial: '12340', direction: 'CREDIT' })
  assert.equal(parseSmsAmount(config, 'DEBIT 10').direction, 'DEBIT')
  assert.equal(parseSmsAmount(config, 'prefix CREDIT 10').ok, false)
  assert.equal(parseSmsAmount({ ...config, debitTemplate: '' }, 'DEBIT 10').ok, false)
})
test('balanced flat LTR formatting preserves exact bank fields and does not change legacy wire identity', () => {
  const preset = smsBankPresets.find(item => item.bankCode === 'bankmehriran')
  const wrap = value => '\u202a' + value + '\u202c'
  for (const time of ['0:31', '23:45']) {
    const plain = `123456789012345678\n123,450+\n1405/9/10-${time}\nمانده:987,650`
    const expected = parseSmsTemplate(preset, plain)
    const variants = [wrap(plain), plain.split('\n').map(wrap).join('\n'), plain.replace('123456789012345678', wrap('123456789012345678')).replace('123,450', wrap('123,450')).replace('987,650', wrap('987,650'))]
    for (const styled of variants) {
      assert.deepEqual(parseSmsTemplate(preset, styled), expected)
      assert.deepEqual(invalidSmsCodePoints(styled), [])
      assert.equal(canonicalSmsBankText(styled), canonicalSmsBankText(plain))
      assert.equal(canonicalForwardedSmsIdentity('source', 'bankmehriran', styled), forwardedSmsIdentity('source', 'bankmehriran', plain))
      assert.notEqual(forwardedSmsIdentity('source', 'bankmehriran', styled), forwardedSmsIdentity('source', 'bankmehriran', plain), 'historic exact wire identities must not change')
    }
  }
  assert.equal(normalizeSmsTemplate({ ...preset, creditTemplate: wrap(preset.creditTemplate) }).creditTemplate, preset.creditTemplate)
})
test('LTR formatting cannot join numeric pieces, hide overrides, nest or remain unmatched', () => {
  const bad = ['CREDIT 12\u202a34\u202c', 'CREDIT \u202a12\u202c\u202a34\u202c', 'CREDIT 1\u202a,\u202c234', 'CREDIT ۱\u202a٬\u202c۲۳۴', '\u202a\u202aCREDIT 123\u202c\u202c', '\u202aCREDIT 123', 'CREDIT 123\u202c', '\u202a\u202cCREDIT 123']
  for (const code of ['\u202b', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069', '\u0000', '\u000c', '\u0085']) bad.push('\u202aCREDIT 123' + code + '\u202c')
  for (const message of bad) {
    assert.deepEqual(parseSmsTemplate(config, message), { ok: false, code: 'INVALID_MESSAGE' })
    assert.equal(canonicalForwardedSmsIdentity('source', 'fixture_bank', message), null)
  }
  for (const value of ['CREDIT 1,23', 'CREDIT 01', 'CREDIT 0', 'CREDIT 1,234٬567']) assert.equal(parseSmsTemplate(config, '\u202a' + value + '\u202c').ok, false)
  assert.deepEqual(parseSmsAmount(config, '\u202aDEBIT 123\u202c'), { ok: true, amountRial: '1230', direction: 'DEBIT' })
})
test('invalid SMS diagnostics contain only bounded distinct control code points', () => {
  const plain = '123456789012345678\r\n123,450+\t1405/9/9-23:45\nمانده:987,650'
  assert.deepEqual(invalidSmsCodePoints(plain), [])
  assert.deepEqual(invalidSmsCodePoints('\u202b' + plain + '\u000c\u202b\u202c'), ['U+202B', 'U+000C', 'U+202C'])
  const controls = Array.from({ length: 0xa0 }, (_, code) => String.fromCodePoint(code)).join('')
  const diagnostic = invalidSmsCodePoints(controls)
  assert.equal(diagnostic.length, 50)
  assert.ok(diagnostic.every(code => /^U\+[0-9A-F]{4}$/.test(code)))
})
test('Mehr Iran SMS accepts an unpadded hour and keeps clock values bounded', () => {
  const preset = smsBankPresets.find(item => item.bankCode === 'bankmehriran')
  const reportedShape = '123456789012345678   123,450+ 1405/9/21-7:01 مانده:111,222,333'
  assert.deepEqual(parseSmsTemplate(preset, reportedShape), {
    ok: true, notice: { accountNumber: '123456789012345678', amountRial: '123450', date: '1405/9/21', time: '7:01', kind: 'SMS_TRANSFER', direction: 'CREDIT' },
  })
  const message = time => `123456789012345678  \n123,450+\n1405/9/10-${time}\nمانده:987,650`
  for (const time of ['0:31', '00:31', '9:05', '09:05', '12:34', '23:45', '23:59']) {
    assert.deepEqual(parseSmsTemplate(preset, message(time)), {
      ok: true, notice: { amountRial: '123450', accountNumber: '123456789012345678', date: '1405/9/10', time, kind: 'SMS_TRANSFER', direction: 'CREDIT' },
    })
  }
  for (const time of ['24:00', '99:31', '0:60', '9:5', '000:31', '-1:31', '0:31:00']) {
    assert.deepEqual(parseSmsTemplate(preset, message(time)), { ok: false, code: 'NO_UNIQUE_MATCH' })
  }
  for (const control of ['\u0000', '\u001b', '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069']) {
    assert.deepEqual(parseSmsTemplate(preset, control + message('0:31')), { ok: false, code: 'INVALID_MESSAGE' })
  }
})
test('Bank Melli preset accepts the multiline transfer format and preserves the older spelling', () => {
  const preset = smsBankPresets.find(item => item.bankCode === 'bankmeli')
  const message = 'بانك ملي ايران\nانتقالي:9,966,381,380+\nحساب:59001\nمانده:10,100,512,660\n0828-18:40'
  const expected = {
    ok: true, notice: { amountRial: '9966381380', accountNumber: '59001', date: '0828', time: '18:40', kind: 'SMS_TRANSFER', direction: 'CREDIT' },
  }
  const legacy = { ...preset, creditTemplate: preset.creditTemplate.replace('انتقالی:', 'انتقال:') }
  for (const config of [preset, legacy]) {
    assert.deepEqual(parseSmsTemplate(config, message), expected)
    assert.deepEqual(parseSmsTemplate(config, message.replace('انتقالي:', 'انتقال:')), expected)
    assert.deepEqual(parseSmsAmount(config, message.replace('381,380+', '381,380-')), { ok: false, code: 'NO_UNIQUE_MATCH' })
    assert.deepEqual(parseSmsAmount(config, message.replace('381,380+', '381,380')), { ok: false, code: 'NO_UNIQUE_MATCH' })
  }
  const custom = { ...preset, creditTemplate: preset.creditTemplate.replace('انتقالی:', 'واریز:') }
  assert.deepEqual(parseSmsAmount(custom, message), { ok: false, code: 'NO_UNIQUE_MATCH' })
})
test('configuration restricts tokens, markers, and bounded ignored fields', () => {
  for (const patch of [{ bankCode: 'BAD' }, { sender: 'x\n' }, { creditTemplate: 'CREDIT {amount}{amount}' }, { creditTemplate: 'CREDIT {amount}{other}' }, { creditTemplate: '{amount}' }, { debitTemplate: config.creditTemplate }, { creditTemplate: 'CREDIT {amount}{ignore}{ignore}{ignore}{ignore}' }, { unit: 'USD' }]) assert.throws(() => normalizeSmsTemplate({ ...config, ...patch }))
})
test('adjacent numeric fields cannot shift digits between account and amount', () => {
  for (const creditTemplate of ['CREDIT {account}{amount}', 'CREDIT {account}123{amount}']) assert.throws(() => normalizeSmsTemplate({ ...config, creditTemplate }))
  assert.doesNotThrow(() => normalizeSmsTemplate({ ...config, creditTemplate: 'CREDIT {account} {amount}' }))
})
test('amount grouping and overflow fail without including message text in errors', () => {
  for (const amount of ['0', '01', '1,23', '1,234٬567', '922337203685477581']) {
    const result = parseSmsAmount(config, `CREDIT ${amount}`); assert.equal(result.ok, false); assert.equal(JSON.stringify(result).includes(amount), false)
  }
})
test('SMS source storage round trips legacy templates and versioned forwarder templates', () => {
  const template = normalizeSmsTemplate(config)
  const legacy = smsSourceStorage(template, 'EXTENDED_V1')
  assert.deepEqual(JSON.parse(legacy), template)
  assert.deepEqual(smsSourceConfig(JSON.parse(legacy)), { template, format: 'EXTENDED_V1' })
  const forwarder = smsSourceStorage(template, 'FORWARDER_V1')
  assert.deepEqual(JSON.parse(forwarder), { version: 2, format: 'FORWARDER_V1', template })
  assert.deepEqual(smsSourceConfig(JSON.parse(forwarder)), { template, format: 'FORWARDER_V1' })
  for (const stored of [legacy, forwarder]) assert.deepEqual(parseSmsAmount(smsSourceConfig(JSON.parse(stored)).template, 'CREDIT 1,234'), { ok: true, amountRial: '12340', direction: 'CREDIT' })
})
test('SMS source configuration rejects malformed and unknown wrappers', () => {
  const valid = { version: 2, format: 'FORWARDER_V1', template: config }
  for (const input of [null, [], { ...valid, version: 1 }, { ...valid, version: '2' }, { ...valid, format: 'EXTENDED_V1' }, { ...valid, format: 'UNKNOWN' }, { ...valid, extra: true }, { version: 2, template: config }, { version: 2, format: 'FORWARDER_V1' }, { ...valid, template: { ...config, extra: true } }, { ...config, extra: true }, { format: 'FORWARDER_V1', template: config }]) assert.throws(() => smsSourceConfig(input))
})
test('forwarded SMS identity normalizes text while isolating sources, banks and distinct messages', () => {
  const identity = forwardedSmsIdentity('source-a', 'bank-a', '  \u0628\u0627\u0646\u0643 \u0645\u0644\u064a\n\u06f1\u066c\u06f2\u06f3\u06f4  ')
  assert.equal(identity, forwardedSmsIdentity('source-a', 'bank-a', '\u0628\u0627\u0646\u06a9 \u0645\u0644\u06cc 1,234'))
  assert.notEqual(identity, forwardedSmsIdentity('source-b', 'bank-a', '\u0628\u0627\u0646\u06a9 \u0645\u0644\u06cc 1,234'))
  assert.notEqual(identity, forwardedSmsIdentity('source-a', 'bank-b', '\u0628\u0627\u0646\u06a9 \u0645\u0644\u06cc 1,234'))
  assert.notEqual(identity, forwardedSmsIdentity('source-a', 'bank-a', '\u0628\u0627\u0646\u06a9 \u0645\u0644\u06cc 1,235'))
  const fromEnvelope = ({ sourceId, bank, message }) => forwardedSmsIdentity(sourceId, bank, message)
  const envelope = { sourceId: 'source-a', bank: 'bank-a', message: 'CREDIT 123', token: 'first', time: 'old', version: 1 }
  assert.equal(fromEnvelope(envelope), fromEnvelope({ ...envelope, token: 'second', time: 'new', version: 2 }))
  assert.deepEqual(JSON.parse(identity).slice(0, 3), ['SMS_FORWARDER_V1', 'source-a', 'bank-a'])
})
