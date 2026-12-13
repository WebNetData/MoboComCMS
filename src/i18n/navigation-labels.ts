// Older menu presets stored only the Persian caption. Authored translations take priority.
const english: Record<string, string> = {
  'خانه': 'Home', 'فروشگاه': 'Shop', 'مجله': 'Magazine', 'موزیک': 'Music', 'موسیقی': 'Music', 'بازی': 'Games',
  'فیلم و سریال': 'Movies & series', 'نرم‌افزار': 'Software', 'تالار گفتمان': 'Forums', 'کسب‌وکارها': 'Businesses',
  'به‌روزشده‌ها': 'Recently updated', 'پردانلودها': 'Most downloaded', 'رایگان‌ها': 'Free', 'پلتفرم‌ها': 'Platforms',
  'بازی برای': 'Games for', 'تازه‌ترین‌ها': 'Latest', 'تقویم انتشار': 'Release calendar', 'برترین‌ها': 'Top rated',
  'مجموعه‌ها': 'Collections', 'زبان و گویش': 'Languages & dialects', 'آهنگ‌ها به زبان': 'Songs by language',
  'تازه‌ترین آهنگ‌ها': 'New songs', 'پربازدیدها': 'Most viewed', 'آلبوم‌ها': 'Albums', 'هنرمندان': 'Artists',
  'پلی‌لیست‌ها': 'Playlists', 'پلی‌لیست‌های من': 'My playlists', 'آهنگ‌های دلخواه': 'Liked songs',
  'فیلم‌ها': 'Movies', 'سریال‌ها': 'TV series', 'جست‌وجوی پیشرفته': 'Advanced search', 'دوبله فارسی': 'Persian dub',
  'برترین‌های IMDb': 'IMDb top rated', 'تقویم پخش': 'Release calendar', 'بی‌پاسخ‌ها': 'Unanswered', 'موضوع جدید': 'New topic',
  'شگفت‌انگیزها': 'Special offers', 'پرفروش‌ترین‌ها': 'Best sellers', 'مقایسهٔ کالا': 'Compare products',
  'تازه‌ترین مطالب': 'Latest stories', 'اخبار': 'News', 'خبر': 'News', 'آموزش': 'Tutorials', 'نقد و بررسی': 'Reviews',
  'تخفیف و رویداد': 'Deals & events', 'فناوری': 'Technology', 'راهنمای خرید': 'Buying guides',
  'ساخت پرامپت': 'Create a prompt', 'همهٔ الگوها': 'All templates', 'تاریخچهٔ من': 'My history', 'کشف کنید': 'Discover',
  'پرطرفدار': 'Popular', 'تقویم انتشار بازی': 'Game calendar', 'فیلم‌ها و سریال‌های تازه': 'New movies & series',
  'آهنگ‌های تازه': 'New music', 'آخرین نرم‌افزارها': 'Latest software', 'تازه‌های مجله': 'Latest stories',
  'مجموعه‌ها و ابزارها': 'Collections & tools', 'پرامپت مستر': 'Prompt Master', 'مجموعه‌های منتخب': 'Featured collections',
  'مقایسهٔ محصولات': 'Compare products', 'علاقه‌مندی‌های من': 'My favorites', 'خرید': 'Shopping', 'همهٔ محصولات': 'All products',
  'سبد خرید': 'Cart', 'پیگیری سفارش': 'Track order', 'باشگاه ویژه (VIP)': 'VIP club', 'دانلود و کتابخانه': 'Downloads & library',
  'بازی‌ها': 'Games', 'نرم‌افزارها': 'Software', 'مخزن فایل': 'File library', 'جامعه': 'Community',
  'گفت‌وگو و دنبال‌کردن': 'Discuss & follow', 'تازه‌های جامعه': 'Community feed', 'تالار گفت‌وگو': 'Forums', 'افراد': 'People',
  'چهره‌ها و کسب‌وکارها': 'People & businesses', 'کسب‌وکارها و نظرها': 'Businesses & reviews', 'راهنما و پشتیبانی': 'Help & support',
  'کمک': 'Help', 'پشتیبانی و تیکت': 'Support & tickets', 'خبرنامه': 'Newsletter', 'قوانین و همکاری': 'Policies & partnerships',
  'تبلیغات در موبوکام': 'Advertise on MoboCom', 'حساب من': 'My account', 'همهٔ هنرمندان': 'All artists',
  'چهره‌های موسیقی': 'Music artists', 'چهره‌های سینما': 'Film personalities', 'همهٔ کسب‌وکارها': 'All businesses',
  'فعالیت‌ها و درخواست‌های من': 'My activity & requests', 'اکانت‌های پریمیوم': 'Premium accounts',
  'گیفت کارت': 'Gift cards', 'خدمات ارزی': 'International payments', 'اپل': 'Apple', 'استیم': 'Steam', 'پلی‌استیشن': 'PlayStation',
  'اسپاتیفای': 'Spotify', 'تلگرام پریمیوم': 'Telegram Premium', 'شارژ کیف پول': 'Top up wallet', 'پرداخت با ویزا کارت': 'Pay with Visa',
  'تحویل آنی و گارانتی': 'Instant delivery with warranty', 'اپل، گوگل، استیم': 'Apple, Google, Steam',
  'پرداخت سایت‌های خارجی': 'Pay international websites', 'نرخ روز، انجام سریع': 'Live rates, fast processing',
  'یک‌ماهه و سه‌ماهه': 'Monthly and quarterly', 'خرید آنی اکانت، گیفت کارت و خدمات ارزی': 'Instant accounts, gift cards & international payments',
  'فارسی': 'Persian', 'انگلیسی': 'English', 'ترکی': 'Turkish', 'عربی': 'Arabic', 'پاپ': 'Pop', 'رپ': 'Rap', 'راک': 'Rock',
  'اکشن': 'Action', 'ماجراجویی': 'Adventure', 'ورزشی': 'Sports', 'ترسناک': 'Horror', 'درام': 'Drama', 'کمدی': 'Comedy',
  'ترانه‌سرا': 'Lyricist', 'آهنگساز': 'Composer', 'تهیه‌کننده': 'Producer', 'تنظیم‌کننده': 'Arranger', 'میکس و مستر': 'Mixing & mastering',
}

export function englishLabel(value: string): string {
  const key = value.trim()
  if (Object.hasOwn(english, key)) return english[key]
  if (key.startsWith('دسته‌های ')) return englishLabel(key.slice('دسته‌های '.length)) + ' categories'
  return key.replace(/^نسخهٔ /, 'Version ')
}
