const { test } = require('node:test'), assert = require('node:assert/strict')
const { normalizeSmsTemplate, parseSmsTemplate, parseSmsAmount, smsBankPresets, invalidSmsCodePoints, canonicalSmsBankText } = require('./connected-source-loader.cjs')()('src/modules/billing/domain/pay-sms-template.ts')
const { smsSourceConfig, smsSourceStorage, forwardedSmsIdentity, canonicalForwardedSmsIdentity } = require('./connected-source-loader.cjs')()('src/modules/billing/domain/pay-sms-source.ts')
const config = { bankCode: 'fixture_bank', sender: 'fixture', creditTemplate: 'CREDIT {amount}', debitTemplate: 'DEBIT {amount}', unit: 'IRT', calendar: 'GREGORIAN' }
test('fixed bank notices survive escaped line markers and directional spacing around date punctuation', () => {
  const { decodeForwardedSms } = require('./connected-source-loader.cjs')()('src/modules/billing/server/pay/sms/forwarder.ts')
  for (const [bank, header, text] of [
    ['bankmellat', 'بانک ملت:\n', 'حساب0012345678\nواریز125,450\nمانده11,111,111\n05/09/22-12:23'],
    ['bankmehriran', 'بانک مهر ایران:\n', '0012345678\n125,450+\n1405/9/22-12:23\nمانده:11,111,111'],
    ['bankmeli', '', 'بانک ملی ایران\nانتقال:125,450+\nحساب:0012345678\nمانده:11,111,111\n0922-12:23'],
    ['bankrefah', '', 'بانک رفاه\nحساب:0012345678\nواریز:125,450\nمانده:11,111,111\n05/09/22-12:23'],
  ]) {
    const preset = smsBankPresets.find(p => p.bankCode === bank)
    const expected = parseSmsTemplate(preset, text)
    assert.equal(expected.ok, true)
    const identity = value => canonicalForwardedSmsIdentity('src', bank, value, preset)
    const styled = text.replaceAll('/', '\u200e/\u200f').replace('12:23', '12\\u200e:\\u200e23')
    for (const wire of [header + text, styled, text.replaceAll('\n', '%0D%0A'), text.replaceAll('\n', '&#10;'), text.replaceAll('\n', '\\u2028')]) {
      const raw = Buffer.from(JSON.stringify({ bank, sms: wire, token: 'fixture' }))
      const sms = decodeForwardedSms('src', raw).message
      assert.deepEqual(parseSmsTemplate(preset, sms), expected, bank)
      assert.equal(identity(sms), identity(text))
      for (const bad of [sms + ' برداشت', sms + '\n' + sms, 'کد ' + sms, sms.replace('125,450','125%0A450'), sms.replace('00123','001\\u200e23'), sms.replace('125,450','125,450-')]) {
        assert.equal(parseSmsTemplate(preset, bad).ok, false)
      }
    }
  }
})
test('unreadable fields and non-deposit texts stay rejected with bounded reasons', () => {
  const text = 'حساب0012345678 واریز125,450 مانده11,111,111 05/09/22-12:23'
  for (const [a,b,code] of [
    ['0012345678','**5678','ACCOUNT_FORMAT'], ['125,450','125.450','DEPOSIT_FORMAT'],
    ['11,111,111','11,11','BALANCE_FORMAT'], ['12:23','12:23:00','TIMESTAMP_FORMAT'],
    ['12:23','25:03','TIMESTAMP_FORMAT'], ['واریز','برداشت','DEPOSIT_LABEL_MISSING'],
    ['واریز','برداشت واریز','CONFLICTING_MARKERS'], ['واریز','واریز واریز','CONFLICTING_MARKERS'],
  ]) assert.deepEqual(parseSmsTemplate(smsBankPresets[0], text.replace(a,b)), { ok:false, code })
})
test('comparison only recognizes bounded changes to the complete rejected message', () => {
  const { compareRejectedSms } = require('./connected-source-loader.cjs')()('src/modules/billing/server/pay/sms/receipt-comparison.ts')
  const sample = 'حساب0012345678\nواریز125,450\nمانده11,111,111\n05/09/21-23:13'
  const digest = text => require('node:crypto').createHash('sha256').update(forwardedSmsIdentity('src', 'bankmellat', text)).digest('hex')
  for (const [wire, code] of [
    [sample.replaceAll('\n', ' '), 'SAME'], [sample.replaceAll('\n', '\\\\n'), 'BREAKS'],
    [sample.replaceAll('\n', ''), 'JOINED'], [sample.replaceAll('\n', '|'), 'SEPARATOR'],
    [JSON.stringify(sample), 'QUOTES'], ['{msg}', 'PLACEHOLDER'], [encodeURIComponent(sample), 'ENCODED'],
    [sample.replace('125', '120'), 'DIFFERENT'], [sample + ' برداشت', 'DIFFERENT'],
  ]) {
    assert.equal(compareRejectedSms('src', 'bankmellat', sample, digest(wire)), 'WIRE_' + code)
    assert.equal(compareRejectedSms('other', 'bankmellat', sample, digest(wire)), 'WIRE_DIFFERENT')
  }
})
test('Mellat rejection distinguishes extra wrapping, separators and trailing text', () => {
  const text = 'حساب0012345678 واریز125,450 مانده11,111,111 05/09/21-23:13'
  for (const [wire, code] of [[text.replaceAll(' ', ' | '), 'EXTRA_SEPARATOR'], ['"'+text+'"', 'EXTRA_WRAPPER'], [text+' Sender', 'EXTRA_TEXT'], ['SMS: '+text, 'EXTRA_TEXT']]) {
    assert.deepEqual(parseSmsAmount(smsBankPresets[0], wire), { ok: false, code })
  }
})
test('Mellat transport separators preserve a complete notice and replay identity, never join digits', () => {
  const bank = smsBankPresets.find(item => item.bankCode === 'bankmellat')
  const lines = ['حساب0012345678', 'واریز125,450', 'مانده11,111,111', '05/09/21-23:13']
  const identity = text => canonicalForwardedSmsIdentity('test', bank.bankCode, text, bank)
  const original = lines.join('\n')
  for (const sep of ['\\\\n', '\\\\r\\\\n', '\\u000A', '\\\n', '\u200c', '<br/>']) {
    const text = lines.join(sep)
    assert.deepEqual(parseSmsAmount(bank, text), { ok: true, direction: 'CREDIT', amountRial: '125450' }, JSON.stringify(sep))
    assert.equal(identity(text), identity(original))
    for (const bad of [text.replace('125', '12' + sep + '5'), text.replace('0012', '00' + sep + '12'), text + sep + 'برداشت', text + sep + original, text.replace('واریز', 'برداشت')]) {
      assert.equal(parseSmsTemplate(bank, bad).ok, false)
    }
    if (sep !== '<br/>') assert.equal(parseSmsAmount({ ...bank, debitTemplate: 'برداشت{amount}' }, text).ok, false)
  }
})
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
test('bank preset formatting survives the Forwarder JSON boundary with one stable identity', () => {
  const { decodeForwardedSms } = require('./connected-source-loader.cjs')()('src/modules/billing/server/pay/sms/forwarder.ts')
  const examples = [
    ['bankmellat', 'حساب0012345678 واریز790,450 مانده25,617,142 05/09/21-12:39',
      'بانک ملت\\r\\nحساب: \u200e0012345678\\nواريز: ۷۹۰٬۴۵۰ ریال\\nمانده:25,617,142\\n05/09/21 - 12:39'],
    ['bankmehriran', '0012345678 790,450+ 1405/9/21-7:01 مانده:0',
      'بانک قرض الحسنه مهر ایران\n0012345678\\n790,450 +\u200f 1405/9/21 - 7:01 مانده : 0'],
    ['bankmeli', 'بانک ملی ایران انتقالی:790,450+ حساب:0012345678 مانده:999 0921-12:39',
      'بانك ملي ايران\\nانتقالي : 790,450 +\\nحساب : 0012345678\\nمانده : 999\\n0921 - 12:39'],
    ['bankrefah', 'بانک رفاه حساب:0012345678 واریز:790,450 مانده:999 05/09/21-12:39',
      'بانک رفاه کارگران\nحساب: 0012345678\nواریز: 790,450 ریال\nمانده: 999\n05/09/21 - 12:39'],
  ]
  for (const [bank, plain, styled] of examples) {
    const preset = smsBankPresets.find(item => item.bankCode === bank)
    assert.ok(preset, bank)
    const expected = parseSmsTemplate(preset, plain)
    assert.equal(expected.ok, true, bank)
    assert.equal(expected.notice.amountRial, '790450')
    assert.equal(expected.notice.accountNumber, '0012345678')
    const wire = decodeForwardedSms('fixture', Buffer.from(JSON.stringify({ bank, sms: styled, token: 'fixture' })))
    assert.deepEqual(parseSmsTemplate(preset, wire.message), expected, bank)
    assert.equal(canonicalForwardedSmsIdentity('fixture', bank, styled, preset), forwardedSmsIdentity('fixture', bank, plain), bank)
    assert.deepEqual(parseSmsTemplate(preset, plain.replaceAll(' ', '\\n')), expected)
    assert.equal(parseSmsTemplate({ ...preset, creditTemplate: 'X ' + preset.creditTemplate }, styled).ok, false)
    for (const bad of [styled + '\n' + plain, 'رمز ' + styled, styled + ' برداشت', plain.replace('790,450', '79\u200e0450'),
      plain.replace('790,450', '790\\n450'), plain.replace('790,450', '79,0450'), plain.replace('790,450', '790,450-'),
      plain.replace('790,450', '790,450 تومان'), plain.replace('790,450', '0'), plain.replace('مانده', 'برداشت'),
      plain.replace('0012345678', '0012 345678'), plain.replace('790,450', '790,450 123'), plain.replace(/-\d+:/, '-25:')]) {
      assert.equal(parseSmsTemplate(preset, bad).ok, false, bank)
    }
  }
})
test('unsubstituted sms is distinguished from a bank pattern mismatch', () => {
  assert.deepEqual(parseSmsAmount(smsBankPresets[0], '{msg}'), { ok: false, code: 'UNRESOLVED_PLACEHOLDER' })
  assert.deepEqual(parseSmsAmount(smsBankPresets[0], '%D8%AD%D8%B3'), { ok: false, code: 'ENCODED_SMS' })
  assert.deepEqual(parseSmsAmount(smsBankPresets[0], 'حساب12345 واریز100'), { ok: false, code: 'BALANCE_LABEL_MISSING' })
  assert.deepEqual(parseSmsAmount(smsBankPresets[0], 'حساب12345واریز100مانده99905/09/21-19:40'), { ok: false, code: 'JOINED_FIELDS' })
  for (const suffix of ['999 05/13/30-19:40', '999 05/09/31-19:40', '9,99 05/09/21-19:40'])
    assert.equal(parseSmsAmount(smsBankPresets[0], 'حساب12345 واریز100 مانده' + suffix).ok, false)
})
test('reported shapes keep exact account, amount, date and time after transport formatting', () => {
  for (const [bankCode, text, accountNumber, amountRial, date, time] of [
    ['bankmellat', 'حساب0012345678\nواریز662,270\nمانده47,111,222\n05/09/21-19:40', '0012345678', '662270', '05/09/21', '19:40'],
    ['bankmehriran', '123456789012345678  \n2,000,000+\n1405/9/21-16:31\nمانده:117,000,000', '123456789012345678', '2000000', '1405/9/21', '16:31'],
    ['bankmeli', 'بانك ملي ايران\nانتقال:2,000,000+\nحساب:00123\nمانده:143,111,222\n0910-21:57', '00123', '2000000', '0910', '21:57'],
  ]) {
    const preset = smsBankPresets.find(p => p.bankCode === bankCode)
    for (const split of ['\n', '\r\n', '\\r\\n', '\\n', '<br />', '\u200f\n\u200e']) {
      const variant = text.replaceAll('\n', split)
      assert.deepEqual(parseSmsTemplate(preset, variant), { ok: true, notice: { accountNumber, amountRial, date, time, direction: 'CREDIT', kind: 'SMS_TRANSFER' } })
      assert.equal(canonicalForwardedSmsIdentity('src', bankCode, variant, preset), forwardedSmsIdentity('src', bankCode, text))
    }
    const escaped = text.replaceAll('\n', '\\n')
    for (const override of [{ debitTemplate: 'برداشت {amount}' }, { unit: 'IRT' }, { calendar: 'GREGORIAN' }])
      assert.equal(parseSmsTemplate({ ...preset, ...override }, escaped).ok, false)
  }
})
