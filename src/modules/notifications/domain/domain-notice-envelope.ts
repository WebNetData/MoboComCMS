export const domainLabelPattern = '([^.\\s/<>?#@&:]+(?:\\.[^.\\s/<>?#@&:]+)+)'

const year = '[1-9][0-9]{3,5}'
const leapYear = '(?:[1-9][0-9]{1,3}(?:0[48]|[2468][048]|[13579][26])|(?:[1-9][0-9]{0,2})?(?:[2468][048]|[13579][26])00)'
export const domainEnglishDate = '('
  + '(?:[1-9]|[12][0-9]|3[01]) (?:January|March|May|July|August|October|December) ' + year
  + '|(?:[1-9]|[12][0-9]|30) (?:April|June|September|November) ' + year
  + '|(?:[1-9]|1[0-9]|2[0-8]) February ' + year
  + '|29 February ' + leapYear + ')'
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function formatDomainNoticeDate(date: string, lang: string) {
  const [day, month, fullYear] = date.split(' ')
  const value = new Date(Date.UTC(Number(fullYear), months.indexOf(month), Number(day)))
  return Number.isNaN(value.getTime()) ? undefined : new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(value)
}

export const domainTaskNotice = {
  kind: 'HOSTING',
  key: '^domain:([1-9][0-9]*):task:[1-9][0-9]*$',
  path: '/dashboard/domains/',
} as const
