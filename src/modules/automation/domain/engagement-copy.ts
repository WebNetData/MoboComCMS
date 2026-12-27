import { engagementMessage, type EngagementJourney, type EngagementKind } from './engagement'

const starterCopy = {
  birthday: {
    fa: { title: '{name} عزیز، تولدت مبارک', body: '{name} عزیز، برایت سالی پر از اتفاق‌های خوب آرزو می‌کنیم. با مهر، {brand}' },
    en: { title: 'Happy birthday, {name}', body: 'Dear {name}, we wish you a wonderful year ahead. With warm wishes, {brand}' },
  },
  'product-interest': {
    fa: { title: 'پیشنهادی برای شما', body: 'برای بررسی پیشنهاد فعلیِ {product}، صفحهٔ کالا را ببینید. {brand}' },
    en: { title: 'An offer for you', body: 'See the product page for the current offer on {product}. {brand}' },
  },
  'segment-offer': {
    fa: { title: 'پیشنهادی برای شما', body: 'پیشنهادهای فعلی ما را در سایت بررسی کنید. {brand}' },
    en: { title: 'An offer for you', body: 'See our current offers on the website. {brand}' },
  },
  winback: {
    fa: { title: '{name} عزیز، خوشحال می‌شویم دوباره ببینیمتان', body: 'از آخرین دیدارتان مدتی گذشته؛ هر زمان به ما نیاز داشتید کنارتان هستیم. {brand}' },
    en: { title: 'We would love to see you again, {name}', body: 'It has been a while since your last visit. We are here whenever you need us. {brand}' },
  },
} satisfies Record<EngagementKind, Record<'fa' | 'en', { title: string; body: string }>>

export function engagementStarterCopy(kind: EngagementKind) {
  return starterCopy[kind].fa
}

export function engagementNoticeCopy(journey: Pick<EngagementJourney, 'kind' | 'title' | 'body' | 'titleEn' | 'bodyEn'>, values: Record<string, string>) {
  const { fa, en } = starterCopy[journey.kind]
  const exactStarter = journey.title === fa.title && journey.body === fa.body
  const english = journey.titleEn && journey.bodyEn ? { title: journey.titleEn, body: journey.bodyEn } : exactStarter ? en : null
  return {
    titleFa: engagementMessage(journey.title, values),
    bodyFa: engagementMessage(journey.body, values),
    titleEn: english ? engagementMessage(english.title, values) : '',
    bodyEn: english ? engagementMessage(english.body, values) : '',
  }
}
