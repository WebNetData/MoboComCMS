# ادامهٔ نقشهٔ راه موبوکام • ۱۴ دسامبر ۲۰۲۶

شاخهٔ `feat/roadmap-integrations` از `9bb204fe` ادامهٔ [توسعهٔ قبلی](PLATFORM_GROWTH.md) است. موارد زیر محدودهٔ همین تغییرات را مشخص می‌کنند. انتشار و آزمون روی حساب واقعی انجام نشده است.

## کار با امکانات و حدود آن‌ها

۱. در `/admin/analytics` از جست‌وجوهای کم‌نتیجه، تقویم هفت‌روزهٔ تولید محتوا را دریافت کنید. تاریخ‌ها بر پایهٔ تهران‌اند. خروجی ICS برای برنامه‌ریزی است و مقاله‌ای منتشر نمی‌کند. پیش‌بینی تقاضا در همهٔ ماژول‌ها باز است.

۲. در `/admin/store/reports` گروه‌بندی «کد انبار و تنوع» را انتخاب کنید و فیلتر را اعمال کنید. سهم ریالی هر ردیف از تفاضل دو جمع تجمعی به‌دست می‌آید. تخصیص پیش از فیلتر انجام می‌شود. سفارش‌های نامعتبر برای تقسیم در ردیف جدا می‌مانند. حاشیه در نبود هزینهٔ قابل اتکا نامشخص است. CSV فقط صفحهٔ جاری را دارد. پیشنهادهای پویای کامل و هزینه‌های سربار در این تغییر نیستند.

۳. در `/admin/store/marketing` باشگاه و کارت هدیه را تنظیم کنید. فهرست جوایز به‌طور پیش‌فرض خالی است. برای هر جایزه امتیاز لازم، حداقل خرید امتیازدار، سقف کل و مبلغ کارت را مشخص کنید. حداکثر ۲۰ جایزه پشتیبانی می‌شود. سابقهٔ کسب امتیاز با مرجوعی از تعداد خرید حذف نمی‌شود. هر کاربر هر شناسه را یک بار از `/dashboard/club` دریافت می‌کند و کارت در `/dashboard/gift-cards` است. تغییر شرایط، اعطای قبلی را پاک نمی‌کند. ساخت آزادانهٔ مأموریت‌ها هنوز باز است.

۴. مدیر کامل در `/admin/translations` برای هر زبان فعال واژه‌نامه را ذخیره و محتوای عمومی را انتخاب می‌کند. در کنار مطالب و برگه‌ها، ۱۲ نوع پشتیبانی می‌شوند. نرم‌افزار، بازی، استودیو، فیلم و سریال، شخص، آلبوم، قطعه، هنرمند، کالا، موضوع انجمن، کسب‌وکار و پرامپت. پیشنهاد ماشینی عنوان و خلاصه فقط با اتصال رایگان آماده انجام می‌شود. برای اجرای خودکار پیش‌نویس باید تنظیم آن زبان روشن و پنل مدیر مجاز باز باشد. متن تفصیلی را بازبینی و تکمیل کنید. فقط نسخهٔ تأییدشده در `/{lang}/catalog/{type}/{id}` منتشر می‌شود. تغییر مشخصات کارت منبع، خروج از دسترس عمومی یا غیرفعال شدن زبان نسخهٔ مربوط را از نمایش خارج می‌کند. فهرست عمومی تا ۴۰۰۰ رکورد را بررسی می‌کند. نتایج انتخاب مدیر در هر درخواست تا ۲۴ مورد است. ترجمهٔ کامل همهٔ فرم‌ها، متن بلند و گردش خرید و تضمین ایندکس از این مسیر حاصل نمی‌شود.

۵. در پایش بانکی با انتخاب مبلغ پایه و تعداد رزرو روزانهٔ همهٔ کارت‌ها، ظرفیت باقی‌مانده را به روز و تعداد رزرو ببینید. نرخ واردشده فرضی و محلی است. سیاست رزرو دائمی، کنترل تقلب، تأیید و تسویه دست‌نخورده‌اند.

۶. در کتابخانه با رضایت شخصی‌سازی می‌توان فیلتر پیشنهادها را برای دستگاه‌های دیگر ذخیره کرد. فقط فیلتر ثبت می‌شود و با لغو رضایت یا حذف حساب پاک می‌شود. ادامهٔ پخش بین دستگاه‌ها و رتبه‌بندی تازهٔ صفحهٔ اول باز است.

۷. در پیش‌نمایش قالب، مسیر، نوع آرشیو، دسته، بخش یا محل نمایش را انتخاب کنید. نامک بخش و والدهای دسته بر انتخاب اثر دارند. این ابزار نتیجهٔ گزینش قالب‌های منتشرشده را نشان می‌دهد. قالب بسته‌بندی جدیدی ندارد.

۸. در `/admin/hosting/operations` استعلام از عملیات تغییردهنده جداست. هویت سرویس و اتصال بررسی می‌شوند. فرمان‌های نگهداری به دسترسی کارکنان و تأیید نام میزبان نیاز دارند. همگام‌سازی طرح به ارتقای اعمال‌شده و سفارش پرداخت‌شده وابسته است. **فرمان‌های پنل می‌توانند در اتصال زنده اثر و هزینه داشته باشند.** نتیجهٔ آزمون فقط مربوط به شبیه‌ساز است.

| اتصال | محدودهٔ این مرحله |
| --- | --- |
| Hetzner | مشاهدهٔ وضعیت و PTR و پشتیبان، تصویر سرور، فعال‌کردن پشتیبان و تغییر نوع سرور خاموش بدون بزرگ کردن دیسک |
| Proxmox | وضعیت پردازنده، زمان کارکرد و شمارش تصویرها، ثبت تصویر ماشین بدون حافظه |
| cPanel / WHM | بررسی دامنه و مصرف دیسک و همگام‌سازی بسته |
| Joker | بررسی تاریخ انقضا و مقایسهٔ نام‌سرورها در استعلام صریح، بدون تغییر ناحیهٔ DNS |

۹. رویدادهای `club.prize`، `catalog.published` و `cloud.maintained` از صف موجود با کلید یکتا و بدون شناسهٔ کاربر استفاده می‌کنند. تولید رویداد برای همهٔ ماژول‌ها هنوز کامل نیست.

۱۰. گزارش مسیرهای ۴۰۴ در تحلیل‌ها برای مقصد یکتای قابل تشخیص پیشنهاد می‌دهد. پیشنهاد باید بررسی شود. خزنده یا تغییر خودکار مسیر فعال نشده است.

## نگهداری و بازگشت

دو مهاجرت افزایشی `20270610120000_catalog_editions` و `20270611120000_cloud_maintenance_commands` در فهرست انتشار آمده‌اند. هر کدام پس از پشتیبان جداگانه و کنترل خوانایی روی PostgreSQL توسعه اجرا شد. در بازگشت، ابتدا صدور جوایز و فرمان تازه و تولید پیش‌نویس را متوقف کنید. وضعیت فرمان‌های در حال اجرا را با مالک سرویس تطبیق دهید. درخواست نامطمئن را دوباره نفرستید. نسخهٔ سازگار با نوع PRIZE و فرمان‌های ثبت‌شده را حفظ کنید. حذف جدول، محدودکردن دوبارهٔ قید، بازگردانی کور پایگاه داده و حذف دفتر امتیاز یا کارت مجاز نیست.

## Executed checks and merge hold

- Isolated PostgreSQL 17 with synthetic fixtures. All nine requested connected checks passed via `npm run test:pg -- automation-event-recovery roadmap-preferences catalog-editions content-translation hosting-operations hosting-services hosting-catalog commercial-marketing-desks commercial-growth`. Includes concurrent reward claims, event deduplication, SKU conservation and authorization checks. All 22 suites in `npm run test:pay` passed.
- `node --test scripts/cloud-observe.test.cjs` passed 7 simulations. No live provider, real translation service, money transfer or production migration was exercised.
- `npm run check` passed including TypeScript, architecture, release migrations, schema parity, money, security, audit and i18n. Test counts were 1326 site, 53 connected-unit, 4 backup and 14 billing.
- `scripts/platform-growth.browser.cjs` passed 18 Edge component scenarios with local fixtures and mocked requests. Checked overflow at 1280, 390 and 320 px and axe on main at 390 px. On localhost:3000 anonymous Edge navigation to unavailable English and Arabic catalog products returned 404. Club and shelf returned 401, admin translation and hosting APIs returned 403, no page errors. A cold compile timed out once, the repeat passed. No signed-in full-site end-to-end run.
- React Doctor scanned 20 selected files, reported 32 warnings and incomplete maintainability checks. A narrower repeat on 12 components also reported incomplete analysis. The report form uses preventDefault for local state and CSV filters. Review remaining findings in the larger admin components separately.
- **Hold merge and release for independent review**, especially loyalty and gift-card accounting, SKU allocation and cloud writes. The required NexusBridge read-only managers could not complete. Launcher failure followed by a read-only retry with HTTP 503 circuit_open, exit 1, error result and zero tokens for qwen3.8-max-thinking-agent. Development run bb50f380-a853-4b92-84e3-f5c3333eff59 and QA run cab15ade-120e-43c5-a552-11f0386d364d. No manager review, worker delegation or substitute model. Checks above were executed locally by the lead.

## Post-merge verification

Base `2c3ad2d3` is the verified merge of #644. The first run of each new regression failed on the merged code. All three targeted suites passed after correction.

| Area | Reproduced behavior | Correction and coverage |
| --- | --- | --- |
| Cloud | Two administrator clicks with different request keys produced separate operations for the same completed upgrade. | Check the latest applied add-on, order, owner, invoice and service at queue and dispatch. Reuse the existing result only for an unchanged target. Block retry of a failed command after another command completed that upgrade. The simulated driver received no write after the upgrade was put back in WAITING and exactly one after restoration. No live provider calls. |
| Rewards | Changing the gift range left an invalid prize on the shelf. A paused club could be blocked by the same range validation. | Use current gift limits for the shelf, retain claimed offers and allow disabling. Re-enabling still validates amounts. PostgreSQL fixtures cover mixed eligibility, concurrent issuance, rollback and event deduplication. |
| Catalog | A changed source removed both the public URL and the admin withdrawal control. | Distinguish publication state from visibility and a newer draft. Withdrawal remains available on stale public sources. Check that restoring the original name after withdrawal does not republish it. Repeating an identical publication keeps the version and emits no extra milestone. |

Executed locally on synthetic PostgreSQL 17. The seven cloud simulations, all nine connected suites listed above, npm run check (1326 site, 53 connected-unit, four backup and 14 billing tests) and npm run test:pay (22 suites) passed. After the last UI-only extraction, typecheck, i18n:check and source:check passed again.

The Edge component fixture passed after the final refactor in 18 scenarios at widths 1280/390/320, with axe in the main region at 390. Checked app-current on localhost, including missing English and Arabic products (404), admin catalog and cloud requests (403), club and shelf requests (401), and zero page exceptions. Signed-in workflows used component fixtures, not production accounts. React Doctor no longer reported high complexity on CatalogEditor after extracting publication state helpers. Its maintainability analysis still reported incomplete results.

No new migration or data repair. For rollback retain applied rows, issued cards and publication history. Before reverting the code, pause plan synchronization and verify completed orders. Never automatically replay an existing operation.

Independent review is outstanding. The local NexusBridge attempted qwen3.8-max-thinking-agent in read-only mode, with upstream HTTP 502 then 503 circuit_open. QA run 50aa7d27-7783-40aa-aee6-8af8e3c63503 and development run 9a6a98c6-d83e-44ff-9746-8cbf7d64c088 both exited 1 with unsuccessful run_result and task_verified false. No worker or alternate model ran. Hold merge for independent financial review.

## Review infrastructure follow-up

The unmodified React Doctor 0.9.17 JSON for CatalogEditor on `70b99c8a` showed an incomplete scan with the dead-code check skipped (JSX node 50,001). The [review command](../FRONTEND_QUALITY.md) raised only the in-memory JSX node budget. On the same source, `node scripts/react-doctor-review.cjs src/components/admin/CatalogEditor.tsx` returned exit 0, complete true, no skipped checks, no errors and no warnings. The same command with all 20 TSX paths changed since `9bb204fe` returned complete true, no skipped checks, zero errors and 32 warnings on eight other files. Both wrapper tests passed. This supersedes the earlier incomplete scan evidence.

The local review bridge previously mapped upstream 429 to 502 and then opened its circuit. After a local-only correction, 46 bridge and role tests passed. The single read-only retry reported provider quota exhaustion with a 5,764-second retry delay. The initial attempt (4d0cff0c-cb6e-4268-a3c2-30498c4ef6c5) and retry (af4999ba-9643-45b2-a433-17d64b11378c) used the required QA manager model and both returned exit 1, error, zero tokens, task_verified false. No financial approval was provided. Retain the independent review gate.
