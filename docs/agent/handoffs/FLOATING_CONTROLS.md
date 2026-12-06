## مرز ترجمه و پرداخت بصری کنترل‌های مشترک · ۲۰۲۶-۱۲-۰۴

این ادامه در `feat/public-translation-boundary-2026-12-04` روی ممیزی
`748d46cc` انجام شد. ظاهر مرجع موبوکام، متن فارسی،
هویت برند و منوها مرجع بازبینی‌اند. اولویت این برش، جلوگیری از اجرای ترجمه روی
نمای خصوصی و اصلاح خوانایی و رفتار کنترل‌های مشترک است.

- `src/i18n/translation.ts` مسیرهای عمومی مجاز را تعریف می‌کند. `proxy.ts`
  پس از resolve مسیر canonical و کنترل نگهداری، scope هر سند را تعیین می‌کند.
  صفحهٔ خصوصی، پیش‌نمایش، درخواست دارای نشست/Authorization و گفت‌وگوی باز
  widget ترجمه نمی‌گیرند. مسیر جدید تا بررسی مالک، خارج از فهرست مجاز است.
- `TranslationDocument` انتخاب فعال را به Google Translate و Link/router
  موجود می‌رساند. مسیر عادی فارسی نرم پیمایش می‌شود. در حالت ترجمه، پیمایش
  داخلی سند تازه می‌سازد تا Google و React هم‌زمان DOM قبلی را تغییر ندهند.
  کوکی ترجمه و Authorization از cache عمومی HTML عبور می‌کنند.
- `Providers.tsx` دادهٔ حساب را در سند مهمان ترجمه‌شده نگه می‌دارد. پیام
  همگام‌سازی نشست NextAuth باعث بارگذاری سند تازه می‌شود. widget گفتگو در
  سند ترجمه‌شده اطلاعات گفتگو را بدون credentials می‌خواند و باز کردن گفتگو
  همان مسیر `chat=1` را در سند خصوصی باز می‌کند. فرم و متن گفتگو علامت
  `translate=no` دارند. این نشانه، قرارداد ترجمهٔ محتواست.
- نام قابل دسترس نشان برند از متن قابل مشاهده می‌آید. پیشنهاد ترجمه از رنگ
  خوانای توکن فعلی و feedback سبک استفاده می‌کند. دکمهٔ جست‌وجوی سینما
  گرادیان قرمز خواناتر و حرکت کوتاه دارد. متن بخش اطمینان فروشگاه طی حرکت ورود
  شفافیت کامل نگه می‌دارد. کاهش حرکت سیستم در کنترل‌های بررسی‌شده رعایت می‌شود.

- در محیط HTTPS جدا با PostgreSQL 17، Redis و Node 22 تحت UID 1000، هر ۲۹۴
  migration روی دادهٔ خالی اعمال شد و build تولید، TypeScript و ۱٬۰۴۱ trace
  manifest گذشتند. ۵۸ تست `site`، `pagecache`، `routes` و `livechat` و
  گیت‌های source، architecture، security و i18n موفق شدند. Graphify این
  worktree به‌روز شد. React Doctor روی ۱۱ فایل صفر خطا و ۲۰ هشدار گزارش کرد
  و بخش maintainability با محدودیت اجرا همراه بود.
- `scripts/translation-boundary.browser.cjs`، ۶۲ مشاهده روی build تولید
  ثبت کرد. ۴۲ نما از مسیرهای عمومی منتخب با axe برای کنتراست و نام قابل
  دسترس بررسی شدند. چهار داشبورد در روشن/تیره و دسکتاپ/موبایل آزموده شدند.
  تغییر نشست بین دو تب، باز کردن گفت‌وگوی ثبت‌شده، حفظ جهت و متن فارسی پس از
  بازگشت از ترجمه و کنترل cache در دامنهٔ این برش پوشش دارند. اسکریپت گوگل
  با پاسخ ساختگیِ تغییر‌دهندهٔ DOM بررسی شد و ترافیک بیرونی در مرورگر برقرار
  نشد. [رسید ۶۲ مشاهده](../evidence/public-translation-2026-12-04/receipt.json) · [تصاویر موبایل](../evidence/public-translation-2026-12-04/mobile-light-dark.webp)

اجرای اولیه به‌علت قطع Docker هنگام نهایی‌سازی ناتمام ماند. اجرای کامل در
شبیه‌ساز جدا با کنترل trace نهایی جایگزین آن شد.

بازگشت تغییرات بصری با همان commit ممکن است. اگر مرز ترجمه به rollback نیاز
داشت، افزونه را از مدیریت افزونه‌ها غیرفعال کنید تا widget در سند خصوصی
برنگردد. دادهٔ ورودی، تنظیمات طراحی و سابقهٔ گفتگو به migration نیاز ندارند.
در ادامهٔ بازبینی ظاهری، صفحهٔ دارای محتوای مرجع در کنار وضعیت خالی/خطا برای
هر ماژول و داشبورد نیاز به رسید جدا دارد. عکس‌های این برش، صفحه‌های منتخب و
داشبوردهای دارای دادهٔ ساختگی را پوشش می‌دهند. [خط مبنا و شکاف‌های فاز صفر](../audits/2026-12-04-platform-phase-0.md)

# Translation and chat overlap — 2026-10-15

Continue on `fix/queue-selects-chat` in `.mobocom/autonomous-foundation`; preserve the owner's independent queue/select CSS. Prior chat placement implementation remains canonical (see CHAT_PLACEMENT.md).

Actual mobile baseline reproduced `.mc-translate-button` underneath `.lc-bubble`. Fix is scoped CSS in `src/app/studio.css`: when a real `.lc-root` is present, reserve space for translation above the mobile chat launcher/composer, place its container at the other logical edge and raise it above the chat layer. Keep safe-area spacing and language-menu viewport bounds. Hide the duplicate suggestion while the language chooser is open. Without chat, existing translation placement remains. No React, settings, permission, schema or translation-provider behavior changed.

Verified via actual local PostgreSQL-backed plugins and `scripts/floating-controls.browser.cjs`:1440 light/dark,390 and320 mobile,640×360 landscape, RTL/LTR. Bounds/intersection assertions cover both launchers, translation suggestion and the chat composer. Actual Playwright clicks verify the language chooser stays accessible while chat is open; Escape and chat close work. No language was selected and no translation/content upload to Google was requested. Original chat/plugin configuration and owned staff fixtures were restored.

Evidence under root `.mobocom/floating-controls-evidence/` (baseline and final screenshots, visually inspected), `.mobocom/floating-controls-browser.log`. Use root owned fixture runner `.mobocom/run-chat-placement-browser.cjs floating-controls`; `--baseline` is only for reproducing the old CSS and must fail after the fix. Whitespace diff check passed. CSS-only batch: no new React Doctor, TypeScript, full build or release-stack success is claimed or needed to describe its scope.
