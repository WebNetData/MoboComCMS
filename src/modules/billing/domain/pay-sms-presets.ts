import type { SmsTemplateConfig } from './pay-sms-template'

const preset = (bankCode: string, creditTemplate: string): SmsTemplateConfig =>
  ({ bankCode, sender: bankCode, creditTemplate, debitTemplate: '', unit: 'IRR', calendar: 'JALALI' })

const mellat = preset('bankmellat', 'حساب{account} واریز{amount} مانده{ignore} {date}-{time}')
const mehr = preset('bankmehriran', '{account} {amount}+ {date}-{time} مانده:{ignore}')
const melli = preset('bankmeli', 'بانک ملی ایران انتقالی:{amount}+ حساب:{account} مانده:{ignore} {date}-{time}')
const refah = preset('bankrefah', 'بانک رفاه حساب:{account} واریز:{amount} مانده:{ignore} {date}-{time}')
export const smsBankPresets = [mellat, mehr, melli, refah]
const legacyMelli = melli.creditTemplate.replace('انتقالی:', 'انتقال:')

export function alternateMelliTemplate(config: SmsTemplateConfig) {
  if (config.bankCode !== melli.bankCode) return null
  if (config.creditTemplate === melli.creditTemplate) return legacyMelli
  return config.creditTemplate === legacyMelli ? melli.creditTemplate : null
}

// Keep separators between numeric fields mandatory. Only reconstruct complete, ordered
// notices, including the balance in the replay key. The template parser still validates
// amounts, time and direction. Never strip arbitrary text before/after a bank notice.
const account = String.raw`(\d{5,30})`
const amount = String.raw`([\d,٬]{1,40})`
const balance = String.raw`(0|[1-9]\d{0,39}|[1-9]\d{0,2}(?:,\d{3}){1,9}|[1-9]\d{0,2}(?:٬\d{3}){1,9})`
const stamp = String.raw`((?:\d{2}|\d{4})/\d{1,2}/\d{1,2}|\d{4}) ?- ?(\d{1,2}:\d{2})`
const deposit = 'حساب ?:? ?' + account + ' ?واریز ?:? ?' + amount + '(?: ?ریال)? ?مانده ?:? ?' + balance + '(?: ?ریال)? ' + stamp
const mellatPattern = new RegExp('^(?:بانک ملت ?:? )?' + deposit + '$', 'u')
const refahPattern = new RegExp('^بانک رفاه(?: کارگران)? ?:? ' + deposit + '$', 'u')
const mehrPattern = new RegExp('^(?:بانک (?:قرض[ ‌]الحسنه )?مهر ایران ?:? )?' + account + ' ' + amount + ' ?[+] (?:ریال )?' + stamp + ' ?مانده ?: ?' + balance + '(?: ?ریال)?$', 'u')
const melliPattern = new RegExp('^بانک ملی ایران ?:? (انتقالی?) ?: ?' + amount + ' ?[+] (?:ریال )?حساب ?: ?' + account + ' ?مانده ?: ?' + balance + '(?: ?ریال)? ' + stamp + '$', 'u')

function configuredBank(config: SmsTemplateConfig) {
  if (config.debitTemplate || config.unit !== 'IRR' || config.calendar !== 'JALALI') return null
  const bank = smsBankPresets.find(item => item.bankCode === config.bankCode)
  return bank && (config.creditTemplate === bank.creditTemplate || alternateMelliTemplate(config)) ? bank : null
}

// Normalize only explicit layout markers. A marker between two digits stays a
// boundary. Only punctuation inside a clock or a date may lose surrounding space.
function bankLayout(text: string) {
  return text.replace(/\\{1,2}(?:[rnt]|u(?:000[aAdD9]|202[89]|200[bBcCeEfF]|061[cC]|[fF][eE][fF][fF]))|\\ |<[bB][rR] ?\/?>|%0[aAdD]|&#(?:10|13);/g, ' ')
    .replace(/\\\//g, '/').replace(/[\u200e\u200f\u061c\u200b\u200c\ufeff]/g, ' ').replace(/ +/g, ' ').trim()
    .replace(/(\d) ?([/:]) ?(?=\d)/g, '$1$2')
}

const depositHead = new RegExp('^(?:بانک (?:ملت|رفاه(?: کارگران)?) ?:? )?حساب ?:? ?' + account + ' ?واریز', 'u')
const depositValue = new RegExp('^ ?:? ?' + amount + '(?: ?ریال)? ?مانده', 'u')
const depositBalance = new RegExp('^ ?:? ?' + balance + '(?: ?ریال)? ', 'u')

// Only executed after the whole-message parser rejected the input. Partial
// matches are diagnostic boundaries and never yield a transaction or an amount.
function depositFailure(text: string) {
  if (/برداشت|بستانکار نیست|برگشت|لغو/u.test(text) ||
      ['حساب', 'واریز', 'مانده'].some(label => text.indexOf(label) !== text.lastIndexOf(label))) return 'CONFLICTING_MARKERS'
  const head = depositHead.exec(text)
  if (!head) return 'ACCOUNT_FORMAT'
  const afterHead = text.slice(head[0].length)
  const value = depositValue.exec(afterHead)
  if (!value) return 'DEPOSIT_FORMAT'
  if (!depositBalance.test(afterHead.slice(value[0].length))) return 'BALANCE_FORMAT'
  return 'TIMESTAMP_FORMAT'
}

// Only report fixed categories. Never store the SMS, substrings or extracted numbers.
export function unmatchedSmsCode(config: SmsTemplateConfig, text: string) {
  if (text === '{msg}') return 'UNRESOLVED_PLACEHOLDER'
  if (/(?:%[A-Fa-f0-9]{2}){3}|(?:\\u[0-9a-fA-F]{4}){2}/.test(text)) return 'ENCODED_SMS'
  const bank = configuredBank(config)
  if (!bank) return 'NO_UNIQUE_MATCH'
  text = bankLayout(text)
  if (!text.includes('مانده')) return 'BALANCE_LABEL_MISSING'
  if (bank !== mehr && !text.includes('حساب')) return 'ACCOUNT_LABEL_MISSING'
  if ((bank === mellat || bank === refah) && !text.includes('واریز')) return 'DEPOSIT_LABEL_MISSING'
  if ((bank === mellat || bank === refah) && /مانده ?:? ?[\d,٬]+\d{2}\/\d{1,2}\/\d{1,2}-/.test(text)) return 'JOINED_FIELDS'
  if (bank === mellat || bank === refah) {
    if (/^["'«]|["'»]$/.test(text)) return 'EXTRA_WRAPPER'
    if (/[|;،]| (?:[-+/]|,) /.test(text)) return 'EXTRA_SEPARATOR'
    const start = bank === mellat ? /^(?:بانک ملت ?:? )?حساب/ : /^بانک رفاه(?: کارگران)? ?:? حساب/
    if (!start.test(text) || /\d{1,2}:\d\d .+/.test(text)) return 'EXTRA_TEXT'
    return depositFailure(text)
  }
  return 'NO_UNIQUE_MATCH'
}

function validDate(date: string) {
  const [month, day] = date.includes('/') ? date.split('/').slice(-2).map(Number) : [Number(date.slice(0, 2)), Number(date.slice(2))]
  return month >= 1 && month <= 12 && day >= 1 && day <= (month <= 6 ? 31 : 30)
}

export function presetBankText(config: SmsTemplateConfig, text: string): string | null {
  // A custom debit rule must always see the original text. Do not infer units.
  const bank = configuredBank(config)
  if (!bank) return text
  // Some phone templates escape JSON line breaks twice. Replace only known
  // separators, never unescape arbitrary values or remove boundaries in numbers.
  const plain = bankLayout(text)
  if (bank === mehr) {
    const parts = mehrPattern.exec(plain)
    if (!parts || !validDate(parts[3])) return null
    const [, number, value, date, time, remaining] = parts
    return number + ' ' + value + '+ ' + date + '-' + time + ' مانده:' + remaining
  }
  if (bank === melli) {
    const parts = melliPattern.exec(plain)
    if (!parts || !validDate(parts[5])) return null
    const [, label, value, number, remaining, date, time] = parts
    return 'بانک ملی ایران ' + label + ':' + value + '+ حساب:' + number + ' مانده:' + remaining + ' ' + date + '-' + time
  }
  const parts = (bank === mellat ? mellatPattern : refahPattern).exec(plain)
  if (!parts || !validDate(parts[4])) return null
  const [, number, value, remaining, date, time] = parts
  const prefix = bank === mellat
    ? 'حساب' + number + ' واریز' + value + ' مانده'
    : 'بانک رفاه حساب:' + number + ' واریز:' + value + ' مانده:'
  return prefix + remaining + ' ' + date + '-' + time
}
