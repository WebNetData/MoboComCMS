export type ClubMedalId = 'store' | 'journal' | 'cinema' | 'music' | 'games' | 'software' | 'forum' | 'community' | 'businesses' | 'prompt-master' | 'forms' | 'hosting' | 'membership' | 'studios' | 'celebrities' | 'mobocom-pay'

export const CLUB_MEDALS: Record<ClubMedalId, { name: string; condition: string }> = {
  store: { name: 'خریدار موبوکام', condition: 'امتیاز مثبت از یک سفارش پرداخت‌شده یا تکمیل‌شده داشته باشید.' },
  journal: { name: 'همراه مجله', condition: 'یک دیدگاه تأییدشده زیر مقاله‌ای عمومی داشته باشید.' },
  cinema: { name: 'دوست سینما', condition: 'یک نقد تأییدشده با تجربهٔ ثبت‌شده برای فیلم یا سریالی عمومی داشته باشید.' },
  music: { name: 'شنوندهٔ موبوکام', condition: 'یک نقد تأییدشده با تجربهٔ ثبت‌شده برای قطعه یا آلبومی عمومی داشته باشید.' },
  games: { name: 'همراه بازی‌ها', condition: 'یک نقد تأییدشده با تجربهٔ ثبت‌شده برای بازی عمومی داشته باشید.' },
  software: { name: 'همراه نرم‌افزار', condition: 'یک نقد تأییدشده با تجربهٔ ثبت‌شده برای نرم‌افزاری عمومی داشته باشید.' },
  forum: { name: 'عضو نشان‌دار انجمن', condition: 'یکی از نشان‌های فعال تالار گفتمان را داشته باشید.' },
  community: { name: 'نویسندهٔ جامعهٔ کاربری', condition: 'در نمایهٔ عمومی خود یک نوشتهٔ قابل مشاهده برای همه داشته باشید.' },
  businesses: { name: 'همراه کسب‌وکارها', condition: 'برای یک کسب‌وکار عمومی، تجربهٔ مکتوب و تأییدشده داشته باشید.' },
  'prompt-master': { name: 'همراه پرامپت مستر', condition: 'یک خروجی را در تاریخچهٔ پرامپت مستر سنجاق کنید.' },
  forms: { name: 'همراه فرم‌های موبوکام', condition: 'یک پاسخ معتبر در یکی از فرم‌های عمومی سایت ثبت کنید.' },
  hosting: { name: 'همراه موبوکام کلاد', condition: 'یک سرویس فعال موبوکام کلاد در حساب خود داشته باشید.' },
  membership: { name: 'عضو ویژهٔ موبوکام', condition: 'یک اشتراک ویژهٔ فعال در حساب خود داشته باشید.' },
  studios: { name: 'همراه سازندگان', condition: 'یک سازنده یا ناشر عمومی بازی یا نرم‌افزار را به علاقه‌مندی‌های خود اضافه کنید.' },
  celebrities: { name: 'دوست هنرمندان', condition: 'یک هنرمند عمومی سینما یا موسیقی را به علاقه‌مندی‌های خود اضافه کنید.' },
  'mobocom-pay': { name: 'پذیرندهٔ موبوکام‌پی', condition: 'یک حساب پذیرندگی فعال موبوکام‌پی در حساب خود داشته باشید.' },
}

export type ClubMedal = { id: ClubMedalId; earned: boolean }
