# Platform growth · 2026-12-14

Branch `feat/platform-growth` started at `ffaf5021` after #642. This change extends ten existing work areas. The checklist below separates delivered work from the larger roadmap. No new settings registry, scheduler, permission, migration, provider or wallet row type. The previous [platform workspaces](PLATFORM_WORKSPACES.md) remain in place.

## راهنمای استفاده

| بخش | مسیر و روش استفاده |
| --- | --- |
| مدیریت هوشمند | در `/admin/ai/management` بخش را انتخاب کنید. در گزارش امروز می‌توانید «گزارش فقط فوری‌ها» را انتخاب کنید. اگر تحلیل دستی را اجرا کنید، پیشنهاد مدل هم با برچسب بازبینی در متن گزارش می‌آید. |
| فروشگاه | در `/admin/store/marketing` زبانهٔ «سبدهای رهاشده» را باز کنید. بازهٔ اکنون تا ۴۸ ساعت بعد را انتخاب کنید. این تخمین فقط شرط زمانی سبدهای فیلترشده را می‌سنجد و پیامی نمی‌فرستد. |
| باشگاه | در همان صفحه، زبانهٔ «باشگاه مشتریان» مقدار هدیهٔ بازدید روزانه را تعیین می‌کند. صفر آن را خاموش نگه می‌دارد. در `/dashboard/club` اعضایی که قبلاً از خرید امتیاز گرفته‌اند روزی یک بار به وقت تهران می‌توانند پاداش بگیرند. برآورد خرید بعدی تعهد مالی ایجاد نمی‌کند. |
| زبان و سئو | در `/admin/translations` نوع محتوا و جست‌وجو را تعیین و گزارش پوشش را باز کنید. بررسی را می‌توان متوقف و تا زمانی که صفحه باز است ادامه داد. مخرج درصد، منابع عمومی بررسی‌شده است. برای انتشار همچنان بازبینی لازم است. |
| موبوکام پی | در `/admin/mobocom-pay/operations` بانک یا حساب را انتخاب کنید و «مقایسهٔ منابع انتخاب‌شده» را باز کنید. نرخ رد به پیام‌های یکتا و سهم تأیید به واریزهای شناسایی‌شده مربوط است. دسترسی محدود به فاکتورها می‌تواند تعداد تأییدهای قابل مشاهده را کاهش دهد. |
| تجربه شخصی | در `/dashboard/library` پیشنهادهای مجاز را بر اساس منشأ انتخاب کنید. پنهان‌سازی موقتی است و با بازگردانی یا بارگذاری دوباره از بین می‌رود. |
| استودیو | در `/admin/theme-builder` آزمون قواعد نمایش را باز کنید. نوع صفحه، شناسه و دسته را وارد کنید. وضعیت پیش‌فرض، قالب برنده و گزینه‌های دیگر با اولویت پایین‌تر دیده می‌شوند. |
| ابر | در `/cloud/dashboard` ابتدا فهرست سررسیدها را فیلتر کنید. فایل ICS را با زمان یادآوری دلخواه دریافت و در تقویم شخصی وارد کنید. این فایل خصوصی همگام‌سازی زنده ندارد. |
| فلو | در `/admin/automation` شبیه‌ساز را با دادهٔ ساختگی بررسی کنید. قوانین جدید و نسخه‌های ساخته‌شده از الگوها خاموش شروع می‌شوند. گزارش تلگرام و هشدار افت برای مدیر کامل قابل انتخاب‌اند. پیش از فعال‌سازی، اتصال تلگرام حساب مدیر و زمان ارسال را بررسی کنید. |
| سلامت | در `/admin/monitoring` گروه‌های کوئری کند و خطاهای تکراری را ببینید. در `/admin/analytics` گزارش صفحه‌های پیدانشده را بررسی کنید. این گزارش از بازدید مرورگر و مسیر پالایش‌شده استفاده می‌کند. |

## Boundaries and remaining work

1. AI recommendations come from the existing explicit analysis action. The optional Telegram digest compares two complete Tehran days, using paid IRT orders grouped by creation, recorded views and failed payment attempts. Missing comparison data cannot trigger numeric thresholds. No arbitrary Telegram target or text. Full administrator status, account restrictions and current private binding are rechecked. One processed automation receipt per rule/day precedes the send. An ambiguous failure needs review, with no automatic resend. Full cross-module prediction and automatic content planning remain open.
2. Recovery uses the currently loaded cart slice. Broader dynamic offers, price-drop journeys and fully allocated per-SKU net profit remain open.
3. Existing tiers, checkout earning, referrals and wallet redemption remain with their owners. Daily bonus is zero by default. A historical positive purchase earning qualifies the member even if an order was later returned. No new prize catalog or configurable mission builder.
4. The edition report scans pages and posts, 20 source candidates per request. Concurrent editorial changes may require restarting. The cache remembers validated matching grouped prompts for up to six hours, with an exact source/version, language and prompt key. Manual regeneration bypasses it. Wider media/product translation and persistent terminology management remain open. Coverage does not prove indexing.
5. SMS comparison is read-only. No routing, threshold, account, settlement, fraud detection or daily capacity policy changes.
6. Library controls preserve server eligibility. No new cross-device preferences, homepage ranker or playback synchronization.
7. The template probe uses published conditions with the chosen context. It does not replace the editor, emulate all surface contexts or introduce a new package format.
8. Calendar entries exclude elapsed deadlines. Alarms that would already have elapsed are omitted. Provider-specific DNS, upgrade, backup and uptime integrations require separate verification.
9. Simulation covers conditions on saved rules. Cooldowns, consent, runtime delivery and provider status remain execution concerns. New event bridges to every other module are outside this increment.
10. Monitoring groups the existing bounded process samples. Client 404 signals may be missing or spoofed. The analytics table is indicative only. No external crawler or automatic repair runs.

## Validation and rollback

- Final PostgreSQL rerun passed all 12 targeted checks (`content-translation ai-management ai-management-reviews operations-health automation-event-recovery commercial-marketing-desks commercial-growth cloud-workspace hosting-renewal builder-history pay-routing-operations analytics-integrity`) and all 22 checks in `npm run test:pg -- --pay`. The routing check overlaps the two sets. Temporary containers and their network were removed. The local review app and database stayed up.
- Disposable PostgreSQL, no .env, generated client and deploy migrations. Connected coverage includes automation recovery, missing-page tracking, language authorization and rollback retry, paid operations and concurrent daily claims. Eight simultaneous claims produced one credit. Two workers and a retry produced one mocked report. A demoted account received none.
- `npm run check` passed including TypeScript and test groups of 1326, 53, 4 and 14. Targeted automation tests passed. React Doctor scanned 23 files with 59 advisory warnings, including pre-existing dialog, numeric parsing, complexity and fetch diagnostics.
- Local `scripts/platform-growth.browser.cjs` ran with esbuild from local test tooling, Playwright Edge and axe. Ten fixture panels at 320, 390 and 1280 pixels, no overflow. No scoped axe violations at 390. Localhost anonymous check returned 404 with the missing-page flag intercepted, 403 on both admin endpoints and 401 for club. No full signed-in browser run, live provider or production check.
- Local Compose app-current compared cleanly before overlay sync and matched all 39 source files afterward. Revert code together. Disable any performance rules before rollback. Existing ledger and receipt history stays stored. No data deletion needed.
- NexusBridge serialized read-only assignments via run-cline. Development manager b44e777c and worker ac6cc029, quality manager 0f1988cb completed with exit 0 on qwen3.8-max-thinking-agent for managers and qwen3.8-max-agent for worker. Transport only, task_verified false. QA worker and the additional daily bonus/digest manager review failed upstream including one verified read-only retry each. No substitution. The initial QA review covered the banking ratios, calendar and SEO. Obtain independent review of the bonus and digest before financial merge or release.
