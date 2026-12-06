# ممیزی فاز صفر معماری و آمادگی تجاری موبوکام

۴ دسامبر ۲۰۲۶ · مبنای کد `5fe90db239b61de4888dbe19b869a3abd1257c07`، نسخهٔ ۱.۷.۳۹ · شاخهٔ محلی `audit/platform-phase-0-2026-12-04`

## نتیجه برای تصمیم مالک

قابلیت‌های اصلی برای ادامه در مالک‌های فعلی وجود دارند. شکاف‌های فوری، سقف ورودی در چند مرز HTTP و مرز ترجمهٔ حساب کاربری‌اند. آزمون خواندن Core + Magazine موفق شد. چرخهٔ نصب، worker و بازیابی آن هنوز به آزمون نیاز دارد. قرارداد قالب مستقل برای ماژول‌ها و چهار داشبورد باید رجیستری فعلی را توسعه دهد. عرضهٔ تجاری منوط به تعیین حقوق بازتوزیع و آزمون زنجیرهٔ خرید تا تمدید است.

اولین بستهٔ پیشنهادی پس از تأیید مالک، محدود کردن اجرای Google Translate به مسیرها و محتوای مجاز است. بستهٔ بعدی پذیرش بدنهٔ callback را با fixture محلی تکمیل می‌کند. پیش از گسترش قالب، نصب حداقلی و اجرای گیت module-off، قرارداد هدف و مسیر بازیابی ثبت می‌شوند.

منبع کد با `git fetch origin main` و رسید PR 565 تطبیق یافت. در زمان بررسی، PR بازی به `main` گزارش نشد. درخت PR روی `89f4c565` با درخت کامیت ادغام یکسان بود. checkout اصلی ۱۲۶ کامیت عقب‌تر از مرجع بود و تغییرات محلی داشت. شاخهٔ فروشگاه روی `c9cbfd1c` پاک بود و در PR 564 ادغام شده بود. استخراج سورس، بیلد و ثبت ممیزی در محیط مستقل انجام شد. [PR انتشار](https://github.com/WebNetData/MoboComCMS/pull/565) · [PR فروشگاه](https://github.com/WebNetData/MoboComCMS/pull/564) · [یادداشت نسخه](../../releases/1.7.39.md)

ورودی اعلان‌های FrenzyEx، Plisio، ملت و خرید اقساطی در ادامهٔ فاز یک روی PostgreSQL
آزمایشی بررسی شد. اندازهٔ بیش‌ازحد پیش از ثبت یا پردازش رد می‌شود و تسویه و ارسال
دوباره با دادهٔ آزمایشی تأیید شدند. [نتایج پذیرش و محدودیت‌ها](../handoffs/MOBOCOM_PAY.md#browser-payment-return-limits--2026-12-04)

سقف ورودی بارگذاری تصویر پروفایل و انجمن و فرم لغو عضویت خبرنامه نیز اعمال شدند.
خواندن تصویر سالم، حالت انجمن خاموش و لغو عضویت با لینک قبلی در محیط ایزوله
آزموده شدند. خواندن لوگوی PWA نیز با سقف حجم و نشان جایگزین روی PostgreSQL و مرورگر
آزموده شد. تمرین کامل نصب و بازیابی Core + Magazine در صف باقی است.
[تصویر پروفایل و انجمن](../handoffs/FORUM_ADMIN.md#profile-and-forum-image-admission--2026-12-04)
· [خبرنامه](../handoffs/CRM_ENGAGEMENT.md#newsletter-unsubscription-admission--2026-12-04)
· [آیکن نصب](../handoffs/MEDIA_LIBRARY.md#installed-app-icon-logo-source--2026-12-04)

## پوشش و وضعیت شواهد

| وضعیت | معیار استفاده |
| --- | --- |
| IMPLEMENTED | رفتار مشخص با شواهد اجرایی در دامنهٔ ثبت‌شده |
| PARTIAL | مالک و مسیر مصرف وجود دارد و پوشش یا پذیرش محدود است |
| MISSING | قرارداد یا مسیر مصرف مشخصِ موردنیاز در مالکان بررسی‌شده وجود ندارد |
| REGRESSED | نقض مشاهده‌شده در آزمون یا مسیر دارای قرارداد معلوم |
| UNVERIFIED | پوشش یا رفتار بررسی نشده، یا شاهد برای نتیجه کافی نیست |
| DEFERRED | به تصمیم مالک خارج از توسعهٔ فعلی |

موجودی ماشین‌خوان شامل ۴۶۲ فایل صفحه، ۵۷۰ فایل route، ۷۴ مالک سورس، ۴۹ manifest و ۲۰ ورودی زیرساختی نامزد است. چهار داشبورد به‌ترتیب ۴۷ فایل حساب، ۱۷ فایل ابر، دو الگوی Pay شامل مسیر پویا، و ۲۲۷ فایل Admin دارند. ۱۴ صفحه Mini App و ۱۵۵ صفحهٔ عمومی یا سیستمی نیز ثبت شده‌اند. برای هر صفحه فایل، مسیر، layout ارثی، component مستقیم، اشاره‌های قابل جست‌وجو به کنترل و literal ثبت شده است. در ۱۷۷ صفحه مالک از import صفحه یا component مستقیم به دست نیامد و باید از layout یا واسطه تعیین شود. ستون‌های مدیریت‌پذیری این صفحات تا خواندن مسیر کامل و آزمون ذخیره UNVERIFIED هستند. ۳۹۱ صفحه حداقل یک نامزد literal دارند و هر نامزد می‌تواند متن محصول، برچسب ثابت مجاز یا متن قابل مدیریت باشد. [موجودی](2026-12-04-platform-inventory.json) · [بازآفرینی](platform-inventory.cjs) · [ماتریس دامنه](../DOMAIN_CAPABILITY_MATRIX.md)

Graphify در checkout اصلی stale بود. Graphify 0.9.84 در worktree مستقل refresh شد و query انتخاب قالب ۲۳٬۹۴۱ node را در graph خواند. تحلیل مستقل AST روی ۳٬۷۶۲ فایل ۱۳٬۸۴۰ یال import/re-export ایستا و ۹ مؤلفهٔ قویاً همبند فایل یافت. دو مؤلفه از مرز دامنه عبور می‌کنند. با فشرده‌سازی فایل‌ها به نام مالک، ۶۱ مالک در یک SCC قرار دارند. ادغام گره‌های مالک می‌تواند حلقه‌ای بسازد که مسیر بازگشت فایل‌به‌فایل ندارد. بستهٔ اصلاح بر دو SCC واقعی بین‌دامنه‌ای و مصرف‌های path-based پرریسک متمرکز است. importهای پویا، اثرات worker، DB، HTTP و زمان resolve در scope این تحلیل نیستند. [موجودی یال و چرخه‌ها](2026-12-04-platform-inventory.json) · [قواعد معماری](../ARCHITECTURE.md#2-dependency-direction)

## نقشهٔ مالکیت و شکاف قابلیت

| حوزه | وضعیت | سورس و مسیر عادی | شکاف باقی‌مانده |
| --- | --- | --- | --- |
| هویت، MFA، session، RBAC، گروه و محدودیت | PARTIAL | `identity/server/{access,staff-guard}.ts`، `identity/domain/sections.ts`، ورود و بخش‌های Admin | عضویت و محدودیت فعلی مشترک‌اند. تقدم جامع گروه‌ها و اعمال lifecycle در تمام resource/workerها UNVERIFIED است. |
| تنظیمات و Audit | PARTIAL | `modules/settings/server.ts`، `platform/audit/server.ts`، `site/config/store.ts`، settings/history و named policy | CAS و invalidation موجودند. فهرست schema-driven شامل حساسیت، مصرف‌کننده، draft، diff، rollback و export در همهٔ تنظیمات کامل نشده است. |
| Module/Plugin/Extension lifecycle | PARTIAL | `platform/extensions/contracts.ts`، `extensions/server/state.ts`، `packages/server`، `/admin/extensions` | install/activate جدا و proof محلی وجود دارد. همهٔ عملیات مستقیم و workerها در Core + Magazine و حالت restore باید اثبات شوند. |
| CMS، Journal و Editor | PARTIAL | `content`، `journal`، `editor`، `/admin/pages`، `/admin/posts`، `/blog` | document مرجع، draft/revision و review موجودند. Custom Content Type و field/relation عمومی با مصرف‌کنندهٔ مطمئن به‌صورت کامل بررسی نشده‌اند. |
| قالب، پوسته، ناوبری، Studio | PARTIAL | `themes`، `modules/site`، `modules/navigation`، `/admin/studio`، `/admin/design-studio` | دامنهٔ پوشش و تضاد سیاست قالب در ماتریس زیر. |
| Cinema و Media | PARTIAL | `cinema`، `media`، `/cinema`، `/admin/cinema`، Media Library | ترکیب شخص/اثر/فصل/قسمت و درگاه امن Media موجودند. پوشش فرمت، دادهٔ provider و ضبط شرایط default نیازمند پذیرش مقصد است. |
| Music، Games، Software | PARTIAL | `music`، `games`، `software` و `media`، مسیرهای عمومی و Admin تخصصی | وضعیت نسخهٔ Game و CAS فرایند Software نیاز به بازتولید متمرکز دارد. اصلاح قبلی مخاطب playlist در این فاز بازاجرا نشد. |
| Forum، Community، Businesses | PARTIAL | `forum`، `community`، `reviews`، `businesses`، `/forum`، صفحات review و Admin | scope نظارت و قاعدهٔ حفظ دادهٔ module-off موجود است. وضعیت multi-role، مسیرهای بارگذاری و lease درخواست کسب‌وکار شواهد مستقل می‌خواهند. |
| Store، checkout، ارسال، inventory | PARTIAL | `store`، `orders`، `checkout`، `fulfillment`، `shipping`، `/products`، `/admin/store`، حساب | تحویل، کتابخانه خرید و گزینه‌های مالی نسخهٔ ۱.۷.۳۹ شواهد محلی محدود دارند. مقصد پست، چاپگر و provider تأیید نشده‌اند. |
| Billing، Wallet و Pay | PARTIAL | `billing/server/pay`، `wallet`، `/pay/merchant`، `/admin/mobocom-pay`، API نسخه‌دار | دفتر پرداخت و مالکیت واحد باقی است. پذیرش ورودی callback، اجرای واقعی بانک و پوشش قالب تأیید نشده‌اند. |
| CRM، Support، Chat، Forms و Repair | PARTIAL | `livechat`، `support`، `forms`، Admin CRM و تیکت، حساب | scope دپارتمان، FX و claim در ادامه‌های قبلی اصلاح شدند یا در سورس claim دارند. هر integration جدا آزمون می‌خواهد. حفظ Contact مستقل از User الزامی است. |
| Search، SEO، Notifications، Jobs و Cache | PARTIAL | `search`، `seo`، `notifications`، `platform/jobs`، `platform/cache` | visibility، cache و صف موجودند. پوشش outbox، حالات outage، بودجه اندازه و dataset هدف باید سنجیده شود. |
| Intelligence و Automation | PARTIAL | `ai/server/management*.ts`، `automation/server/engine.ts`، `operations/server/monitoring.ts`، API و Admin فعلی | میز کار سیگنال‌های دارای محدوده، snapshot و اقدام بازبینی‌شده دارد. پایش، سنجش قالب پیش‌نویس و بازخورد عملیات را از گزارش همان درخواست می‌خواند. شواهد سراسری ماندگاری producerهای منتخب و مقایسهٔ سرویس‌دهندگان باقی است. |
| مرکز سلامت | PARTIAL | `operations/server/monitoring.ts`، `packages/server/section-themes.ts`، `updater/server/service.ts`، `repository/server/client/license-health.ts`، `/admin/monitoring` | وضعیت تخصیص و بازگشت به ظاهر والد برای ۱۷ بخش از resolver نمایش خوانده می‌شود. نمونهٔ سرور، خطای مهارشدهٔ بارگیری را ثبت می‌کند و دو مشاهدهٔ مرورگر دربارهٔ استایل درون‌خطی و دسترسی به شیوه‌نامه جدا دیده می‌شوند. گزارش تازگی نتیجهٔ به‌روزرسان، اعتبار گواهی‌های ذخیره‌شده و ظرفیت مسیرهای محلی داده، دانلود و پشتیبان را نشان می‌دهد. پوشش خطاهای دیگر مرورگر، ذخیره‌سازی دوردست و سلامت تجاری هنوز باز است. [شواهد](../handoffs/PLATFORM_INTEGRATION.md#browser-observations-for-theme-layers) |
| Cloud، خدمات، حساب و hosting | PARTIAL | `hosting`، `server-panel`، `/cloud/dashboard` و `/dashboard` | payload server-panel، چرخهٔ delivery مقصد و تخصیص مستقل قالب هنوز در پذیرش هدف‌اند. |
| Availability، Backup، Installer، Updater | PARTIAL | `installer`، `updater`، `/api/health/{live,ready}`، بسته و manifest انتشار | گیت‌های release و ارتقای محدود وجود دارد. مجموعهٔ crash/rollback، ارتقای دادهٔ حجیم و مقصد تجاری آزمایش نشده‌اند. |
| Repository، Licensing و Kits | PARTIAL | `repository`، `packages`، `RepoProduct/RepoRelease/RepoLicense/RepoActivation` | نوع محصول و حق دسترسی جدید باید در همین قرارداد و همراه آزمون سازگاری تکمیل شوند. |
| Messenger، Marketplace چندفروشگاهی، VPN، Reseller | DEFERRED | قراردادهای موجود، manifestها و دادهٔ تاریخی | توسعهٔ جدید خارج از محدوده است. مخزن تجاری قالب/افزونه/Kit در محدوده است. |

[نقشهٔ مالکان](../MOBOCOM_MAP.md) · [ثبت قابلیت‌ها و handoff](../CAPABILITY_LEDGER.md) · [فروشگاه](../handoffs/STORE_PROFESSIONAL.md) · [پرداخت](../handoffs/MOBOCOM_PAY.md) · [حدود نسخهٔ تجاری](../handoffs/COMMERCIAL_MODULARITY.md)

## ماتریس مدیریت‌پذیری و قالب

عملیات هر ردیف به حوزهٔ همان ردیف محدود است. وضعیت مؤلفه‌های مستقیم و نخستین literal در موجودی ماشین‌خوان ثبت شده است. پیکربندی بصری با schema و دادهٔ محدود، پیکربندی کسب‌وکار با فرم تخصصی و Audit، و پیکربندی توسعه‌دهنده با نسخه و build انجام می‌شود. Protected Core شامل کنترل هویت/RBAC، اعتبار مبلغ، قیود وضعیت، نگهداری تاریخچه، مسیر بازیابی و اجرای trusted code است.

| سطح و مالک | افزودن، ویرایش، حذف/پنهان، ترتیب | ظاهر، پیش‌نمایش، بازگشت | Theme Assignment و مجوز |
| --- | --- | --- | --- |
| پوستهٔ عمومی و ناوبری، Site/Navigation | منو/زیرمنو و بخشی از مگامنو و فوتر از SiteConfig و تنظیمات نام‌دار مصرف می‌شوند. پیوند و متن ثابت در `DefaultSiteFooter.tsx` و `navigation/server/section-sources.ts` وجود دارد. Core controls محافظت می‌شوند. | template هدر/فوتر و تاریخچهٔ نام‌دار در Studio موجود است. صفحهٔ هدف و حالت module-off جدا بررسی شوند. | سراسری در `themes/runtime.ts` و Theme Chrome. `settings.manage` برای تنظیمات عمومی و guard تخصصی برای template بر اساس نوع. |
| خانه، Pages، Journal / Site و Content | بخش صفحه، بلوک، CTA، تصویر و محتوا در Builder/Editor قابل تغییر است. حذف، ترتیب و visibility در registryهایی که کنترل واقعی دارند قابل اعمال‌اند. | draft/preview/revision در مسیر ثبت‌شده. لایهٔ ساختاری ثابت و SEO با مالک صفحه. | قالب عمومی و قالب صفحه/Journal در محدودهٔ فعال. مجوز نشر و دسترسی بخش محفوظ. |
| Store، Music، Cinema، Games، Software / مالکان تخصصی | صفحات و فرم‌های دامنه محتوا و گزینه‌ها را مدیریت می‌کنند. Studio برای movie/series/track/album/game/software جایگاه‌های allowlisted دارد. ماتریس کامل کارت/خلاصه/فیلتر و label موجود نیست. | preview و بازگشت برای templateهای پشتیبانی‌شده. ادغام طبقه‌بندی، دادهٔ نمایش و کنترل تخصصی در route owner. | یک قالب Section مستقل و عمومی برای تمام مسیرهای هر ماژول MISSING. مجوز author/manager و مسیر خاص موجود. |
| Forum/Community/Businesses، Forms و صفحات دیگر | مدل، فرم، navigation و عملیات مالک مشخص‌اند. مقدارهای ثابت و مشتق‌شده با JSON route inventory یافت می‌شوند. پوشش تمام componentها UNVERIFIED است. | باید بر اساس مسیر مصرف و امکان بازگشت ثبت شود. | قرارداد انتخاب per-module در قالب فعلی پوشش داده نشده است. قابلیت‌های Business قابل غیرفعال‌سازی‌اند. |
| تنظیمات عمومی و نام‌دار Admin | `Setting` و guard مشترک، CAS/تاریخچه برای چند namespace، جست‌وجوی بخش‌ها. schema/رابط تخصصی با هم هم‌پوشانی محدود دارند. | revision/diff/preview در مالکان منتخب. صادرات و بازیابی عمومی برای secret/مالی مجاز نیست. | نمایش را از hot path منطق جدا کنید. ACL از handler، مستقلاً از ظاهر تنظیم. |
| حساب کاربری `/dashboard` | `AccountShell.tsx` و `DesignView.tsx` و surfaceهای `dashboard/account`. قالب سطح داخلی قابل تنظیم است. فراگیری config منو، خطا و جدول UNVERIFIED. | Studio template/revision روی جایگاه‌های مجاز. پوسته و منوی موبایل از قالب مستقل حساب استفاده می‌کنند. | PARTIAL. تخصیص، پیش‌نمایش، انتشار و بازگردانی قالب حساب و جداسازی آن از سه پنل دیگر در Chromium تأیید شد. |
| ابر `/cloud/dashboard` | layout ورود و دسترسی Hosting، منوی پوسته و projection فعلی. مدیریت ساختار منو در Studio هنوز اثبات نشده است. | قالب مستقل بندر ابری در Studio پیش‌نمایش، انتشار و بازگردانی می‌شود. | PARTIAL. مرورگر پوسته، منو، پیشخوان و جزئیات سرویس را در هر دو حالت نمایش بررسی کرد. |
| پی `/pay/merchant` | منو و داشبورد با کنترل دسترسی پذیرنده. تغییر ساختار منو هنوز در هدف باقی است. | قالب لاجوردی پی در استودیو پیش‌نمایش، انتشار و بازگردانی می‌شود. رنگ پرداخت عمومی از تنظیمات پایانه می‌آید. | PARTIAL. مرورگر پوسته، منو، پیشخوان، پایانه‌ها و رد دسترسی را بررسی کرد. |
| مدیریت `/admin` | `admin/layout.tsx` ترکیب `CORE`، extension و ناوبری فیلترشده. پوشش قالب محتوایی برای همهٔ فرم‌ها و جداول هنوز اثبات نشده است. | قالب گرافیت مدیریت در استودیو پیش‌نمایش، انتشار و بازگردانی می‌شود. بازیابی Core مستقل است. | PARTIAL. مرورگر نقش مالک و کارکنان محدود، پوسته، منوی موبایل، تاریخچه و بازیابی را بررسی کرد. |
| ویرایشگر توسعه‌دهنده `/admin/extensions/editor` | مجوز موجود برای source workspace و چرخهٔ پذیرش بسته. متن/فایل مجاز، validation و preview در scope فعلی. | مسیر draft/apply با journal موجود. isolated build/editor به‌همراه Diff و approval به‌صورت سراسری تکمیل نشده است. | trust بسته با Theme Type مستقل است. کد ناشناس در origin نشست اجرا نمی‌شود. |

[قالب سطح Builder](../../../src/modules/site/domain/builder-surfaces.ts) · [حل قالب سطح](../../../src/modules/site/server/builder-surfaces.ts) · [هستهٔ رجیستری](../../../src/modules/site/server/theme-index.ts) · [Visual Site Studio](../handoffs/VISUAL_SITE_STUDIO.md) · [تاریخچه تنظیمات](../handoffs/MODULE_BLOCKS_SETTINGS_HISTORY.md) · [سازمان Admin](../handoffs/ADMIN_ORGANIZATION.md)

## Gap Analysis و ترتیب تصمیم

| اولویت و یافته | شاهد، بازآفرینی و مالک | معیار پذیرش و بازگشت |
| --- | --- | --- |
| P2 · پذیرش حجم ورودی callback و upload | یافتهٔ ۱۲/۰۱ در مسیرهای FrenzyEx، Plisio، Mellat، installment، Community، Forum، Mail و PWA باقی است. parser چند مسیر سقف streaming ندارد. PWA به لوگوی تنظیم‌شده وابسته است. اثر واقعی روی CPU/RAM مقصد UNVERIFIED. | در fixture محلی اندازه در مرز، خواندن قطع‌شده و درخواست معتبر آزمون شوند. callback صحیح و وضعیت تاریخی حفظ شوند. در بازگشت محدودیت ورودی مؤثر در gateway باقی بماند و ابهام مالی وارد review شود. |
| P1 · module-off و نصب حداقلی | ۴۰ manifest ماژول و stateهای موجود. `marketplace/manifest.json` default تاریخی دارد. در fixture همهٔ ماژول‌های اختیاری جز Journal خاموش شدند و ۲۰ دریافت HTTP در مرورگر به نتیجهٔ مورد انتظار رسیدند. ماندگاری، upgrade و worker هنوز UNVERIFIED. | با snapshot خالی و ارتقای نمونه، همهٔ ماژول اختیاری خاموش جز Magazine. شبکه/صف/Query/ناوبری فقط در scope مجاز، دادهٔ قدیمی قابل restore. rollback نسخهٔ pack/تنظیمات با حفظ تاریخچه. |
| P1 · مرز ترجمهٔ حساب کاربری | مرورگر با کوکی ترجمه، script گوگل را روی `/dashboard` درخواست کرد. سه داشبورد دیگر در همین نمونه درخواست نداشتند. در harness درخواست پیش از ارسال مسدود شد. `AccountShell.tsx`، slot `dashboard.bottom` و `google-translate/client.tsx` مصرف را توضیح می‌دهند. | پنل و subtree خصوصی هیچ درخواست ترجمه به provider نداشته باشند. محتوای مجاز عمومی ترجمه شود و RTL/LTR در reload و navigation حفظ شود. rollback با opt-out افزونه روی مسیر حساس و حفظ فارسی. |
| P2 · امتداد مجوز/استحقاق تجاری | مدل Repository برای PLUGIN/THEME و گواهی امضاشدهٔ چهارده‌روزه وجود دارد. Site Limit، hostname، updatesUntil و ACTIVATE/REVOKE ثبت می‌شوند. اشتراک ماهانه/سالانهٔ Core/Module، grace، staging و انتقال هویت نصب در قرارداد جدید نیازمند طراحی‌اند. | نصب، خرید، activate، renew، grace، outage و transfer با گواهی مصنوعی؛ baseline قدیمی خواندنی بماند. rollback با گواهی معتبر آخر، quarantine تغییر جدید، حفظ نسخه و داده. |
| P1 · حقوق بازتوزیع | lockfile دارای ۵۰ ورودی `GPL-2.0-or-later` و ۱۴ ورودی شامل LGPL در پلتفرم‌های مختلف است. TinyMCE با ارجاع به license، پنج ورودی فاقد SPDX در lock، همچنین فونت و دارایی لازم است جدا ممیزی شوند. | BOM از بستهٔ واقعی نصب‌شونده/کانتینر/دارایی و نسبت آن با plugin اختیاری، متن مجوز، notice و حق عرضه را ثبت کند. توزیع دارایی حل‌نشده متوقف و نسخهٔ قابل توزیع حفظ شود. |
| P2 · چرخه و مرز مالک | SCC مستقیم Store/Support و Businesses/Vocabulary، به‌اضافه چرخه‌های داخلی Settings/Navigation/Billing/Forms. `arch:check` موفق است و این الگو را به شکل سراسری منع نمی‌کند. | یال واقعی را از JSON به فایل و public contract تطبیق دهید. در هر برش یک SCC حسب ریسک حذف و رفتار دامنه، scope، race و مقادیر مالی تکرار شوند. rollback آدرس import عمومی را حفظ کند. |
| P2 · حق انتخاب قالب و بازیابی Admin | رجیستری `ThemeIndex` و `BuilderSurface` دارای coverage محدود هستند. type بین layout هدف و trust بسته تفکیک نشده است. | اولین target نمایشی کم‌خطر با assign/unset/preview و screenshot diff. در Admin recovery ابتدا session/MFA/RBAC/Audit، سپس fallback Core. rollback با unassign/last-known-good و بدون حذف نسخه. |
| P2 · ثابت‌های واقعاً قابل مدیریت | دادهٔ header/footer و Studio مصرف‌کننده دارد. متن و ردیف‌های `DefaultSiteFooter.tsx`، `admin/layout.tsx`، `merchant-navigation.tsx` و منوهای حساب نمونه نامزدند. بعضی برای ایمنی باید ثابت بمانند. | برای هر slot کلید پایدار، مالک، default، permission، form/reader، revision و حدود بدون حذف اضافه شود. rollback هر slot به مقدار پیش‌فرض مؤثر. |
| P2 · تعارض و نسخهٔ محتوا | `software/server/releases.ts` update بر اساس id. `games/server/admin.ts` refresh نسخه بیرون transaction و delete بدون refresh. شاهد code-only. | دو نویسنده یکی 409، بدون lost update. Game با تبدیل آخرین update به DLC یا حذف، نسخهٔ معتبر و نسخهٔ دستی قدیمی حفظ شوند. rollback فقط projection، revision و روابط قبلی حفظ شوند. |
| P2 · دوام تولید رویداد Automation | `automation/server/engine.ts` lease/قرنطینه دارد. `support/server/create-ticket.ts` پس از ساخت تیکت، emitter مستقل را صدا می‌زند. اگر insert رویداد خطا دهد، ثبت منبع می‌تواند موفق باقی بماند. شاهد سورس. ثبت delivery و worker وبهوک Forms در برش قبلی جایگزین ارسال یک‌باره شده‌اند. | fault محلی بین commit و ثبت رویداد، retry بدون duplicate، worker kill/stale completion و module-off. rollback writer سازگار با حفظ receipt و بدون replay نامطمئن. |
| P2 · پوشش Solution Kit | `packages/domain/solution-pack.ts` نسخهٔ ۲ با modules، defaults، theme سراسری، nav، role template و draft page. scope داشبورد، template گردش کار، wizard نصب و channel عرضه در قرارداد فعلی مدل نشده‌اند. | بعد از Theme Assignment، preview بدون effect، stale409، dependency مشترک، حفظ نقش/محتوا و receipt. rollback حفظ binding و metadata نسخهٔ ۲. |
| P2 · یافته‌های دسترسی‌پذیری | axe در مسیرهای عمومی نام قابل دسترس متفاوت با نام قابل مشاهده برای پیوندهای برند ثبت کرد. در حساب روشن دکمهٔ پیشنهاد ترجمه و در جست‌وجوی سریال موبایل دکمهٔ ارسال، contrast issue داشتند. نمونهٔ تصاویر و selector در receipt. | اصلاح محدود نام و token در owner، آزمون keyboard/axe در همان viewport/theme، حفظ design baseline. |
| P2 · آمیختگی CSS عمومی | root layout، CSS بخش مدیریت را import می‌کند. تحلیل ۶۰ import مستقیم و ۱٬۷۷۴٬۳۷۲ بایت سورس CSS ثبت کرد. مقایسهٔ قبل/بعد bytes ارسال‌شده هنوز انجام نشده است. | انتقال تدریجی پس از شناسایی مصرف‌کننده، Portal و theme. مقایسهٔ Network/Bundles و تصاویر desktop/mobile، rollback جابه‌جایی فایل بدون تغییر token. |
| P3 · عملکرد هدف | دامنهٔ سنجش حاضر دیتابیس seed شده و workload ترتیبی loopback است. شکست یا regression عملکردی نسبت به production اثبات نشده است. | بودجهٔ p95/p99 بر دادهٔ نماینده و آزمون cold/warm، module-off و cache outage پیش/پس از هر تغییر. rollback تنظیمات با budget ثبت‌شده. |

تعریف P0 رویداد بالفعل بحرانی یا نقض مستقیم کنترل حیاتی است. در این بررسی P0 مشاهده نشد. دامنهٔ ممیزی امنیتی ایستا است و جای تست ایمن روی محیط مجاز یا تأیید امنیت تولید را نمی‌گیرد. [ممیزی امنیتی پیشین](2026-12-01-security-release.md) · [تطبیق قبلی](2026-11-24-whole-site-prebuild.md)

اصلاحات پس از ممیزی نوامبر در اولویت‌گذاری لحاظ شدند. نسخهٔ کنونی Automation از lease و quarantine استفاده می‌کند و وبهوک Forms از سوابق durable و صف موجود. این دو رفتار با مسیر producer عمومی و تمرین provider مقصد جدا هستند. برای بازتولید ایستای ingress، مالک `platform/http/multipart.ts` و `platform/http/read-json.ts` را با handler متناظر مقایسه کنید. سابقهٔ پرداخت، قرارداد امضا و حدود Trust همچنان مرجع پذیرش‌اند. [شواهد Automation](../handoffs/PLATFORM_INTEGRATION.md) · [شواهد Forms](../handoffs/FORMS_AND_OPERATIONS.md) · [قرارداد تصمیم تجاری TinyMCE](../PLATFORM_DECISIONS.md)

## Persian First و مهاجرت سازگار

۳۹ فیلد String/Json با پسوند `En/English` در PostgreSQL شناسایی شدند. فایل شواهد هر مدل، نام فیلد، خط schema و فایل‌های مصرف‌کنندهٔ هم‌نام را دارد. فیلدهای JSON تنظیمات مانند `labelEn` و copyهای i18n خارج از شمارش schema هستند. مدل‌های Page/Post هنوز ستون‌های سازگاری دارند. نام اصلی اثر، هنرپیشه یا کالای فنی، شناسه و کلید جست‌وجوی نام اصلی می‌توانند معنای دامنه‌ای داشته باشند و برای هر فیلد جدا بررسی می‌شوند. [نمونه schema](../../../prisma/schema.postgresql.prisma) · [موجودی مصرف‌کننده](2026-12-04-platform-inventory.json) · [جهت ترجمه](../../../src/i18n/translation.ts)

ترتیب مهاجرت از field و consumer شروع می‌شود. ۱) شمارش دادهٔ زنده فقط در محیط مجاز، نمونه‌برداری بر دادهٔ ساختگی برای رفتار ارتقا، و تعیین معنای هر فیلد. ۲) فرم فارسی و reader پیش‌فرض، به‌همراه سازگاری API نسخه‌دار و حفظ دادهٔ فیلدهای قبلی. ۳) علامت deprecation در خروجی‌های مجاز و archive امن پیش از حذف قراردادی. ۴) بعد از اثبات backup/restore و upgrade، باتوجه به SQLite/PostgreSQL، migration manifest و consumer gate، پاک‌سازی داده با تصمیم جدا. rollback در مرحلهٔ transitional از همان ستون‌های نگه‌داشته‌شده و release سازگار استفاده می‌کند.

## Architecture Blueprint

```mermaid
flowchart TD
  Web["Next: Public Shell · Admin · Account · Cloud · Pay · API"]
  Web --> Host["Site / Navigation / ThemeIndex + Admin controls"]
  Web --> Guards["Canonical Identity + domain permission and scope guards"]
  Host --> Typed["Approved layout slots and owner projections"]
  Guards --> Domains["Existing domain public contracts"]
  Typed --> Domains
  Domains --> Core["Settings · Audit · Media · Search · Notifications · Cache"]
  Domains --> Storage["PostgreSQL / Prisma; SQLite compatibility"]
  Domains --> Jobs["Transactional events / leased jobs"]
  Jobs --> Adapters["Provider adapters with purpose/limits"]
  Commercial["Repository / Package lifecycle / Solution Packs"] --> Host
  Commercial --> Domains
```

- Settings Registry بر مالک فعلی و namespaceهای فعلی سوار شود. هر کنترل مجاز شناسه، type/schema، default، scope، حساسیت، version claim، policy cache و مصرف‌کنندهٔ مشخص داشته باشد. diff/publish روی تنظیمات نسخه‌دار و Rollback در scope همان مالک. secret، migration و رفتار مالی در فرم دارای guard تخصصی می‌ماند.
- Theme Registry مشترک دو **نوع کاربرد** Unified و Section ارائه کند. محور اعتماد بسته، declarative یا trusted-code، از نوع قالب مستقل است. طرح پیشنهادی: targetهای public module و `account/cloud/pay/admin` در همان مالک رجیستری. تقدم محتوا: template صفحه، قالب Section، پوشش هدف Unified، سپس fallback فعلی. پوستهٔ عمومی از Unified مشترک، renderer تخصصی و guard از خود دامنه. `mobocom` و presentation موجود ابتدا به‌عنوان fallback ثبت شوند. CSS و قابلیت‌ها به target محدود باشند.
- تخصیص اتمیک و دارای تاریخچه/preview. Safe Admin Recovery از Core پیش از theme load، با هویت و Audit فعلی. Visual Studio از Builder، ThemeIndex، Component Registry و ManageBar فعلی بهره می‌برد. Developer Studio فایل مجاز را به draft و validation/preview می‌رساند. اعمال trusted code در مسیر build/review و انتشار نسخه‌دار. قرارداد مشترک باعث اجرای کد ناشناس در host نمی‌شود.
- Intelligence در همان AI owner با ورودی redacted، ACL واقعی، context محدود، budget و review/confirmation. Automation تنها با ابزار تایپ‌شده، lease و رسید؛ وضعیت نامطمئن مالی به صف بررسی می‌رود. Control Center Projection از دادهٔ سلامت canonical و providerهاست و اجرای مستقیم عملیات حساس در آن تعریف نمی‌شود.
- Distribution از Repository/Licensing/Solution Pack موجود. حق استفاده، آپدیت و پشتیبانی و وضعیت اشتراک صریح و نسخه‌دار شوند. نصب بدون activation با validation و شواهد امضا. snapshot و defaultهای مشتری برگردانده شوند و دادهٔ مشتری در revoke یا expiry باقی بماند.

## Roadmap و وابستگی بسته‌ها

| مرحله | بستهٔ اول و وابستگی | آزمون قبولی و rollback |
| --- | --- | --- |
| ۰ · ممیزی | این سند، موجودی، شواهد اندازه‌گیری و تصمیم مالک | پیوندهای معتبر، کامیت pin، بررسی مستقل مسیرهای مهم. ثبت باقی‌مانده به‌عنوان UNVERIFIED. |
| ۱ · Core | مرز اجرای Google Translate در حساب و سطح خصوصی، سپس سقف parser/handler callback در Billing روی owner فعلی. | مرورگر عمومی/خصوصی و جهت، جلوگیری از درخواست provider روی سطح خصوصی. سپس تست قرارداد callback با fixture، سقف پیش از parser، آزمون connected و scan scoped. rollback ترجمهٔ امن و review. |
| ۲ · ماژول‌ها | Core + Magazine و contract سرویس/worker؛ سپس رفع چرخهٔ Store/Support با evidence مالی | install/activate/deactivate/restore، upgrade/DB خالی، route API و queue خاموش و proof بدون حذف. rollback pack state. |
| ۳ · زبان | ابتدا مرز ترجمه و direction، سپس خواننده و فرم فارسی منتخب | Browser RTL/LTR و عدم درخواست provider از سطح خصوصی، migration/restore سازگار. rollback locale و reader. |
| ۴ · Admin | یک namespace سادهٔ موجود، همراه schema، default، diff و مدیریت‌پذیری واقعی | فرم و مصرف UI، ACL و Race/CAS، audit، preview و بازگشت. سپس تکرار روی scope فهرست نشده. |
| ۵ · قالب | ثبت Unified پیش‌فرض، stage اولیه یک target، سپس Core Recovery قبل از Admin theme | ۴ داشبورد و همهٔ targetهای affected، pixel baseline، axe و mobile/RTL، fallback token و interrupted publish. rollback unassign. |
| ۶ · Studio | مقایسهٔ نسخه‌ها، کنترل تعارض، جست‌وجوی متن، پیش‌نمایش مانیفست و بازیابی پیش‌نویس خصوصی در ویرایشگر بستهٔ موجود. ساخت قالب فرزند جامع و فرزند یک بخش تأیید شد. [شواهد اجرا](../handoffs/VISUAL_SITE_STUDIO.md#developer-studio-text-editing-and-manifest-preview--2026-12-05) | گسترش slotهای مجاز و گردش تأیید build همچنان برای ادامه ثبت شده‌اند. |
| ۷ · Intelligence | Context/AI eval و Control Center پس از schema/settings و module events | scenario خطا، redaction و authorization، budget، lease/retry و receipt، fallback و quarantine. |
| ۸ · محصول تجاری | SBOM/حقوق، قرارداد entitlement و راه‌اندازی Core + Magazine پیش از Kit تجاری | خرید/نصب/فعال‌سازی/تمدید/انقضا، lazy verification/outage، مشتری staging، پشتیبان و بازیابی. rollback گواهی و بستهٔ سالم. |
| ۹ · اعتبارسنجی سراسری | تکمیل دامنه‌ها و نصب/به‌روزرسانی روی مقصد مجاز | build/package، native PostgreSQL و upgrade، web/axe، load/Redis، security/permissions، نقشهٔ داده و rollout. |

در اولین بستهٔ توسعه، `AccountShell.tsx` و `plugins/google-translate/client.tsx` با قرارداد جهت در `app/layout.tsx` و `i18n/translation.ts` تطبیق می‌خورند. پذیرش شامل ناوبری از صفحهٔ عمومی با کوکی ترجمهٔ فعال به نمای حساب، نبود درخواست طرف سوم در subtree خصوصی، آزمون چهار داشبورد و تداوم کاربرد ترجمه در صفحهٔ عمومی است. بازگشت ایمن، ترجمه را در مسیر خصوصی غیرفعال نگه می‌دارد. در بستهٔ Billing، handlerهای ارجاع‌شده در ممیزی امنیتی با قرارداد رسمی موجود و fixture بدون اثر مالی تطبیق می‌خورند. تغییر مسیر، provider واقعی، دادهٔ تاریخی یا اجرای انتشار اختیار مستقل می‌خواهد.

## ثبت آزمون و خط مبنا

گیت‌های جداگانه `check-architecture.mjs`، `check-security.mjs`، `check-audit.mjs`، `generate-extensions.mjs --check`، `check-schema-parity.mjs`، `release-migrations.cjs` و `i18n-audit.cjs` در worktree ممیزی موفق شدند. پوشش ترجمه ۵۰۶ کلید مصرف‌شده، ۷۳۵ کلید در هر کاتالوگ و صفر کلید مفقود برای آن گیت بود. manifest انتشار ۴۱ release و صفر migration unreleased داشت. خروجی هشدار Node در گیت ساخت رجیستری ثبت شد. شواهد انتشار موجود ۱٬۲۳۵ آزمون سایت، ۳۰۰ آزمون PostgreSQL، ۲۲ آزمون Pay و ۲۹۴ migration را ثبت کرده است. آن suiteها نتیجهٔ انتشارند و در ممیزی دوباره اجرا نشده‌اند.

بیلد تولید webpack و کنترل trace روی همین کامیت در Docker با Node 22.23.3 و UID 1000 موفق شد. ۲۹۴ migration در ۶٫۷ ثانیه روی PostgreSQL 17.11 خالی با نقش غیرابرکاربر اجرا شدند و seed آغازین گذشت. بیلد ۳۹۱٫۲ ثانیه، ۱۳۱ صفحهٔ استاتیک و ۱٬۰۴۱ trace manifest داشت. نمونهٔ میانی بیلد ۱۶۹٫۸۹٪ CPU و ۴٫۶۶۲ GiB RAM مصرف کرد. `.next` برابر ۴٬۵۵۳٬۷۸۰ KiB بود که ۴٫۰ GiB آن cache بیلد است. `.next/static` برابر ۵۱ MiB بود. این اندازهٔ فایل روی دیسک است و حجم انتقال به کاربر به route و bundle بستگی دارد.

| سنجهٔ لوکال | مشاهده |
| --- | --- |
| API، ۱۲ درخواست ترتیبی HTTPS پس از دو warm-up | میانهٔ TTFB برای live/ready/session عمومی به‌ترتیب ۲۱٫۳، ۱۵٫۴ و ۱۴٫۸ ms |
| صفحهٔ عمومی با همان روش | میانهٔ TTFB خانه ۴۳٫۹، مجله ۲۶٫۰ و فروشگاه ۳۳٫۱ ms |
| PostgreSQL آزمایشی | ۳۱٬۰۴۵٬۲۹۹ بایت. EXPLAIN ANALYZE خواندن حساب با `User_email_key` به‌صورت Index Scan و ۰٫۰۳۱ ms اجرای query |
| Redis آزمایشی ۷.۴.۹ | ۱٬۰۰۰ GET و ۱٬۰۰۰ SET داخل کانتینر با یک connection. p50 هر دو ۰٫۰۳۱ ms |
| منابع runtime پیش از بار مرورگر | RAM برنامه، PostgreSQL و Redis به‌ترتیب ۳۱۷٫۶، ۶۶٫۳۸ و ۶٫۲۵۴ MiB در یک نمونه |

baseline محلی برای مقایسه با همان fixture و سخت‌افزار است. p95/p99 زیر بار، cold build تکراری، queryهای دادهٔ حجیم و مقصد نصب UNVERIFIED هستند. بسته به‌صورت تولیدی build شد، اما deploy، callback واقعی و چرخش secrets انجام نشدند. آزمون `npm audit --omit=dev` و Trivy روی npm lockfile صفر advisory گزارش کردند. Semgrep چهار قاعده روی ۶۸ فایل host-operations و Gitleaks با خروجی redacted روی یک commit انتشار، صفر finding گزارش کردند. این اسکن‌ها محدودهٔ مشخص دارند. [رسید ماشین‌خوان](../evidence/platform-phase-0-2026-12-04/receipt.json)

مجموعهٔ تصویر ۱۶ نمای ورودکردهٔ حساب/ابر/پی/مدیریت در عرض‌های ۱۹۲۰ و ۳۹۰ با روشن و تیره، ۱۸ نمای عمومی در ۱۴۴۰ و ۳۹۰ و چهار مشاهدهٔ جهت از کوکی افزونه را ثبت کرد. محتوای پوستهٔ اصلی، menu rail و ناحیهٔ محتوا در تصاویر بازبینی شد. منوی موبایل هر چهار داشبورد باز شد و با Escape بسته شد. هیچ overflow افقی در نمونه‌ها ثبت نشد. axe یافته‌های محدود جدول را ثبت کرد. تصاویر، ظاهر `mobocom` در seed پاک با حالت‌های خالی بخش‌هایی از کاتالوگ‌اند. نمای نصب‌شدهٔ Custom، محتوای تولید و Figma ویژهٔ مالک در این اجرا مقایسه نشدند. [داشبورد دسکتاپ](../evidence/platform-phase-0-2026-12-04/dashboard-desktop.webp) · [داشبورد موبایل](../evidence/platform-phase-0-2026-12-04/dashboard-mobile.webp) · [عمومی دسکتاپ](../evidence/platform-phase-0-2026-12-04/public-desktop.webp) · [عمومی موبایل](../evidence/platform-phase-0-2026-12-04/public-mobile.webp)

در چهار سناریوی کوکی `/fa/en` ریشه و جهت محاسبه‌شدهٔ محتوای اصلی LTR شدند. `lang=fa` باقی ماند چون اجرای زندهٔ ترجمه مسدود بود. خواص منطقی، آیکون‌ها، زیرمسیرها، ارائهٔ واقعی ترجمه و وضعیت ناوبری نیاز به پوشش مستقل دارند. در آزمون مجزا فقط حساب کاربری تلاش کرد script گوگل را بار کند. مرورگر همهٔ درخواست‌های بیرونی را قطع کرد. در نمونهٔ Core + Magazine، خانه، مجله، Account، Admin، فهرست مجله، session و readiness ۲۰۰ بودند و مسیرهای منتخب Store/Music/Forum/Repo/Cloud/Pay و APIهای انتخاب‌شدهٔ ماژول خاموش ۴۰۴ شدند. آزمون فقط خواندن مستقیم و نمونهٔ UI است. [رسید مرورگر](../evidence/platform-phase-0-2026-12-04/receipt.json)

پس از آزمون‌ها، کانتینرهای برنامه، PostgreSQL و Redis مخصوص ممیزی، volumeهای موقت، شبکه و فایل‌های محلی نشست آزمایشی پاک شدند. readiness برنامهٔ محلی قبلی روی درگاه ۳۰۰۰، ۲۰۰ باقی ماند. تصاویر نمونه و رسیدهای بدون secret حفظ شدند.

## پیشرفت فاز دو · نصب و چرخهٔ مجله

کامیت `6ad83a8a` انتخاب ماژول‌ها و ساخت مدیر اول را در تراکنش نصب قرار می‌دهد.
در PostgreSQL ایزوله، انتخاب نمایندگی بدون VPN هیچ تنظیم یا حسابی ذخیره نکرد و
تلاش دوباره تنها مجله را از فهرست ماژول‌های قابل انتخاب فعال کرد. خاموشی، هر دو
کار اعلان مجله و دادهٔ مقاله و دیدگاه را حفظ کرد. کار Core جلو رفت و اعلان‌های
مجله پس از فعال‌سازی، هرکدام یک بار تولید شدند. [گزارش آزمون و دامنهٔ باقی‌مانده](../handoffs/COMMERCIAL_MODULARITY.md#first-owner-install-and-magazine-lifecycle--2026-12-04)

در Chromium با عرض ۳۹۰، ساخت تولیدی `9124c08c` از دیتابیس بی‌جدول وارد ویزارد
شد. پس از ساخت جدول و ورود مدیر، مقالهٔ ساخته‌شده با CMS در خاموشی از مسیرهای
مستقیم خارج شد و پس از فعال‌سازی با همان داده برگشت. آزمون پیگیری `77a424dd` روی
PostgreSQL، تعلیق و ازسرگیری ایمیل، پیامک و اعلان فشاری صف‌شدهٔ مجله را با
ارسال‌کنندهٔ آزمایشی تأیید کرد.

نسخهٔ تازهٔ Graphify دو مسیر را برای برش بعدی از منبع استخراج کرد. نوشتن تیکت
کارشناسی در پشتیبانی به اعلان سفارش فروشگاه می‌رسد و مسیر پاسخ تیکت به‌صورت
پویا سیاست اعلان سفارش را از فروشگاه می‌خواند. این دو مسیر محل بررسی قراردادند.

در `6f09697f` خلاصهٔ روزانه هنگام صف‌گذاری و ارسال اعلان‌های مجله را در حالت
خاموش کنار گذاشت. در `e96c12a7` دو دستور ساخت اعلان سفارش از مسیر بارگذاری
نمای ترکیبی گفت‌وگو جدا شدند. مقایسهٔ گراف import قبل و بعد و بازبینی مستقل،
حذف مسیر هم‌زمان برگشت از پشتیبانی به همان نما را تأیید کردند. رابطهٔ خواندن
تیکت، کنترل زمان ارسال و سایر وابستگی‌های دامنه برقرارند. [شواهد آزمون](../handoffs/COMMERCIAL_MODULARITY.md#store-and-support-conversation-events--2026-12-04)

کارهای صف «تکمیل نام اشخاص سینما» و «اعلان انتشار اثر» از وضعیت جاری
ماژول‌ها پیروی می‌کنند. نام‌گذاری به سینما و اعلان به سینما و نظرات
وابسته است. هنگام خاموشی، ردیف و سابقهٔ تلاش برای ادامه حفظ می‌شوند.
[رفتار و شواهد](../handoffs/COMMERCIAL_MODULARITY.md#cinema-queue-lifecycle-with-optional-modules)

## پیشرفت فاز سه · جهت متن فارسی هنگام اختلال ترجمه

مرورگر روی ساخت تولیدی نشان داد که در قطع درخواست گوگل، خطای شروع مترجم یا
نرسیدن callback، صفحه به جهت منبع فارسی برمی‌گردد. کاربر می‌تواند انتخاب
خود را نگه دارد و دوباره تلاش کند یا به فارسی بازگردد. نام نویسنده در معرفی
و سربرگ مقاله جهت مستقل دارد. هشت نما در عرض‌های ۳۹۰ و ۱۴۴۰ و هر دو پوسته
با PostgreSQL ایزوله، نبود سرریز افقی و axe محدود بررسی شدند. [نتایج](../handoffs/PUBLIC_SECTIONS_QUALITY.md#persian-fallback-and-journal-author-names--2026-12-04)

آزمون جداگانه با یک صفحه و یک مقالهٔ دوزبانهٔ ساختگی نشان داد که در
`SITE_LOCALES=fa` حتی با انتخاب دستی انگلیسی، عنوان، متن و جهت فارسی
است. در `SITE_LOCALES=fa,en` همان انتخاب نسخهٔ انگلیسی ذخیره‌شده را
نمایش می‌دهد. API در هر دو حالت عنوان و متن هر دو زبان را برگرداند.
بنابراین ستون‌ها و رفتار خواننده تا مهاجرت سازگار حفظ می‌شوند.

## پیشرفت فاز چهار · پیش‌نمایش تاریخچهٔ نمادهای اعتماد

برای تنظیم نام‌دار `site.trust-seals.v1`، تاریخچهٔ موجود پیش‌نمایش
فوتر را از همان نسخهٔ خوانده‌شده نشان می‌دهد. دیدن تاریخچه هیچ تغییری
در تنظیم فعال ایجاد نمی‌کند. بازگردانی همچنان از مسیر مجاز و ممیزی‌شده
انجام می‌شود. پوشش PostgreSQL برای این تنظیم و سه مجموعهٔ مرتبط گذشت.
مرورگر در عرض‌های ۳۹۰ و ۱۴۴۰ و هر دو پوسته، مقایسهٔ خوانا بدون سرریز،
پیمایش با صفحه‌کلید و نمایش فوتر پس از بازگردانی را تأیید کرد.
این بستهٔ اول فاز چهار یک مالک و مصرف‌کنندهٔ واقعی دارد. فهرست کامل
پوشش تنظیمات، سطح مدیریت و سازوکار پیش‌نمایش برای بقیهٔ مالکان هنوز
نیاز به ادامه دارد. [قرارداد و شواهد](../handoffs/RELIABILITY_MEDIA_ADMIN.md#trust-seal-previews-in-configuration-history--2026-12-04)

## پیشرفت فاز پنج · تخصیص مستقل قالب

رجیستری فعلی قالب‌های داخلی و بسته‌ها را می‌شناسد. انتخاب
`SiteConfig.themeId` از همان رجیستری به ریشهٔ سند، هدر و فوتر می‌رسد و
برای یک بخش مستقل مناسب نیست. پیش‌نویس تخصیص محدود به یک بخش از Studio و
تاریخچهٔ فعلی استفاده می‌کند و پیش از ذخیره، نوع، نصب و سازگاری قالب
با مقصد را بررسی می‌کند. نبود تخصیص باید خروجی فعلی را برگرداند.

صفحات `/businesses` نامزد اولین آزمون‌اند. آن‌ها هم‌اکنون پوسته و
نوار بخش مشترک دارند. آزمون باید اثر انتخاب صریح را داخل محتوای همان
بخش، بازگشت پس از لغو تخصیص و تداوم رفتار هنگام خاموشی ماژول نشان دهد.
حفظ پوسته و خروجی چهار داشبورد و بخش‌های محافظت‌شده بخشی از پذیرش است.
تخصیص قالبِ مدیریت به آزمون مسیر مستقل بازیابی Core وابسته است.
Chromium دوازده نمای خط مبنا از کسب‌وکارها، خانه و چهار داشبورد را
در موبایل تیره و دسکتاپ روشن ثبت کرد. غیرفعال‌کردن دوبارهٔ ماژول
با پاسخ ۴۰۴ مسیر کسب‌وکارها و پاسخ ۲۰۰ خانه در محیط ایزوله تأیید شد.
اولین تخصیص در استودیوی سایت پیاده و تأیید شد. پیش‌نمایش، انتشار،
بازگشت به ارث‌بری و بازیابی هر دو نسخه در مرورگر اجرا شدند. پوشش
مرورگر شامل فهرست، پروفایل و فعالیت‌های کسب‌وکارها بود. مقادیر قالب
خانه و چهار داشبورد در موبایل تیره و دسکتاپ روشن قبل و بعد برابر
بودند. گام بعد مسیر مستقل بازیابی مدیریت در Core و سپس ادامهٔ
تخصیص قالب برای مقصدهای دیگر است.
[شواهد و بازگشت](../handoffs/VISUAL_SITE_STUDIO.md#business-experiences-section-theme--2026-12-04)

### بازیابی ظاهر مدیریت

مسیر مستقل بازیابی با ورود فعلی و عامل دوم در Chromium آزموده شد.
استایل ساختگی پنهان‌کنندهٔ بدنه مانع ورود در این مسیر نشد. بازگردانی
قالب و حذف استایل سفارشی دو اقدام جدا با نسخه و ممیزی مشترک تنظیمات
هستند. [شواهد و محدودهٔ بازیابی](../handoffs/VISUAL_SITE_STUDIO.md#core-appearance-recovery--2026-12-05)

### تخصیص قالب داشبورد حساب

استودیوی سایت از همان تنظیمات نسخه‌دار برای تخصیص قالب نیلی به
`/dashboard` استفاده می‌کند. پوسته، منو و محتوای حساب در محدودهٔ
قالب قرار دارند و قالب محتوایی Builder داخل پوسته اعمال می‌شود.
Chromium چهار ترکیب عرض و حالت نمایش، پیش‌نمایش، انتشار، منوی
موبایل، تاریخچه و بازیابی نسخهٔ پیش‌فرض را اجرا کرد. مقادیر قالب
خانه، کسب‌وکارها و داشبوردهای ابر، پی و مدیریت در دو ترکیب مرجع
برابر ماندند. [شواهد قالب حساب](../handoffs/VISUAL_SITE_STUDIO.md#account-dashboard-section-theme--2026-12-05)

### تخصیص قالب پنل ابر

استودیو قالب مستقل بندر ابری را با همان تاریخچهٔ تنظیمات منتشر
می‌کند. قالب پس از کنترل دسترسی Hosting به پوسته، منوی موبایل،
پیشخوان و جزئیات سرویس می‌رسد. مالکیت سرویس و خاموش و روشن
شدن ماژول با دادهٔ آزمایشی بررسی شدند.
[شواهد قالب ابر](../handoffs/VISUAL_SITE_STUDIO.md#cloud-dashboard-section-theme--2026-12-05)

### تخصیص قالب پنل پذیرندگان پی

قالب لاجوردی پی پس از بررسی پذیرندگی فعال به پوسته می‌رسد.
مرورگر واکنش استودیو برای مدیر بدون پذیرندگی، حالت‌های رد دسترسی،
فهرست پایانه‌ها و حفظ رنگ صفحهٔ پرداخت را بررسی کرد. ۲۲ مجموعهٔ
PostgreSQL پی و آزمون ارتقای سوابق تسویه گذشتند.
[شواهد قالب پی](../handoffs/VISUAL_SITE_STUDIO.md#pay-merchant-dashboard-section-theme--2026-12-05)

### تخصیص قالب پنل مدیریت

قالب گرافیت مدیریت پس از احراز نشست و نقش به پوستهٔ مدیریت اعمال
می‌شود. ابزارها قبل و بعد در هر نقش برابر بودند. پیش‌نمایش مشاهده‌ای،
انتشار، تاریخچه و بازیابی از Core در مرورگر اجرا شدند. چهار داشبورد
اکنون از تخصیص مستقل استفاده می‌کنند. توسعهٔ قالب مستقل بخش‌های عمومی
و چرخهٔ نصب و عرضهٔ قالب بخش باقی است.
[شواهد مدیریت](../handoffs/VISUAL_SITE_STUDIO.md#admin-dashboard-section-theme--2026-12-05)

### تخصیص قالب مجله

استودیو قالب کهربا را برای محتوای فهرست، آرشیو و مقاله منتشر
می‌کند. مرورگر جست‌وجو، دیدگاه تأییدشده، قالب Builder، نسخهٔ
دوزبانه و خاموشی ماژول را آزمود. بعد از برگشت به ارث‌بری، تصویر
سربرگ آرشیو با خط مبنا برابر بود. پوشش مستقل بخش‌های عمومی دیگر
و چرخهٔ نصب و عرضهٔ قالب بخش باقی است.
[شواهد مجله](../handoffs/VISUAL_SITE_STUDIO.md#journal-section-theme--2026-12-05)

### تخصیص قالب موزیک

قالب یشم برای خانه، فهرست‌ها، جزئیات و صفحهٔ ساخته‌شده با Builder
در استودیو قابل پیش‌نمایش و انتشار است. در Chromium، رنگ ناوبری
مشترک، سینما و پخش‌کننده ثابت ماند و صدا هنگام رفتن از آهنگ به آلبوم
ادامه داشت. مرورگر دسترسی مالک پلی‌لیست، رد دسترسی دیگران، خاموشی
ماژول و بازگشت از تاریخچه را بررسی کرد. گام بعد قالب سینماست.
[شواهد موزیک](../handoffs/VISUAL_SITE_STUDIO.md#music-section-theme--2026-12-05)

### تخصیص قالب سینما

قالب اخگر خانه، فهرست و جزئیات فیلم و سریال و قالب‌های صفحه‌ساز
را پوشش می‌دهد. مرورگر جست‌وجو، تغییر فصل، آدرس قدیمی اثر،
پخش فایل محلی، دسترسی گروهی، خاموشی ماژول و بازگشت از تاریخچه
را آزمود. آزمون رنگ ناوبری، موزیک، بازی و پخش‌کنندهٔ مشترک
برابر بود. مرحلهٔ بعد قالب مستقل بازی است.
[شواهد سینما](../handoffs/VISUAL_SITE_STUDIO.md#cinema-section-theme--2026-12-05)

### تخصیص قالب بازی

قالب کبالت روی خانه، فهرست، تقویم، رتبه‌بندی، مجموعه و جزئیات بازی
اعمال می‌شود. در Chromium جست‌وجو، فیلتر، نقد، دانلود فایل محلی، خاموشی
ماژول و بازگشت از تاریخچه آزموده شد. آزمون دسترسی، وصلهٔ آینده و
فایل محدود به گروه را برای مهمان بسته دید. مقصد عمومی بعدی نرم‌افزار است.
[شواهد بازی](../handoffs/VISUAL_SITE_STUDIO.md#games-section-theme--2026-12-05)

قالب آمتیست به فهرست، صفحهٔ نرم‌افزار و آرشیو نسخه‌ها رسید. فیلتر
سازگاری، برابری SHA-256 کپی‌شده با فایل دانلودشده، دسترسی نسخه و
بازگشت از تاریخچه در مرورگر و PostgreSQL محلی تأیید شدند. دوازده
نمای ارث‌بری تالار برای مرحلهٔ بعد ثبت شدند.
[شواهد نرم‌افزار](../handoffs/VISUAL_SITE_STUDIO.md#software-section-theme--2026-12-05)

قالب فیروزه به فهرست، دسته، موضوع و ویرایشگر تالار رسید. مرورگر
دسترسی موضوع خصوصی، پیش‌نمایش ویرایشگر، حفظ ظاهر ارث‌بری و بازگشت از
تاریخچه را تأیید کرد. اعلان نگهداری برای نقش‌های محدود نمایش داده
شد. کد HTTP صفحه در آزمون محلی باز است.
[شواهد تالار](../handoffs/VISUAL_SITE_STUDIO.md#forum-section-theme--2026-12-05)

قالب مس به ویترین، فهرست، فیلتر موبایل و جزئیات محصول رسید. مرورگر
صفحه‌ساز، فیلتر و افزودن گزینهٔ محصول به سبد آزمایشی را تأیید کرد.
دامنهٔ قالب به محتوای عمومی فروشگاه محدود است. خط پایهٔ جامعهٔ
کاربری برای ادامه ثبت شد.
[شواهد فروشگاه](../handoffs/VISUAL_SITE_STUDIO.md#store-section-theme--2026-12-05)

قالب رز به فهرست اعضا، فید، پست و پروفایل جامعهٔ کاربری رسید.
مرورگر حریم خصوصی پست و پروفایل و بازگشت به نمایهٔ تالار در حالت
خاموش را تأیید کرد. پیوندهای داخل متن پست در هر دو ظاهر زیرخط دارند.
[شواهد جامعهٔ کاربری](../handoffs/VISUAL_SITE_STUDIO.md#community-section-theme--2026-12-05)

قالب آبی پشتیبانی به مرکز تیکت حساب رسید. دسترسی تیکت، ظاهر فرم،
پیش‌نمایش فقط‌خواندنی و ارث‌بری از قالب حساب در مرورگر تأیید شدند.
[شواهد پشتیبانی](../handoffs/VISUAL_SITE_STUDIO.md#support-section-theme--2026-12-05)

قالب مستقل مدیریت مشتریان برای میز، پرونده، فرصت‌ها و پیگیری‌ها
در استودیو فعال شد. مرورگر جست‌وجو، پرونده و منع دسترسی کارمند
نامرتبط را تأیید کرد. فروش حضوری و تعمیر مرحلهٔ بعدند.
[شواهد مدیریت مشتریان](../handoffs/VISUAL_SITE_STUDIO.md#crm-section-theme--2026-12-05)

قالب فروش حضوری و قالب تعمیر از استودیو مستقل اعمال می‌شوند.
لحظهٔ رهگیری رسید، پنهان‌بودن پاسخ خصوصی، ظاهر صندوق و بازگردانی
هر دو انتخاب در محیط ایزوله بررسی شد.
[شواهد فروش حضوری و تعمیر](../handoffs/VISUAL_SITE_STUDIO.md#retail-and-repair-section-themes--2026-12-05)

نصب ZIP محلی قالب بخش و تخصیص آن در استودیو برای مجله و پنل مدیریت
در مرورگر تأیید شد. آزمون PostgreSQL بازگردانی بسته و انتخاب، حفظ
سوابق و ناسازگاری با قالب عمومی را پوشش داد.
[شواهد بستهٔ قالب بخش](../handoffs/VISUAL_SITE_STUDIO.md#installable-section-palettes--2026-12-05)

انتشار امضاشده و اعتبارسنجی محلی مجوز قالب بخش نیز در مخزن موجود
پیاده شد. مرورگر نصب قالب پولی با مجوز آزمایشی و ارث‌بری پس از لغو
را تأیید کرد. مدل اشتراک دوره‌ای و عرضهٔ زنده همچنان بازند.
[شواهد انتشار امضاشده](../handoffs/COMMERCIAL_MODULARITY.md#signed-section-palettes--2026-12-05)

## پیشرفت فاز شش · انتخاب نسخهٔ دقیق بستهٔ کددار

فهرست افزونه‌ها و ویرایشگر، پیش از آماده‌سازی سورس، فهرست فایل‌ها و مقصد
را نشان می‌دهند. PostgreSQL رد تأیید پس از تغییر محتوا، تغییر مقصد و شروع
لغو را تأیید کرد. مرورگر تعارض دو نشست و بازبینی مجدد را در همان مسیر
مدیریت پوشش داد. ویرایشگر هم رنگ‌بندی نحو و پیشنهاد محلی را در کنار
ذخیرهٔ فارسی، جست‌وجو، تاریخچه و پیش‌نویس خصوصی پیاده می‌کند. در دوازده
بررسی محدود axe روی جریان‌های ویرایشگر خطایی ثبت نشد. میزبان ساخت جداگانه
با PostgreSQL تازه رسید امضاشده صادر کرد و اعتبارسنج بسته آن را با همان
نسخه تطبیق داد. اتصال خروجی مهرشده به تأیید استقرار و بازگشت نسخه باز است.
[تحویل استودیوی توسعه‌دهنده](../handoffs/VISUAL_SITE_STUDIO.md#code-package-source-review)
[شواهد رسید ساخت](../handoffs/VISUAL_SITE_STUDIO.md#signed-build-receipt-at-git-source-admission)

## تطبیق تعهدات سند مالک

| بندهای مرجع | محل شواهد و بسته |
| --- | --- |
| ۱ تا ۶ · اصول، ممیزی و Core/module lifecycle | مالکیت، موجودی، Graphify و P1 نصب حداقلی، مرحله ۲ |
| ۷ تا ۱۰ · Admin، Configuration و CMS | ماتریس پوشش، schema و انتشار CMS، مراحل ۴ و ۶ |
| ۱۱ تا ۱۲ · زبان و جهت | inventory ستون/مصرف، مهاجرت سازگار و آزمون direction، مرحله ۳ |
| ۱۳ تا ۲۰ · دو نوع قالب، داشبوردها، پوسته و recovery | ماتریس قالب، blueprint و baseline، مرحله ۵ |
| ۲۱ تا ۲۳ · Studio و UI | مالکان قبلی، scopes و Draft/Preview، مراحل ۴ تا ۶ |
| ۲۴ تا ۲۸ · AI، Automation، سلامت و عملکرد | وضعیت runtime و performance baseline، مرحله ۷ |
| ۲۹ تا ۳۴ · محصول، Kit، Repository، مجوز و امنیت | مالک تجاری موجود و گیت حقوق/امضا/اختیار، مراحل ۱ و ۸ |
| ۳۵ تا ۴۰ · کیفیت، regression، ایجنت و تداوم | evidence receipt، قواعد تست، اسناد مرکزی و تصمیم مالک |
| ۴۱ تا ۴۵ · roadmap، ۳۴ خروجی، قبولی و گیت تأیید | این سند، موجودی پیوندخورده، اسناد تصمیم و پذیرش هر بسته. گیت تأیید مالک باز است. |

[متن راهبردی مالک](../requirements/platform-intelligence-commercial-2026-12-04.md) · [تصمیم‌های مالک](../PLATFORM_DECISIONS.md) · [نقشهٔ اجرا](../IMPLEMENTATION_ROADMAP.md)
