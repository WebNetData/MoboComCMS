import { renderValidationTemplate, validationSource, validationTokens, type FormField, type ValidationMessage, type ValidationText } from './forms'

const englishCopy: Record<ValidationMessage, string> = {
  payload: 'The form data is invalid.',
  invalid: 'Enter a valid value for {field}.',
  required: '{field} is required.',
  tooLong: '{field} is too long.',
  rowMin: '{field}: enter at least {limit} rows.',
  rowMax: '{field}: enter at most {limit} rows.',
  file: 'Use a valid file for {field}.',
  fileExpired: 'The uploaded file is invalid. Upload it again.',
  itemMax: '{field}: select at most {limit} items.',
  option: 'Select a valid option.',
  optionMin: '{field}: select at least {limit} options.',
  lockPattern: '{field}: use at least 4 distinct points in the pattern.',
  lockPin: '{field}: enter a PIN containing 4 to 16 digits.',
  lockPassword: '{field}: enter the password.',
  email: 'Enter a valid email address.',
  tel: 'Enter a valid phone number for {field}.',
  url: 'Enter a valid URL for {field}.',
  number: 'Enter a number for {field}.',
  min: '{field} must be at least {limit}.',
  max: '{field} must be at most {limit}.',
  slot: 'Choose a valid appointment time for {field}.',
  date: 'Enter a valid date for {field}.',
  rating: 'Choose a valid rating for {field}.',
  time: 'Enter a valid time for {field}.',
  mobile: 'Enter a mobile number in the format 09xxxxxxxxx.',
  national: 'Enter a valid national ID number.',
  fx: 'Enter an amount for {field} using a supported currency.',
  fxPositive: 'The amount for {field} must be greater than zero.',
  fxMin: '{field}: minimum {limit} {currency}.',
  fxMax: '{field}: maximum {limit} {currency}.',
  textMin: '{field}: enter at least {limit} characters.',
  textMax: '{field}: enter at most {limit} characters.',
}

export const validationKey = (message: ValidationMessage) => `validation.${message}`

export function validationTemplateMatches(source: string, translation: string) {
  const tags = (text: string) => (text.match(validationTokens) ?? []).sort().join(' ')
  return tags(source) === tags(translation)
}

export const protectValidationTokens = (text: string) => text.replace(validationTokens, (_, token: string) => `⟦form-${token}⟧`)
export const restoreValidationTokens = (text: string) => text.replace(/⟦form-(field|limit|currency)⟧/g, '{$1}')

export function formValidationText(copy?: Record<string, string> | null, locale = 'fa'): ValidationText {
  return (message, field, limit, currency = '') => {
    const source = validationSource[message]
    const candidate = copy?.[validationKey(message)]
    const reviewed = candidate && validationTemplateMatches(source, candidate) ? candidate : null
    const template = reviewed ?? (locale === 'en' ? englishCopy[message] : source)
    const numberLocale = reviewed || locale === 'en' ? locale : currency ? 'en-US' : 'fa-IR'
    const label = field ? copy?.[`field.${field.id}.label`] || field.label : ''
    return renderValidationTemplate(template, label, limit?.toLocaleString(numberLocale), currency)
  }
}

const specific: Partial<Record<FormField['type'], readonly ValidationMessage[]>> = {
  email: ['email'], tel: ['tel'], url: ['url'], number: ['number'], slot: ['slot'], date: ['date'], jdate: ['date'],
  rating: ['rating'], time: ['time'], mobile: ['mobile'], national: ['national'], radio: ['option'], select: ['option'],
  repeater: ['rowMax'], checkboxes: ['option', 'itemMax'], file: ['file', 'fileExpired', 'itemMax'],
  signature: ['file', 'fileExpired', 'itemMax'], fxamount: ['fx', 'fxPositive'], devicelock: ['lockPattern', 'lockPin', 'lockPassword'],
}

export function validationMessages(fields: readonly FormField[]) {
  const keys = new Set<ValidationMessage>(['payload'])
  for (const field of fields) {
    const { type, required, min, max } = field
    if (type === 'hidden') continue
    if (required) keys.add('required')
    for (const key of specific[type] ?? []) keys.add(key)
    if (type !== 'devicelock') keys.add('invalid')
    if (!['checkbox', 'checkboxes', 'file', 'signature', 'repeater', 'devicelock'].includes(type)) keys.add('tooLong')
    if (type === 'repeater' && min) keys.add('rowMin')
    if (type === 'checkboxes' && min) keys.add('optionMin')
    if (type === 'number' && min !== undefined) keys.add('min')
    if (type === 'number' && max) keys.add('max')
    if (type === 'fxamount' && min !== undefined) keys.add('fxMin')
    if (type === 'fxamount' && max) keys.add('fxMax')
    if (type === 'text' || type === 'textarea') {
      if (min) keys.add('textMin')
      if (max) keys.add('textMax')
    }
  }
  return [...keys].sort()
}
