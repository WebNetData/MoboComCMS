# MoboCom Platform — Master Architecture, Intelligence & Commercial Evolution

## ۱. مأموریت و چشم‌انداز

MoboComCMS را به یک پلتفرم مدیریت محتوای حرفه‌ای، هوشمند، ماژولار، هسته‌محور، بهینه، امن، پایدار، توسعه‌پذیر و قابل عرضه تجاری تبدیل کن.

موبوکام نباید مجموعه‌ای از صفحات و امکانات پراکنده باشد؛ بلکه باید یک پلتفرم یکپارچه با هسته مشترک، مالکیت مشخص داده‌ها، قراردادهای استاندارد، ماژول‌های مستقل، سیستم طراحی قابل توسعه و مدیریت کامل از پنل مدیریت باشد.

مشتری در آینده بتواند نسخه پایه موبوکام را خریداری کند، ماژول‌ها، قالب‌ها، افزونه‌ها و Solution Kitهای موردنیاز خود را تهیه کند و بدون تغییر مستقیم هسته، کسب‌وکار موردنظر خود را راه‌اندازی کند.

کیفیت معماری، امنیت، پایداری، مصرف بهینه منابع، قابلیت نگهداری و توسعه بلندمدت بر تعداد امکانات و سرعت ظاهری توسعه اولویت دارند.

## ۲. محدوده قطعی توسعه فعلی

اولویت‌های فعلی:

- تثبیت و تکامل هسته مرکزی
- ماژولار کردن واقعی تمام پلتفرم
- استانداردسازی معماری و ساختار سورس
- مدیریت جزءبه‌جزء تمام بخش‌ها از پنل مدیریت
- تکمیل سیستم قالب‌ها و افزونه‌ها
- پشتیبانی از قالب مستقل تمام ماژول‌ها و داشبوردها
- یکپارچه‌سازی هدر، فوتر و ناوبری عمومی
- هوشمندسازی مرکزی
- خودکارسازی گردش کار
- بهینه‌سازی عمیق Backend، Frontend، Database و Infrastructure
- ساده‌سازی معماری زبان و ترجمه
- امنیت، پایداری و بازیابی
- آمادگی عرضه تجاری و فروش لایسنس

### خارج از محدوده فعلی

- توسعه MoboCom Messenger
- توسعه امکانات جدید Multi-Vendor Marketplace
- تکمیل امکانات تخصصی فروشندگان چندگانه
- توسعه قابلیت‌های جدید VPN و Reseller خارج از اولویت فعلی
- راه‌اندازی اکوسیستم فروشندگان خارجی افزونه و تسویه کمیسیون آن‌ها

تمام قابلیت‌ها، داده‌ها و قراردادهای موجود بخش‌های خارج از محدوده حفظ شوند.

Marketplace قالب، افزونه، کیت و لایسنس نرم‌افزار مستقل از چندفروشندگی فروشگاه است و همچنان در محدوده توسعه قرار دارد.

## ۳. اصول بنیادین معماری

- Core First Architecture
- Modular Monolith
- Canonical Domain Ownership
- Single Source of Truth
- Configuration-Driven Architecture
- Schema-Driven Configuration
- Admin-Driven Platform
- Theme-Driven Presentation
- Contract-Driven Development
- Event-Driven Integration
- API-First Architecture
- AI-Native Platform
- Security by Design
- Privacy by Design
- Performance First
- Backward Compatibility
- Commercial Readiness
- Clean Architecture
- SOLID، DRY، KISS و YAGNI

از ایجاد سیستم‌های موازی، لایه‌های انتزاعی غیرضروری، وابستگی‌های اضافی و پیچیدگی بدون ارزش عملی خودداری شود.

معماری Modular Monolith فعلی حفظ شود. تغییر Framework اصلی، مهاجرت به Microservices و بازنویسی گسترده تنها در صورت اثبات ضرورت فنی و تأیید مالک مجاز است.

## ۴. ممیزی جامع پروژه

قبل از توسعه، آخرین وضعیت واقعی پروژه از Git، شاخه‌های معتبر، کامیت‌ها، PRها، Worktreeها، سورس، تست‌ها و مستندات بررسی شود.

مطالعه منابع موجود زیر الزامی است:

- AGENTS.md
- CLAUDE.md
- Architecture
- Platform Decisions
- Capability Ledger
- Domain Capability Matrix
- Implementation Roadmap
- Workstate
- DevStack
- Specs
- Handoffs
- ADRs
- Security Audits
- Release Notes
- Project Skills

تمام ماژول‌ها، سرویس‌ها، افزونه‌ها، قالب‌ها، صفحات، داشبوردها، APIها، Workerها، تنظیمات و قراردادها شناسایی شوند.

وضعیت قابلیت‌ها با یکی از مقادیر IMPLEMENTED، PARTIAL، MISSING، REGRESSED، UNVERIFIED و DEFERRED ثبت شود.

وجود قابلیت در UI، Manifest، مدل دیتابیس یا مستندات به معنی پیاده‌سازی کامل آن نیست.

هر یافته باید دارای مسیر فایل، شواهد، روش بازتولید، علت اصلی، مالک تخصصی، ریسک، اولویت P0 تا P3، راهکار اصلاح، معیار پذیرش و برنامه بازیابی باشد.

از توسعه مجدد قابلیت‌های موجود خودداری شود.

## ۵. تکامل MoboCom Core

هسته مرکزی زیرساخت مشترک تمام ماژول‌ها باشد، بدون آنکه منطق تخصصی آن‌ها را در خود جمع کند.

مالک‌های معتبر فعلی برای قابلیت‌های زیر حفظ، استانداردسازی و تکمیل شوند:

- Identity، Authentication و Authorization
- RBAC، User Groups و Account Restrictions
- Privacy Management
- Settings Registry و Configuration Engine
- Module، Extension، Theme و Capability Registry
- Feature Flags و Entity References
- Events و Transactional Outbox
- Background Jobs و Scheduling
- Notifications
- Media و Storage
- Search
- Translation و Direction Management
- Cache
- Audit و Revision History
- Security Policies و Error Handling
- Observability و Analytics Infrastructure
- Licensing و Entitlements
- Provider Management
- API Contracts
- Backup و Recovery

تمام کاربران از Canonical UserId مشترک استفاده کنند.

مالکیت تخصصی Store، Billing، Wallet، CRM، Forms، Support، Music، Cinema، Cloud، Pay و سایر ماژول‌ها حفظ شود.

هسته به پیاده‌سازی خصوصی ماژول‌های اختیاری وابسته نباشد.

هیچ سیستم هویت، تنظیمات، مجوز، کش، اعلان، رسانه، صف یا تاریخچه موازی ایجاد نشود.

هسته با غیرفعال بودن تمام ماژول‌های اختیاری همچنان سالم و قابل استفاده باشد.

## ۶. استقلال واقعی ماژول‌ها

هر ماژول دارای Manifest معتبر، نسخه، وابستگی، قرارداد عمومی تایپ‌شده، مالکیت داده، تنظیمات، مجوز، چرخه عمر، تست و مستندات باشد.

چرخه عمر استاندارد:

Discover → Validate → Install → Activate → Configure → Update → Deactivate → Uninstall → Restore

نصب و فعال‌سازی عملیات جداگانه باشند.

غیرفعال‌سازی باید آیتم‌های ناوبری و عملیات غیرمجاز ماژول را حذف یا مسدود کند، پردازش‌های اختیاری را متوقف کند، کش و Registryهای مربوط را به‌روزرسانی کند و اطلاعات، تاریخچه، تنظیمات و مسیر بازیابی را حفظ کند.

تعهدات مالی و عملیات در حال انجام در وضعیت نامعتبر رها نشوند.

Uninstall نباید به معنی حذف خودکار داده‌ها باشد. حذف دائمی اطلاعات نیازمند عملیات مستقل، مجوز معتبر، تأیید و Audit است.

وابستگی‌های حلقوی، Importهای خصوصی بین ماژول‌ها، دسترسی مستقیم غیرمجاز به داده‌های سایر دامنه‌ها، منطق تکراری و وابستگی‌های پنهان Runtime بررسی و اصلاح شوند.

ماژول غیرفعال تا حد امکان Query، Worker، پردازش، CSS یا JavaScript غیرضروری نداشته باشد.

استقلال ماژول از طریق تست واقعی API، Worker، Lifecycle و دسترسی مستقیم تأیید شود.

## ۷. Admin-Driven Platform — مدیریت کامل تمام جزئیات

یکی از مهم‌ترین الزامات قطعی مالک این است که تمام اجزای قابل سفارشی‌سازی پلتفرم بدون نیاز به تغییر مستقیم سورس، از پنل مدیریت قابل کنترل باشند.

این الزام شامل تمام صفحات عمومی، تمام ماژول‌ها، داشبورد اصلی کاربران، داشبورد ابر موبوکام، داشبورد موبوکام پی و داشبورد مدیریت است.

برای هر جزء قابل سفارشی‌سازی، امکانات مناسب افزودن، ویرایش، حذف، مخفی‌سازی، فعال‌سازی، غیرفعال‌سازی، تغییر ترتیب و بازیابی فراهم شود.

### محدوده مدیریت

- هدر، فوتر و ناوبری سراسری
- منوها، مگامنوها و زیرمنوها
- منوهای داخلی ماژول‌ها
- منوها و سایدبارهای داشبوردها
- صفحات و انواع قالب صفحات
- بخش‌ها، کانتینرها، ستون‌ها و چیدمان‌ها
- بلوک‌ها، ویجت‌ها و کامپوننت‌ها
- اسلایدرها و بنرها
- کارت‌های محصولات، مقالات، فیلم‌ها و سایر محتواها
- دکمه‌ها، آیکون‌ها، لینک‌ها و میانبرها
- عنوان‌ها، برچسب‌ها، متن‌ها و توضیحات رابط کاربری
- پیام‌های موفقیت، خطا، راهنما و Empty State
- رنگ‌ها، فونت‌ها، اندازه‌ها، فاصله‌ها و Design Tokens
- تنظیمات Responsive
- فرم‌ها و فیلدهای قابل تنظیم
- ستون‌ها، فیلترها و عملیات مجاز جداول
- منابع داده نمایشی و ترتیب نمایش
- تنظیمات SEO
- دسته‌بندی‌ها و طبقه‌بندی‌ها
- محتوا و موجودیت‌های سفارشی مجاز
- تنظیمات تخصصی ماژول‌ها
- گردش کار و قوانین تجاری مجاز
- اعلان‌ها و الگوهای پیام
- نقش‌ها، گروه‌ها و دسترسی‌های مجاز
- قالب‌ها، افزونه‌ها و Solution Kitها
- تنظیمات هوش مصنوعی و خودکارسازی

هر عنصر قابل مدیریت دارای شناسه پایدار، مالک مشخص، تعریف معتبر و رابط مدیریتی واقعی باشد.

تنظیمات Hardcoded غیرضروری شناسایی و به تنظیمات معتبر تبدیل شوند.

از ایجاد کنترل‌های صوری، تنظیمات بدون مصرف‌کننده واقعی و گزینه‌های فاقد عملکرد خودداری شود.

### مرز مدیریت‌پذیری

مدیریت کامل به معنی دسترسی نامحدود به دیتابیس، حذف قواعد امنیتی، تغییر مستقیم سوابق مالی، دور زدن مجوزها یا حذف اجزای حیاتی هسته نیست.

تمام موارد به چهار سطح تفکیک شوند:

1. Visual Configuration
2. Business Configuration
3. Developer Configuration
4. Protected Core

برای تمام موارد غیرقابل تنظیم، دلیل فنی یا امنیتی مشخص ثبت شود.

## ۸. ماتریس پوشش مدیریت‌پذیری

در ممیزی اولیه، یک ماتریس جامع برای تمام صفحات، داشبوردها و اجزای پلتفرم تهیه شود.

برای هر جزء مشخص شود:

- مالک فعلی
- مسیر صفحه و کامپوننت
- وضعیت Hardcoded یا Dynamic
- وضعیت تنظیمات مدیریتی
- قابلیت افزودن
- قابلیت ویرایش
- قابلیت حذف یا مخفی‌سازی
- قابلیت تغییر ترتیب
- قابلیت تغییر استایل
- قابلیت تخصیص قالب
- قابلیت Preview
- قابلیت Rollback
- مجوز لازم
- محدودیت‌های امنیتی
- وضعیت پیاده‌سازی
- تست پذیرش

هدف این است که هیچ جزء قابل سفارشی‌سازی بدون مالک، قرارداد یا مسیر مدیریتی مشخص باقی نماند.

این ماتریس ابزار ارزیابی پوشش واقعی باشد، نه صرفاً یک فهرست پیشنهادی.

## ۹. موتور مرکزی تنظیمات

Settings و Configuration موجود به معماری Schema-Driven استاندارد ارتقا پیدا کنند.

هر تنظیم متناسب با نیاز دارای شناسه، مالک، نوع داده، Schema، مقدار پیش‌فرض، اعتبارسنجی، سطح دسترسی، وابستگی، حساسیت، نسخه قرارداد، سیاست کش، تاریخچه و بازیابی باشد.

فرم‌های ساده تنظیمات تا حد امکان از Schema معتبر تولید شوند.

تنظیمات پیچیده، مالی و امنیتی همچنان از رابط و منطق تخصصی مالک خود استفاده کنند.

امکانات هدف:

- Global Settings Search
- Settings Categories
- Draft و Preview
- Revision History
- Diff Viewer
- Rollback
- Restore Defaults
- Import / Export
- Conflict Detection
- Concurrent Update Protection
- Configuration Inheritance
- Schema Validation
- Cache Invalidation

تنظیمات دارای یک منبع معتبر باشند.

اسرار و اطلاعات محرمانه در تاریخچه عمومی، Export، Log یا Context هوش مصنوعی افشا نشوند.

## ۱۰. مدیریت محتوای پویا

CMS، Editor و Content Registry موجود تکمیل شوند.

- Custom Content Types
- Custom Fields
- Custom Taxonomies
- Content Relationships
- Dynamic Forms
- Dynamic Content Lists
- Field Validation
- Content Templates
- Content Revisions
- Publication Workflows
- Scheduled Publication
- Content Permissions
- Import / Export
- Metadata و SEO
- Dynamic Data Binding

مدیر بتواند انواع محتوای عمومی و غیرحساس را بدون ساخت ماژول مستقل تعریف کند.

سیستم Dynamic Content جایگزین مدل‌ها و قواعد تخصصی سفارش، پرداخت، کیف پول، موجودی، احراز هویت یا سایر موجودیت‌های حساس نشود.

فقط یک نسخه مرجع زبانی مطابق سیاست فارسی پلتفرم نگهداری شود.

## ۱۱. Persian First — سیاست قطعی زبان

زبان اصلی، پیش‌فرض و مرجع MoboComCMS فارسی است.

موبوکام فعلاً نسخه محتوایی انگلیسی مستقل ندارد.

Google Translate موجود مسئول ترجمه محتوای مجاز قابل نمایش است.

هیچ قابلیت جدیدی دارای فیلدهای موازی فارسی و انگلیسی برای محتوای قابل ترجمه نباشد.

فیلدهای تکراری مانند titleEn، nameEn، descriptionEn، contentEn، summaryEn، excerptEn، labelEn و subtitleEn در تمام ماژول‌ها، قالب‌ها، افزونه‌ها، فرم‌ها، APIها، مدل‌ها، تنظیمات و Seedها بررسی شوند.

ابتدا مصرف‌کنندگان و اطلاعات واقعی شناسایی شوند؛ سپس فیلدهای غیرضروری با مهاجرت مرحله‌ای از رابط مدیریت و در صورت امکان API و مدل داده حذف شوند.

اطلاعات قبلی حفظ یا به‌صورت امن آرشیو شوند.

سازگاری API و افزونه‌ها در دوره مهاجرت حفظ شود. Schemaهای PostgreSQL و SQLite در صورت کاربرد، Typeها، Fixtureها و Release Manifest اصلاح شوند.

تست ارتقای دیتابیس دارای اطلاعات، بکاپ و بازیابی الزامی است.

حذف ناگهانی ستون‌ها ممنوع است.

Slug، SKU، شناسه‌های فنی، نام اصلی آثار، نام استاندارد محصولات، نام اشخاص و سایر مقادیر غیرتکراری و غیرترجمه‌ای حفظ شوند.

## ۱۲. ترجمه مرکزی و جهت نمایش پویا

Google Translate موجود حفظ، استانداردسازی و بهینه‌سازی شود.

سیستم ترجمه موازی، دیتابیس ترجمه جداگانه و CMS چندزبانه غیرضروری ایجاد نشوند.

با انتخاب زبان راست‌چین، تمام ساختار نمایشی مرتبط RTL باشد.

با انتخاب انگلیسی یا هر زبان چپ‌چین، تمام ساختار نمایشی مرتبط LTR شود.

جهت نمایش توسط یک مالک مرکزی مدیریت شود و lang و dir در سطح مناسب تنظیم شوند.

تمام صفحات، ماژول‌ها، قالب‌ها، هدر، فوتر، منوها، مگامنو، سایدبارها، فرم‌ها، جداول، دیالوگ‌ها، Drawerها، اعلان‌ها و چهار داشبورد اصلی از این قرارداد استفاده کنند.

از CSS Logical Properties مانند margin-inline، padding-inline، inset-inline و text-align: start استفاده شود.

آیکون‌های جهت‌دار متناسب با RTL/LTR تغییر کنند؛ لوگوها، تصاویر، نمودارها، شماره‌ها و کنترل‌های دارای جهت ذاتی اشتباهاً معکوس نشوند.

زبان انتخابی کاربر هنگام Navigation و بارگذاری محتوای پویا حفظ شود.

بارگذاری چندباره اسکریپت ترجمه، React Hydration Error، Layout Shift و ترجمه تکراری کنترل شوند.

اطلاعات محرمانه، پیام خصوصی، داده مالی حساس، OTP، رمز عبور، API Key، لایسنس و کد خصوصی به سرویس خارجی ترجمه ارسال نشوند.

صرف notranslate تضمین امنیت محسوب نشود. دسترسی اسکریپت شخص ثالث به DOM و صفحات حساس بررسی و محدود شود.

صفحات حساس در صورت نبود مرز امن ترجمه بتوانند جهت انتخابی را حفظ کنند، بدون ارسال اطلاعات محرمانه.

مدیر بتواند ترجمه گوگل، زبان‌های مجاز، ترتیب زبان‌ها، محل انتخابگر، محدوده ترجمه و بخش‌های مستثنا را تنظیم کند.

در صورت خرابی ترجمه، نسخه فارسی سالم باقی بماند.

URLها و Metadata مرجع فارسی حفظ شوند. ترجمه سمت کاربر به‌عنوان SEO چندزبانه مستقل معرفی نشود.

ایجاد قالب انگلیسی مستقل یا کامپوننت‌های موازی RTL و LTR ممنوع است.

## ۱۳. MoboCom Theme Engine — فقط دو نوع اصلی قالب

سیستم Theme Engine، Theme Runtime، Theme Registry، Builder و Package System موجود را تکمیل کن.

از ایجاد Theme Engine موازی برای صفحات عمومی، داشبوردها یا ماژول‌ها خودداری شود.

موبوکام فقط دو نوع اصلی قالب تجاری داشته باشد.

### نوع اول: Unified Theme — قالب جامع

قالب جامع تمام بخش‌های سازگار پلتفرم را با یک هویت بصری یکپارچه پوشش دهد.

قالب جامع بتواند شامل طراحی صفحات عمومی، ماژول‌ها، Global Shell و قالب‌های سازگار داشبوردهای تخصصی باشد.

قالب فعلی MoboCom.net با حفظ کامل ظاهر و رفتار تأییدشده، مبنای اولین قالب جامع رسمی موبوکام باشد.

هدر، فوتر، منوهای هدر، مگامنو و ناوبری عمومی در تمام بخش‌های عمومی ثابت و یکپارچه باقی بمانند.

قالب جامع با ترکیب‌های مختلف ماژول‌های فعال و غیرفعال سازگار باشد.

قالب جامع نباید ماژول خریداری‌نشده یا غیرفعال را به‌صورت خودکار فعال کند.

### نوع دوم: Section Theme — قالب بخش

قالب بخش برای محدوده نمایشی یک بخش، ماژول یا داشبورد مشخص طراحی شود.

مدیر بتواند برای هر بخش قالب جداگانه نصب، خریداری، فعال، ویرایش و به‌روزرسانی کند.

قالب بخش نباید منطق تجاری یا سیستم امنیتی ماژول را جایگزین کند.

قالب بخش عمومی حق ایجاد هدر، فوتر و ناوبری سراسری مستقل ندارد.

قالب بخش داشبورد تنها در Shell تخصصی همان داشبورد اعمال شود.

### امکانات جانبی قالب

Page Template، Component Kit، Child Theme، Design Preset و Custom Override به‌عنوان امکانات تکمیلی همین دو نوع قالب مدیریت شوند؛ نه انواع اصلی تجاری مستقل.

### نحوه استفاده

مدیر بتواند یک قالب جامع برای پلتفرم انتخاب کند و در صورت نیاز برای بخش‌های دلخواه قالب اختصاصی تعیین کند.

استفاده ترکیبی از قالب جامع و قالب بخش مجاز باشد.

Hybrid یک روش تخصیص قالب است، نه نوع سوم قالب.

## ۱۴. پشتیبانی از قالب مستقل تمام بخش‌ها

تمام بخش‌های نمایشی پلتفرم متناسب با نیاز از Theme Assignment مشترک استفاده کنند.

از جمله:

- Magazine
- Store
- Music
- Cinema
- Games
- Software
- Forum
- Community
- Support
- CRM
- Cloud
- Pay
- Retail
- Repair
- سایر ماژول‌های فعال

هر بخش بتواند قالب اصلی، قالب صفحات داخلی، قالب دسته‌بندی، قالب جزئیات، کارت‌های محتوا، سایدبار داخلی، فیلترها و کامپوننت‌های تخصصی خود را داشته باشد.

تخصیص قالب بخش، قالب سایر ماژول‌ها یا داشبوردها را تغییر ندهد.

تمام قالب‌ها از منابع داده و قراردادهای عمومی مالک‌های تخصصی استفاده کنند.

## ۱۵. Dashboard Theme Architecture — قالب مستقل چهار داشبورد

سیستم قالب موبوکام باید امکان نصب، مدیریت و انتخاب قالب برای تمام داشبوردهای اصلی پلتفرم را فراهم کند.

### داشبورد اصلی کاربران — Account Dashboard

قالب قابل تنظیم برای:

- Shell داشبورد
- سایدبار و منوها
- هدر و نوار ابزار
- صفحه پیشخوان
- ویجت‌ها
- پروفایل
- سفارش‌ها
- خریدها
- کیف پول
- اعلان‌ها
- صفحات حساب کاربری
- سایر قابلیت‌های فعال

### داشبورد ابر موبوکام — Cloud Dashboard

قالب قابل تنظیم برای:

- ساختار اصلی پنل ابر
- ناوبری تخصصی
- پیشخوان سرویس‌ها
- کارت‌ها و جداول سرویس‌ها
- گزارش‌ها و نمودارها
- نمایش مصرف منابع
- صفحات مدیریت سرویس
- فرم‌ها و عملیات مجاز
- ویجت‌های تخصصی ابر

### داشبورد موبوکام پی — Pay Dashboard

قالب قابل تنظیم برای:

- ساختار پنل پرداخت
- ناوبری و منوهای تخصصی
- پیشخوان مالی
- کارت‌های آماری
- تراکنش‌ها
- درگاه‌ها و پذیرندگان
- فاکتورها
- تسویه‌ها
- گزارش‌ها
- نمودارها
- تنظیمات نمایشی فرم‌های مالی

قالب هیچ اختیار جدیدی برای تغییر تراکنش، تسویه، کیف پول یا قواعد مالی ایجاد نکند.

### داشبورد مدیریت — Admin Dashboard

قالب قابل تنظیم برای:

- Admin Shell
- Sidebar
- منوها و زیرمنوها
- هدر و نوار ابزار
- پیشخوان
- ویجت‌ها
- کارت‌ها و نمودارها
- جداول
- فرم‌ها
- صفحات مدیریتی
- ناوبری
- اعلان‌ها
- ابزارهای مدیریتی و میانبرهای مجاز

مدیر مجاز بتواند قالب داشبورد مدیریت را نصب، پیش‌نمایش، انتخاب و بازیابی کند.

تغییر قالب مدیریت نیازمند مجوز اختصاصی، تأیید معتبر و ثبت Audit باشد.

### قواعد مشترک داشبوردها

هر داشبورد دارای Theme Target مستقل در Registry مشترک باشد.

قالب داشبورد اصلی، ابر، پی و مدیریت بتوانند به‌صورت هم‌زمان متفاوت باشند.

از ساخت Theme Engine، Navigation Engine، Authentication یا Settings System جداگانه برای هر داشبورد خودداری شود.

قالب‌ها از Shellها و مالک‌های معتبر فعلی استفاده کنند.

قالب داشبورد هیچ مسیر جدیدی برای دسترسی غیرمجاز به اطلاعات خصوصی، مالی یا مدیریتی ایجاد نکند.

## ۱۶. Protected UI Baseline — حفظ طراحی فعلی

ظاهر و استایل فعلی MoboCom.net و تمام داشبوردهای موجود به‌عنوان طراحی رسمی پیش‌فرض حفظ شوند.

این الزام خصوصاً شامل داشبورد مدیریت، داشبورد اصلی کاربران، داشبورد ابر موبوکام و داشبورد موبوکام پی است.

موارد محافظت‌شده:

- ساختار منوها و زیرمنوها
- استایل سایدبار
- ترتیب و گروه‌بندی فعلی
- هدرها و نوار ابزار
- آیکون‌ها
- رنگ‌بندی
- تایپوگرافی
- فاصله‌ها و اندازه‌ها
- وضعیت Active، Hover و Focus
- انیمیشن‌ها و Transitionها
- رفتار باز و بسته شدن زیرمنو
- Expanded و Collapsed Sidebar
- تجربه فعلی Navigation
- Light و Dark
- RTL و LTR
- Desktop، Tablet و Mobile

اصلاح معماری داخلی، استخراج کامپوننت، ماژولار کردن، حذف کد تکراری و بهینه‌سازی بدون تغییر ناخواسته ظاهر مجاز است.

قابلیت انتخاب قالب جدید نباید ظاهر پیش‌فرض را تغییر دهد.

تنها پس از انتخاب و انتشار صریح یک قالب یا سفارشی‌سازی توسط مدیر مجاز، ظاهر بخش مربوط می‌تواند تغییر کند.

هیچ ایجنتی اجازه بازطراحی سلیقه‌ای داشبوردها را در جریان Refactor ندارد.

Refactor the architecture, preserve the default design, enable controlled customization.

## ۱۷. Global Shell — هدر، فوتر و منوهای یکپارچه

هدر، فوتر، منوهای هدر، مگامنو و ناوبری سراسری تمام بخش‌های عمومی تحت مالکیت مرکزی باشند.

از Shell، Navigation، SiteConfig و Builder موجود استفاده شود.

اجزای مشترک:

- Global Header
- Global Footer
- Header Menus
- Main Navigation
- Mega Menu
- Mobile Navigation
- Mobile Bottom Navigation
- Global Search
- Account Menu
- Notification Center
- Cart Integration
- Language Selector
- Light / Dark Controls
- Brand Identity
- Global Design Tokens
- Shared Widgets

تمام اجزای قابل سفارشی‌سازی Global Shell از پنل مدیریت قابل افزودن، ویرایش، حذف، مخفی‌سازی، تغییر ترتیب و بازیابی باشند.

قالب جامع بتواند طراحی Global Shell را ارائه دهد، اما تخصیص و مدیریت نهایی ساختار مشترک مرکزی باقی بماند.

ماژول‌ها آیتم‌های مجاز ناوبری خود را از طریق قراردادهای تایپ‌شده معرفی کنند.

قالب بخش عمومی اجازه جایگزینی هدر، فوتر یا ناوبری اصلی را نداشته باشد.

منوهای داخلی و سایدبار تخصصی ماژول‌ها مجاز هستند.

Global Shell عمومی با Shellهای چهار داشبورد تخصصی اشتباه گرفته نشود. داشبوردها می‌توانند ظاهر و قالب مستقل داشته باشند و مجبور به استفاده از هدر و فوتر عمومی سایت نباشند.

صفحات نصب، احراز هویت، چاپ و حالت تمام‌صفحه پلیر دارای استثناهای مرکزی و مستند باشند.

## ۱۸. Theme Registry و Theme Assignment

رجیستری قالب موجود توسعه یابد تا تمام قالب‌های جامع و بخش دارای قرارداد معتبر باشند.

Manifest قالب متناسب با نیاز واقعی شامل موارد زیر باشد:

- Theme ID
- Theme Type: UNIFIED یا SECTION
- Version
- Supported Targets
- Supported Modules
- Core Version Compatibility
- Dependencies
- Theme API Version
- Required Capabilities
- Settings Schema
- Layout Slots
- Design Tokens
- Components
- Page Templates
- Data Providers
- Asset Registration
- CSS Scope
- Responsive Support
- RTL / LTR Support
- Light / Dark Support
- Accessibility Requirements
- License Information

از افزودن فیلدهای Manifest بدون مصرف‌کننده واقعی خودداری شود.

برای تخصیص قالب، از مالک مرکزی Theme Assignment استفاده شود.

ترتیب انتخاب نمای محتوایی:

1. قالب معتبر اختصاصی صفحه در محدوده هدف
2. قالب بخش اختصاص‌یافته به ماژول یا داشبورد
3. پوشش سازگار همان هدف در قالب جامع فعال
4. قالب رسمی پیش‌فرض همان بخش یا داشبورد
5. Safe Core Fallback

حالت انتخاب‌شده، مجوز، سازگاری، وضعیت فعال ماژول و Entitlement بررسی شوند.

تخصیص قالب مستقل هیچ مجوز تجاری یا امنیتی جدید ایجاد نکند.

## ۱۹. مدیریت قالب‌ها از پنل مدیریت

Theme Manager موجود تکمیل شود.

مدیر بتواند:

- قالب جامع انتخاب کند.
- برای هر بخش قالب مستقل تعیین کند.
- برای هر چهار داشبورد قالب مستقل تعیین کند.
- قالب پیش‌فرض هر هدف را بازیابی کند.
- قالب خریداری‌شده را نصب کند.
- قالب جدید وارد یا صادر کند.
- قالب را پیش‌نمایش کند.
- تنظیمات قالب را تغییر دهد.
- قالب را Duplicate یا Archive کند.
- قالب فرزند ایجاد کند.
- Custom Overrides تعریف کند.
- تاریخچه تخصیص قالب مشاهده کند.
- تفاوت نسخه‌ها را بررسی کند.
- قالب را به‌روزرسانی کند.
- نسخه سالم قبلی را بازیابی کند.

قالب فعال قبل از حذف باید جایگزین معتبر داشته باشد.

حذف یا انقضای قالب نباید اطلاعات، صفحات، محتوای مشتری یا تنظیمات اختصاصی را حذف کند.

تغییر قالب‌های حساس دارای Draft، Preview، Validation، Approval، Publish و Rollback باشد.

تغییر قالب یک بخش به بخش‌های دیگر سرایت نکند.

## ۲۰. امنیت، ایزولاسیون و بازیابی قالب‌ها

قالب مسئول Presentation است و مالک Business Logic نیست.

هیچ قالبی نباید مستقیماً به Prisma، Repository خصوصی ماژول‌ها، اسرار، قواعد پرداخت یا سیستم احراز هویت دسترسی پیدا کند.

CSS، Design Tokens، JavaScript و کامپوننت‌ها در محدوده هدف خود اجرا شوند.

استایل قالب فروشگاه نباید به مجله یا داشبوردها نشت کند. قالب داشبورد ابر نباید داشبورد پی یا مدیریت را تغییر دهد.

قالب‌های داشبوردهای مدیریتی و مالی باید از اجزای معتبر میزبان و قراردادهای محدود استفاده کنند.

بسته ناشناس نباید JavaScript نامحدود در Origin دارای نشست مدیر یا داده‌های مالی اجرا کند.

قالب Declarative تنها از بلوک‌ها، تنظیمات و اقدامات معتبر میزبان استفاده کند.

Trusted Code نیازمند بازبینی، Build، تست و انتشار کنترل‌شده است.

کد غیرقابل اعتماد بدون ایزولاسیون واقعی اجازه اجرا نداشته باشد.

SDK به‌تنهایی Sandbox امنیتی محسوب نمی‌شود.

### Safe Admin Recovery

یک مسیر بازیابی امن و Core-owned برای ورود مدیر مجاز، مدیریت قالب و بازگشت به قالب سالم فراهم باشد.

خرابی قالب مدیریت نباید مالک را از ورود، مدیریت قالب یا بازیابی سیستم محروم کند.

این مسیر نباید کنترل احراز هویت، MFA، RBAC یا Audit را دور بزند.

قالب‌ها اجازه حذف عملکردهای ضروری بازیابی، امنیت و تأیید عملیات حساس را نداشته باشند.

قالب ناسازگار، حذف‌شده، منقضی یا خراب باید به fallback معتبر منتقل شود.

## ۲۱. MoboCom Visual Studio

Builder، Theme Studio، Component Registry، ManageBar و ابزارهای طراحی موجود تکمیل و یکپارچه شوند.

از ایجاد صفحه‌ساز جدید و موازی خودداری شود.

Visual Studio از تمام بخش‌های عمومی و تمام داشبوردهای قابل سفارشی‌سازی پشتیبانی کند.

مدیر بتواند در محدوده مجاز:

- صفحه یا داشبورد موردنظر را انتخاب کند.
- عناصر را مستقیماً از پیش‌نمایش انتخاب کند.
- بخش، کانتینر، ستون و بلوک اضافه کند.
- اجزا را حذف، جابه‌جا یا مخفی کند.
- متن، رنگ، فونت، آیکون و اندازه تغییر دهد.
- ویجت‌های داشبورد را مدیریت کند.
- قالب صفحه یا بخش انتخاب کند.
- منابع داده نمایشی معتبر تعیین کند.
- فیلدهای کارت‌ها و جداول را تنظیم کند.
- کامپوننت سفارشی بسازد.
- الگوهای قابل استفاده مجدد ذخیره کند.
- نمایش شرطی براساس زمان، صفحه و گروه کاربری تعریف کند.
- Responsive Settings داشته باشد.
- پیش‌نمایش موبایل، تبلت و دسکتاپ مشاهده کند.
- تغییرات را در Draft نگه دارد.
- Diff مشاهده کند.
- نسخه قبلی را بازیابی کند.
- از AI برای پیشنهاد طراحی و تنظیمات کمک بگیرد.

برای اجزای قابل سفارشی‌سازی امکان مدیریت مستقیم از همان صفحه از طریق کنترل‌های معتبر Contextual Editing فراهم شود.

تنظیمات مشترک در یک منبع مرکزی و Overrideهای محلی در محدوده مشخص نگهداری شوند.

پیش‌نمایش به‌صورت پیش‌فرض باعث ارسال پیام، پرداخت، تغییر داده واقعی یا اجرای عملیات تجاری نشود.

تغییرات تا زمان انتشار صریح روی سایت فعال اعمال نشوند.

## ۲۲. MoboCom Developer Studio

ویرایشگر موجود قالب و افزونه در مسیر /admin/extensions/editor تکمیل شود.

هدف، تجربه حرفه‌ای مشابه ویرایشگر قالب و افزونه وردپرس با معماری امن‌تر و امکانات توسعه پیشرفته است.

قابلیت‌ها:

- File Explorer
- مشاهده فایل‌ها و پوشه‌ها
- ایجاد، حذف و ویرایش فایل‌های مجاز
- Code Editor
- Syntax Highlighting
- IntelliSense
- Search & Replace
- JSON Schema Validation
- Diff Viewer
- Revision History
- Draft Changes
- Isolated Preview
- Child Themes
- Custom Overrides
- Import / Export
- AI Coding Assistant
- Static Analysis
- Security Scanning
- Type Checking
- Build Validation
- Safe Deployment
- Rollback

Monaco Editor یا ابزار مناسب دیگر پس از بررسی نیاز، سازگاری، مصرف منابع و مجوز تجاری انتخاب شود.

از فایل‌های مجاز TS، TSX، JS، CSS، HTML و JSON متناسب با نوع بسته پشتیبانی شود.

چرخه اعمال تغییرات:

Edit → Draft → Validate → Security Review → Isolated Build → Test → Preview → Approval → Publish

ویرایش کد نباید به اجرای فوری و نامحدود کد سمت سرور منجر شود.

محیط Build و Preview به اسرار تولید، دیتابیس واقعی مشتری، دسترسی Root و شبکه نامحدود دسترسی نداشته باشد.

بین نسخه رسمی منتشرشده، نسخه نصب‌شده و تغییرات اختصاصی مشتری تفکیک وجود داشته باشد.

Conflict Detection و ادغام کنترل‌شده نسخه‌ها هنگام آپدیت پشتیبانی شوند.

ویرایشگر فقط به فایل‌های مجاز بسته دسترسی داشته باشد و امکان دسترسی آزاد به هسته امنیتی، اسرار لایسنس، Environment Variables یا فایل‌های خارج از محدوده را فراهم نکند.

در صورت شکست Build یا Validation، نسخه فعال سالم باقی بماند.

## ۲۳. استاندارد پنل مدیریت و داشبوردها

تمام داشبوردها از نظر معماری داخلی سریع، پویا و ماژولار شوند.

- Dynamic Navigation
- Module Contributions
- Configurable Dashboard Widgets
- Global Admin Search
- Command Palette
- Saved Filters
- Configurable Table Columns
- Standard Bulk Actions
- Contextual Editing
- Quick Actions
- Permission Preview
- Activity History
- Configuration History
- AI Assistant
- Module Health
- Developer Tools
- Licensing Management

ناوبری براساس ماژول‌های فعال، مجوز واقعی کاربر و قابلیت‌های معتبر تولید شود.

آیتم‌های جدید از قراردادها، Design System و استایل قالب فعال همان داشبورد استفاده کنند.

پنهان بودن یک آیتم از منو به معنی کنترل دسترسی نیست.

تمام APIها و فرمان‌ها به‌صورت مستقل در سمت سرور مجوزسنجی شوند.

قالب و تنظیمات داشبورد نباید به تغییر نقش، سطح دسترسی یا قواعد مالکیت منجر شوند.

## ۲۴. MoboCom Intelligence

هوش مصنوعی موجود به لایه هوشمند مشترک تمام پلتفرم تبدیل شود.

- AI Orchestration
- Purpose-Based Model Routing
- AI Capability Registry
- AI Context Engine
- Knowledge Engine
- RAG
- Semantic Search
- Scoped Memory
- AI Workflow Assistance
- AI Operational Reports
- AI Cost Management
- Token Budgets
- Provider Health
- AI Evaluation
- Response Validation
- Prompt Injection Protection
- Sensitive Data Redaction
- Local AI Integration
- Grounded Recommendations
- Human Feedback
- Controlled Tool Execution

AI بتواند در طراحی صفحات، قالب‌های عمومی و داشبوردها، مدیریت تنظیمات، ساخت فرم، تولید محتوا، تحلیل فروشگاه، تحلیل سلامت سیستم، تشخیص خطا، پیشنهاد بهینه‌سازی و توسعه قالب و افزونه کمک کند.

سطوح اختیار AI:

Read Only → Recommendation → Draft & Preview → Confirmed Action → Bounded Preauthorized Workflow

AI از ابزارهای تایپ‌شده، قراردادهای معتبر و مجوز واقعی کاربر استفاده کند.

دسترسی مستقیم و نامحدود AI به دیتابیس، Shell، اطلاعات کاربران، اسرار و منطق مالی ممنوع است.

تغییرات مهم ابتدا به‌صورت پیشنهاد، Draft و Diff ارائه شوند.

اقدامات حساس نیازمند تأیید معتبر و در صورت ضرورت تأیید مستقل باشند.

سیاست‌های فعلی عدم تغییر مخفی مدل، عدم Failover غیرمجاز و عدم استفاده از اعتبار شخصی مدیر برای کاربران عمومی حفظ شوند.

AI نباید اطلاعات، گزارش سلامت، نتایج تست یا موفقیت عملیات را جعل کند.

## ۲۵. موتور مرکزی Automation

Automation و Operations موجود تکمیل شوند.

Trigger → Conditions → Actions → Validation → Execution → Audit

امکانات:

- Event-Based و Scheduled Triggers
- Typed Conditions
- Allowed Action Registry
- Workflow Builder
- Workflow Templates
- Dry Run و Simulation
- Versioned Rules
- Execution History
- Retry و Backoff
- Idempotency
- Timeout
- Human Approval
- Failure Recovery
- AI Workflow Proposals

مدیر بتواند گردش کارهای مجاز را بدون برنامه‌نویسی تعریف کند.

تمام اقدامات از طریق مالک تخصصی معتبر اجرا شوند.

موتور گردش کار نباید قواعد مالی، احراز هویت، امنیت، موجودی یا محدودیت دسترسی را دور بزند.

از ایجاد Rule Engine، Event Bus و Job System موازی خودداری شود.

## ۲۶. MoboCom Control Center

مرکز سلامت موجود توسعه یابد.

شاخص‌های واقعی:

- Core و Module Health
- Database و Redis Health
- CPU، RAM و Disk Usage
- API Latency
- Query Performance
- Cache Performance
- Background Jobs
- Failed Operations
- Queue Backlog
- Storage Health
- Backup Status
- Certificate Status
- Provider Health
- AI Usage و Cost
- License Status
- Available Updates
- Security Alerts
- Theme Compatibility
- Theme Runtime Errors
- وضعیت قالب‌های فعال و fallback

تمام اطلاعات از منابع واقعی و مجاز استخراج شوند.

نمایش وضعیت سلامت یا موفقیت عملیات بدون شواهد معتبر ممنوع است.

مرکز سلامت به پنل اجرای دستورات نامحدود سرور تبدیل نشود.

## ۲۷. پایداری و خودترمیمی کنترل‌شده

- Failure Isolation
- Circuit Breaker
- Timeout
- Retry with Backoff
- Backpressure
- Queue Recovery
- Redis Reconnection
- Database Connection Recovery
- Dead Job Detection
- Duplicate Operation Prevention
- Resource Protection
- Temporary File Cleanup
- Disk Protection
- Graceful Degradation
- Data Integrity Checks
- Root Cause Analysis
- Recovery Recommendations

AI می‌تواند علت خطا را تحلیل و راهکار پیشنهاد دهد.

بازیابی خودکار تنها در محدوده قواعد قطعی، قابل تست، دارای مجوز و قابل بازیابی انجام شود.

عملیات مخرب یا غیرقابل بازگشت نیازمند تأیید صریح باشد.

هیچ عملیات مالی نامطمئن صرفاً به دلیل Timeout یا قطع ارتباط دوباره اجرا نشود.

## ۲۸. بهینه‌سازی عمیق کل پلتفرم

پیش از هر بهینه‌سازی، Baseline قابل بازتولید ثبت شود.

### معماری و سورس

- شناسایی وابستگی‌های حلقوی
- شناسایی Importهای غیرمجاز
- حذف منطق تکراری
- شناسایی کدهای واقعاً بلااستفاده
- کاهش پیچیدگی غیرضروری
- اصلاح فایل‌ها و توابع بیش از حد پیچیده
- استانداردسازی ساختار سورس
- بررسی وابستگی‌های NPM
- تکمیل Architecture Gates

قبل از حذف کد، Dynamic Imports، Registryها و مسیرهای Runtime بررسی شوند.

### Build و Runtime

- کاهش Peak Build Memory
- کاهش Build Time
- کاهش Runtime Memory
- بهینه‌سازی CPU
- کاهش حجم Release Artifact
- مدیریت فایل‌های موقت
- جلوگیری از انباشت Buildهای قدیمی
- توزیع نسخه‌های از پیش Buildشده و معتبر در صورت نیاز

### Frontend و Theme Runtime

- Route-Based Code Splitting
- Lazy Loading
- Server / Client Component Optimization
- کاهش Hydration غیرضروری
- کاهش JavaScript Bundle
- بهینه‌سازی CSS
- حذف منابع تکراری
- بارگذاری تنبل ویرایشگرها و پلیرها
- بهینه‌سازی تصاویر و فونت‌ها
- بهبود Core Web Vitals
- کاهش Layout Shift
- بهینه‌سازی Theme Resolution
- Cache تنظیمات و قالب‌ها
- بارگذاری منابع فقط برای قالب فعال و هدف مرتبط

قالب‌های غیرفعال و ماژول‌های غیرفعال نباید منابع غیرضروری به صفحات اضافه کنند.

### PostgreSQL

- Query Profiling
- EXPLAIN ANALYZE در محیط امن
- شناسایی N+1
- بهینه‌سازی Indexها
- Connection Pool Management
- Transaction Optimization
- Cursor Pagination
- Lock Contention Analysis
- Deadlock Detection
- Data Growth Management
- Retention و Archival

### Redis و Cache

- Cache Hit Ratio
- Cache Invalidation
- Cache Stampede Prevention
- Namespace Isolation
- Redis Failure Recovery
- Bounded Fallback
- Cache Consistency
- حفاظت از داده‌های خصوصی

### Background Jobs

- Queue Priorities
- Concurrency Limits
- Job Deduplication
- Lease Management
- Retry Policies
- Batch Optimization
- Backpressure
- Resource Budgets

### AI Performance

- کاهش Context غیرضروری
- مدیریت Token Budget
- انتخاب مدل براساس نوع وظیفه
- جلوگیری از درخواست تکراری
- Cache در موارد مجاز
- ارزیابی کیفیت در مقابل هزینه

برای هر بهینه‌سازی گزارش Before/After، روش اندازه‌گیری و Regression Test ارائه شود.

هدف کاهش مصرف منابع و افزایش سرعت بدون کاهش امنیت، کیفیت یا امکانات است.

درصد بهبود پیش از اندازه‌گیری به‌عنوان نتیجه قطعی اعلام نشود.

## ۲۹. معماری تجاری پلتفرم

موبوکام در آینده به‌صورت نرم‌افزار Self-hosted با لایسنس اشتراکی ماهانه و سالانه عرضه شود.

نسخه پایه:

MoboCom Core + Magazine

Magazine محصول پایه تجاری باشد، اما منطق تخصصی آن وارد Protected Core نشود.

سایر قابلیت‌ها به‌صورت Module، Plugin، Unified Theme، Section Theme و Solution Kit قابل خرید باشند.

محصولات هدف:

- MoboCom Magazine
- MoboCom Store Kit
- MoboCom Music Kit
- MoboCom Cinema Kit
- MoboCom Community Kit
- MoboCom Helpdesk Kit
- MoboCom Retail Kit
- MoboCom Repair Kit
- MoboCom Gaming Kit
- MoboCom Software Kit
- MoboCom Cloud Kit
- MoboCom Pay Kit
- MoboCom AI Kit

Retail Kit برای مدیریت فروشگاه حضوری موبایل و کامپیوتر باشد.

Repair Kit برای پذیرش، تعمیرات، رسید، تأیید هزینه و رهگیری تعمیرات باشد.

تمام محصولات از یک Codebase، یک معماری و یک هسته استفاده کنند.

ایجاد Fork مستقل برای هر مشتری یا محصول ممنوع است.

هر نصب مشتری به‌صورت پیش‌فرض داده‌ها، دیتابیس، هویت کاربران و تنظیمات مستقل داشته باشد.

سرور لایسنس به‌صورت پیش‌فرض به اطلاعات خصوصی نصب مشتری دسترسی نداشته باشد.

## ۳۰. Solution Kit Architecture

Solution Pack موجود تکمیل شود.

هر کیت بتواند ترکیبی از موارد زیر را ارائه دهد:

- Required و Optional Modules
- Plugins
- Unified یا Section Themes
- Dashboard Theme Assignments
- Page Templates
- Component Kits
- Settings Profiles
- Navigation Contributions
- Role Definitions
- Workflow Templates
- Optional Demo Content
- Setup Wizard

نصب کیت نباید اطلاعات، تنظیمات، قالب‌های اختصاصی، نقش‌ها یا محتوای موجود مشتری را بدون تأیید بازنویسی کند.

وابستگی مشترک تنها یک‌بار نصب شود.

از محاسبه تکراری هزینه حقوق استفاده مشترک جلوگیری شود.

نصب کیت بدون مجوز، نقش مدیریتی اختصاص ندهد و قابلیت مالی یا ارتباط خارجی را فعال نکند.

خرید، نصب، تنظیم و فعال‌سازی عملیات جداگانه باشند.

## ۳۱. سیستم لایسنس و اشتراک

Repository، Licensing و Entitlement موجود بررسی و تکمیل شوند.

مدل‌های موجود مانند RepoProduct، RepoRelease، RepoLicense و RepoActivation در محدوده مالکیت صحیح توسعه داده شوند.

سیستم لایسنس موازی ایجاد نشود.

امکانات:

- Monthly و Annual Licenses
- Base Platform Subscription
- Module Subscriptions
- Unified Theme Licenses
- Section Theme Licenses
- Plugin Licenses
- Site Limits
- Domain Binding
- Installation Identity
- Domain Transfer
- Development و Staging Licenses
- Signed Entitlement Certificates
- Local Verification
- License Renewal
- Upgrade / Downgrade
- Proration
- Grace Period
- Revocation
- License History
- Update Entitlements
- Support Entitlements
- Customer Installations Dashboard

حق استفاده، اعتبار اشتراک، دسترسی به آپدیت، پشتیبانی و Entitlement به‌صورت مستقل و روشن مدل‌سازی شوند.

مرجع صدور لایسنس زیرساخت مرکزی موبوکام باشد.

از گواهی امضاشده و اعتبارسنجی محلی استفاده شود.

کلید خصوصی صدور لایسنس در زیرساخت امن صادرکننده باقی بماند.

هر درخواست صفحه نباید به ارتباط مستقیم با سرور لایسنس وابسته باشد.

قطع ارتباط با سرور لایسنس با انقضا یا لغو تأییدشده یکسان تلقی نشود.

انقضا یا لغو لایسنس نباید باعث حذف اطلاعات، خرابی هسته، از بین رفتن سوابق مالی، مسدود شدن بکاپ و Export یا رها شدن تعهدات مالی قبلی شود.

قالب منقضی طبق سیاست معتبر به قالب مجاز و سالم بازگردد و سفارشی‌سازی مشتری حفظ شود.

سیاست محدودسازی عملیات جدید، دوره مهلت و تمدید شفاف و مستند باشد.

محدودیت‌های واقعی حفاظت لایسنس در محیط Self-hosted مستند شوند.

## ۳۲. مخزن رسمی قالب، افزونه و کیت

MoboCom Repository موجود به Marketplace نرم‌افزاری حرفه‌ای تبدیل شود.

### دسته‌بندی قالب‌ها

دو نوع اصلی:

- Unified Theme
- Section Theme

Section Theme براساس هدف سازگار دسته‌بندی شود:

- قالب مجله
- قالب فروشگاه
- قالب موسیقی
- قالب فیلم و سریال
- قالب بازی
- قالب نرم‌افزار
- قالب انجمن
- قالب پشتیبانی
- قالب ابر
- قالب پی
- قالب داشبورد کاربران
- قالب داشبورد ابر موبوکام
- قالب داشبورد موبوکام پی
- قالب داشبورد مدیریت
- سایر هدف‌های معتبر

### پنل مرکزی ارائه‌دهنده

مدیریت محصولات، قالب‌ها، افزونه‌ها، Component Kitها، Solution Kitها، نسخه‌ها، قیمت‌ها، لایسنس‌ها، خریدها، نصب مشتریان، انتشار، درآمد اشتراکی، سازگاری و امنیت بسته‌ها.

### پنل نصب‌شده مشتری

مرور مخزن، جست‌وجو، فیلتر، پیش‌نمایش، مشاهده امکانات و مستندات، بررسی سازگاری، خرید، دانلود، نصب، فعال‌سازی، تمدید، آپدیت، Changelog، مدیریت لایسنس و بازیابی نسخه سالم.

بسته‌ها دارای Manifest، Version، SHA-256، Digital Signature، Compatibility Information، Dependencies، Documentation، Changelog، License Information و Support Policy باشند.

کانال‌های Stable و Beta به‌صورت کنترل‌شده پشتیبانی شوند.

آپدیت‌ها از نظر امضا، سازگاری، وابستگی، فضای دیسک، منابع، مهاجرت دیتابیس و امکان بازیابی بررسی شوند.

تغییرات اختصاصی مشتری بدون اطلاع و تأیید بازنویسی نشوند.

## ۳۳. امنیت سراسری

امنیت در تمام مراحل الزامی است.

برای تغییرات حساس Threat Model تهیه شود.

موارد زیر بررسی و تست شوند:

- Authentication، Authorization و MFA
- Session Security
- CSRF، XSS، SSRF و SQL Injection
- IDOR و Path Traversal
- File Upload Security
- Rate Limiting و Replay Protection
- Race Conditions
- Privilege Escalation
- Cache Leakage
- Secret Exposure
- Supply Chain Security
- Package Signature Verification
- Plugin و Theme Isolation
- Admin Theme Security
- AI Prompt Injection
- Third-Party Script Security
- Financial Integrity
- Audit Integrity
- Backup Security

اطلاعات حساس در Log، گزارش AI، تاریخچه عمومی یا Test Fixture ذخیره نشوند.

ورودی‌ها دارای محدودیت حجم، نوع، اعتبارسنجی و Timeout مناسب باشند.

فراخوانی سرویس خارجی دارای سیاست Egress، محدودیت منابع و مدیریت خطا باشد.

از Dependency Scanning، Secret Scanning، Static Analysis و ابزارهای معتبر DevStack استفاده شود.

کنترل دسترسی فقط در UI اعمال نشود.

امنیت مطلق و بدون ریسک ادعا نشود.

## ۳۴. ممیزی مجوزهای تجاری

قبل از عرضه تجاری، مجوز تمام وابستگی‌ها و اجزای توزیع‌شده بررسی شوند.

از جمله TinyMCE، Gutenberg، کتابخانه‌های Editor، NPM Dependencies، فونت‌ها، آیکون‌ها، قالب‌ها، افزونه‌ها، Media Assets و AI SDKها.

SBOM و گزارش مجوز وابستگی‌ها تهیه شود.

تفاوت استفاده داخلی، SaaS و توزیع Self-hosted بررسی شود.

رایگان بودن یک کتابخانه به معنی مجاز بودن استفاده از آن در هر نوع محصول تجاری بسته‌شده نیست.

وابستگی ناسازگار با مدل تجاری تنها پس از بررسی و تأیید مالک جایگزین یا از نسخه توزیعی حذف شود.

## ۳۵. استاندارد کیفیت تمام ماژول‌ها

هر ماژول متناسب با مسئولیت خود دارای موارد زیر باشد:

- مالکیت مشخص
- Manifest معتبر
- قراردادهای عمومی
- Settings Schema
- رابط مدیریت
- چرخه عمر
- کنترل دسترسی
- مدیریت وابستگی
- سازگاری قالب
- Theme Target در صورت داشتن رابط مستقل
- مشارکت در Registryهای مرتبط
- مشارکت در Builder در صورت نیاز
- اتصال به AI و Automation در صورت نیاز
- Audit
- مدیریت خطا، کش و منابع
- تست مستقل و یکپارچه
- مستندات
- سازگاری تجاری
- مسیر Upgrade و Recovery

وجود Capability در Manifest بدون مصرف‌کننده واقعی، پیاده‌سازی کامل محسوب نشود.

تمام ماژول‌ها استانداردهای زبان، ترجمه، RTL/LTR، امنیت، طراحی و مدیریت‌پذیری را رعایت کنند.

## ۳۶. استاندارد طراحی و تجربه کاربری

ظاهر پیش‌فرض فعلی سایت و تمام داشبوردها بدون دستور صریح مالک تغییر نکند.

تمام توسعه‌های جدید از Design System موجود و قراردادهای قالب فعال استفاده کنند.

- طراحی حرفه‌ای و انسانی
- ظاهر مرتب و مینیمال
- عدم استفاده غیرضروری از Glass، Glow و Gradient
- تایپوگرافی فارسی استاندارد
- فونت‌های مناسب با مجوز توزیع
- رنگ تأکیدی هماهنگ با هویت موجود
- RTL / LTR
- Light / Dark
- Mobile First
- Responsive Design
- Accessibility
- Keyboard Navigation
- Semantic Components
- Loading، Empty و Error States
- Consistent Spacing
- Consistent Design Tokens

تمام قابلیت‌های جدید با طراحی پیش‌فرض هماهنگ شوند.

مدیر همچنان بتواند از طریق انتخاب قالب یا انتشار سفارشی‌سازی معتبر، طراحی موردنظر خودش را اعمال کند.

## ۳۷. تست Visual Regression

قبل از تغییرات Frontend، Baseline تصویری از تمام سطوح محافظت‌شده ثبت شود.

- Admin Dashboard، Sidebar، Menus و Submenus
- User Dashboard، Sidebar، Menus و Submenus
- Cloud Dashboard، Sidebar، Menus و Submenus
- Pay Dashboard، Sidebar، Menus و Submenus
- Global Header
- Global Footer
- Main Navigation
- Mega Menu
- Mobile Navigation
- Existing Public Pages
- Current MoboCom Unified Theme

حالت‌های تست:

- Desktop، Tablet و Mobile
- Light و Dark
- RTL و LTR
- Expanded و Collapsed Sidebar
- Active، Hover و Focus
- Open و Closed Submenus
- نقش‌های مختلف
- ترکیب ماژول‌های فعال و غیرفعال
- تخصیص هم‌زمان قالب‌های متفاوت
- تغییر قالب یک داشبورد بدون تغییر سایر داشبوردها
- بازگشت به قالب پیش‌فرض
- خرابی قالب و Safe Fallback

از Playwright و ابزارهای Visual Regression موجود استفاده شود.

اختلاف ناخواسته به‌عنوان Regression ثبت و اصلاح شود.

Baseline فقط برای تغییر صریح مورد تأیید مالک یا اصلاح ضروری مستند به‌روزرسانی شود.

## ۳۸. تست و اعتبارسنجی مهندسی

- Unit Tests
- Native PostgreSQL Integration Tests
- Redis Integration Tests
- Contract Tests
- Architecture Tests
- Module Lifecycle Tests
- Security Negative Tests
- Concurrency Tests
- Idempotency Tests
- Browser E2E Tests
- Accessibility Tests
- Visual Regression Tests
- Performance Tests
- Load Tests
- Fresh Installation Tests
- Populated Database Upgrade Tests
- Backup & Restore Tests
- Rollback Tests
- License Failure Tests
- Theme Compatibility Tests
- Theme Isolation Tests
- Dashboard Theme Recovery Tests
- Translation Failure Tests
- RTL / LTR Tests

تست‌ها با داده‌های مصنوعی و محیط ایزوله مورد تأیید پروژه اجرا شوند.

عملیات حساس مالی، امنیتی، مجوز، نصب بسته، قالب مدیریت و مهاجرت داده نیازمند بررسی مستقل و تست منفی هستند.

از ابزارهای معتبر DevStack موجود استفاده شود.

تست‌های ناموفق، ناقص، اجرا نشده یا تأییدنشده پنهان نشوند.

موفقیت یک تست محدود به‌عنوان تأیید سلامت کامل سیستم گزارش نشود.

## ۳۹. استاندارد کار ایجنت‌های توسعه

ایجنت اصلی مسئول معماری، هماهنگی، مدیریت وابستگی‌ها، تصمیمات حساس و اعتبارسنجی نهایی باشد.

از سیاست Orchestration موجود پروژه پیروی شود.

ایجنت‌های تخصصی در صورت نیاز برای Architecture Audit، Security Review، Backend، Frontend، Database، Performance، AI، Automation، Theme Architecture، Licensing، Testing و Documentation استفاده شوند.

مالک‌ها و فایل‌های مشترک هم‌زمان به چند ایجنت واگذار نشوند.

کار موازی فقط در محدوده‌های مستقل و دارای قرارداد روشن انجام شود.

برای وظایف کوچک از ایجنت‌های غیرضروری و زنجیره‌های تودرتو استفاده نشود.

مصرف توکن با Context محدود، ابزارهای تحلیل سورس موجود و اجتناب از بازخوانی غیرضروری مدیریت شود.

کیفیت خروجی برای کاهش مصرف توکن قربانی نشود.

نتایج ایجنت‌ها مستقلاً بررسی شوند.

## ۴۰. مستندسازی و تداوم توسعه

تمام تصمیمات و تغییرات معماری در مستندات رسمی پروژه ثبت شوند:

- Architecture
- Platform Decisions
- ADRs
- Specs
- Capability Ledger
- Domain Capability Matrix
- Implementation Roadmap
- Workstate
- Handoffs
- Frontend Quality
- API Contracts
- Event Contracts
- Theme SDK
- Theme Assignment Contracts
- Security Policies
- Migration Plans
- Test Evidence
- Release Notes
- Rollback Procedures

مستندات منعکس‌کننده وضعیت واقعی سورس باشند.

قابلیت پیشنهادی به‌عنوان قابلیت پیاده‌سازی‌شده ثبت نشود.

تصمیمات جدید مالک با تصمیمات قبلی تطبیق داده شوند. تعارض‌ها صریحاً حل و مستند شوند.

به‌طور مشخص، تصمیم جدید درباره قابل انتخاب بودن قالب تمام داشبوردها جایگزین هر محدودیت قبلی مبنی بر غیرقابل تغییر بودن دائمی ظاهر داشبوردها شود.

ظاهر فعلی همچنان Baseline رسمی و پیش‌فرض باقی بماند.

دانش مهندسی AI موجود با تغییرات معتبر به‌روزرسانی شود.

منبع دانش موازی و ناسازگار ایجاد نشود.

## ۴۱. نقشه اجرایی توسعه

### Phase 0 — Full Platform Audit

ممیزی جامع معماری، قابلیت‌ها، تنظیمات، وابستگی‌ها، امنیت، عملکرد، ترجمه، سیستم قالب، تمام داشبوردها و آمادگی تجاری.

ثبت Baseline عملکرد و ظاهر سطوح محافظت‌شده.

### Phase 1 — Core Stabilization

رفع مشکلات تأییدشده هسته و استانداردسازی قراردادها، تنظیمات، امنیت، Cache، Events، Outbox و Jobs.

### Phase 2 — Modular Independence

تکمیل استقلال ماژول‌ها، Lifecycle، وابستگی‌ها، Registry و غیرفعال‌سازی امن.

### Phase 3 — Persian-First & Translation Standardization

شناسایی و حذف مرحله‌ای فیلدهای انگلیسی غیرضروری، تثبیت Google Translate و مدیریت مرکزی RTL/LTR.

### Phase 4 — Admin-Driven Platform

تکمیل پوشش مدیریت‌پذیری تمام صفحات، اجزا، تنظیمات، فرم‌ها، محتوا، منوها و داشبوردها.

### Phase 5 — Unified & Section Theme Architecture

تکمیل Theme Engine مشترک با فقط دو نوع اصلی قالب، تخصیص قالب مستقل تمام ماژول‌ها و چهار داشبورد و استانداردسازی Global Shell.

حفظ ظاهر فعلی به‌عنوان قالب رسمی پیش‌فرض.

### Phase 6 — Visual & Developer Studio

تکمیل ویرایش بصری تمام سطوح قابل سفارشی‌سازی، ویرایشگر قالب و افزونه، Child Theme، Preview، Draft، Diff و Rollback.

### Phase 7 — Intelligence & Automation

تکمیل هوشمندسازی مرکزی، ابزارهای AI، گردش کار، خودکارسازی و مرکز سلامت.

### Phase 8 — Commercial Platform

تکمیل نسخه پایه، Solution Kits، Repository، Licensing، Entitlements و توزیع تجاری.

### Phase 9 — Whole-Platform Validation

اعتبارسنجی تجمعی معماری، امنیت، عملکرد، مدیریت‌پذیری، سازگاری ماژول‌ها و قالب‌ها، ترجمه، نصب، ارتقا، بازیابی و عرضه تجاری.

امنیت، بهینه‌سازی، تست و مستندسازی در تمام مراحل الزامی هستند.

نقشه مراحل براساس وابستگی‌های واقعی قابل بازتنظیم است، اما تغییر اولویت‌های مالک باید مستند و تأیید شود.

## ۴۲. خروجی الزامی مرحله اول

قبل از توسعه گسترده، گزارش جامعی ارائه کن:

1. نقشه معماری واقعی کل پلتفرم.
2. فهرست ماژول‌ها و مالک‌های معتبر.
3. گراف وابستگی‌ها و وابستگی‌های حلقوی.
4. وضعیت واقعی تمام قابلیت‌ها.
5. ماتریس مدیریت‌پذیری تمام صفحات و اجزا.
6. ماتریس مدیریت‌پذیری هر چهار داشبورد.
7. فهرست موارد Hardcoded غیرضروری.
8. وضعیت Settings و Configuration.
9. وضعیت استقلال ماژول‌ها.
10. وضعیت Global Shell.
11. وضعیت Theme Engine و Theme Registry.
12. وضعیت تخصیص قالب ماژول‌ها.
13. وضعیت تخصیص قالب داشبورد کاربران، ابر، پی و مدیریت.
14. برنامه تبدیل قالب فعلی به قالب جامع رسمی.
15. وضعیت Visual Studio و Developer Studio.
16. فهرست فیلدهای انگلیسی تکراری و مصرف‌کنندگان.
17. برنامه مهاجرت و ساده‌سازی زبان.
18. وضعیت Google Translate و RTL/LTR.
19. Baseline بصری تمام داشبوردها.
20. وضعیت AI و Automation.
21. وضعیت Repository، Licensing و Solution Kits.
22. مشکلات امنیتی تأییدشده.
23. مشکلات عملکردی تأییدشده.
24. Baseline مصرف CPU، RAM، Disk و Build.
25. Baseline Database، Cache و API Performance.
26. بدهی فنی و منطق تکراری.
27. وضعیت مجوز تجاری وابستگی‌ها.
28. برنامه اصلاح معماری.
29. اولویت مشکلات P0 تا P3.
30. نقشه اجرایی مرحله‌ای.
31. محدوده و وابستگی هر بسته توسعه.
32. معیارهای پذیرش.
33. برنامه تست.
34. ریسک‌ها و برنامه Rollback.

یافته‌های تأییدشده، پیشنهادهای طراحی و موارد تأییدنشده تفکیک شوند.

## ۴۳. معیارهای پذیرش نهایی

- هسته با غیرفعال بودن تمام ماژول‌های اختیاری سالم باشد.
- نسخه پایه Core + Magazine قابل نصب و استفاده باشد.
- ماژول‌ها مالکیت و قرارداد مشخص داشته باشند.
- سیستم‌های موازی غیرضروری ایجاد نشده باشند.
- اجزای قابل سفارشی‌سازی مسیر مدیریتی واقعی داشته باشند.
- افزودن، ویرایش، حذف، مخفی‌سازی و جابه‌جایی اجزای مجاز امکان‌پذیر باشد.
- سیستم قالب فقط دو نوع اصلی Unified و Section داشته باشد.
- قالب فعلی موبوکام به‌عنوان قالب جامع پیش‌فرض حفظ شده باشد.
- قالب مستقل هر ماژول قابل انتخاب باشد.
- قالب مستقل داشبورد اصلی کاربران قابل انتخاب باشد.
- قالب مستقل داشبورد ابر موبوکام قابل انتخاب باشد.
- قالب مستقل داشبورد موبوکام پی قابل انتخاب باشد.
- قالب مستقل داشبورد مدیریت قابل انتخاب باشد.
- هدر، فوتر و ناوبری بخش‌های عمومی یکپارچه باقی بمانند.
- ظاهر پیش‌فرض و استایل فعلی منوهای تمام داشبوردها حفظ شده باشند.
- تغییر قالب یک بخش به سایر بخش‌ها سرایت نکند.
- قالب خراب مدیریت مانع بازیابی مجاز سیستم نشود.
- محتوای فارسی تنها منبع مرجع باشد.
- فیلدهای انگلیسی غیرضروری حذف یا طبق مهاجرت سازگار کنار گذاشته شده باشند.
- Google Translate موجود پایدار باشد.
- RTL/LTR به‌صورت مرکزی تغییر کند.
- اطلاعات حساس به سرویس ترجمه غیرمجاز ارسال نشوند.
- ویرایش قالب و افزونه امن و قابل بازیابی باشد.
- تغییرات اختصاصی مشتری هنگام آپدیت حفظ شوند.
- AI از قراردادهای معتبر و مجوزهای محدود استفاده کند.
- Automation قابل تست و بازیابی باشد.
- مخزن و لایسنس از چرخه تجاری پشتیبانی کنند.
- خرید، نصب، فعال‌سازی و آپدیت جدا باشند.
- قطع سرور لایسنس خرابی غیرضروری ایجاد نکند.
- اطلاعات مشتری در صورت انقضا یا حذف ماژول حفظ شوند.
- بهبود عملکرد با شواهد Before/After تأیید شود.
- تست‌های معتبر امنیتی، معماری، Browser، Database و Upgrade انجام شوند.
- مستندات با وضعیت واقعی سورس هماهنگ باشند.

## ۴۴. محدودیت‌های غیرقابل تغییر

- عدم توسعه Messenger در مرحله فعلی.
- عدم توسعه امکانات جدید چندفروشندگی.
- حفظ قابلیت‌ها و داده‌های موجود.
- حفظ Modular Monolith.
- عدم ایجاد سیستم‌های موازی.
- عدم ایجاد هویت مستقل برای ماژول‌ها.
- عدم بازنویسی گسترده بدون ضرورت و تأیید.
- عدم بازطراحی سلیقه‌ای ظاهر پیش‌فرض داشبوردها.
- عدم تغییر ناخواسته استایل منوها و زیرمنوهای فعلی.
- امکان تغییر آگاهانه قالب توسط مدیر مجاز حفظ شود.
- عدم ایجاد هدر و فوتر عمومی موازی برای ماژول‌ها.
- عدم ایجاد Theme Engine مستقل برای هر داشبورد.
- عدم ایجاد سیستم ترجمه موازی.
- عدم ایجاد نسخه محتوایی انگلیسی مستقل.
- عدم افزودن فیلدهای انگلیسی تکراری.
- عدم حذف ناگهانی ستون‌های دیتابیس.
- حفظ URLها و سازگاری SEO.
- حفظ قواعد مالی و تاریخچه تراکنش‌ها.
- عدم حذف داده مشتری بدون مجوز صریح.
- عدم تضعیف کنترل‌های امنیتی.
- عدم تضعیف تست‌ها برای دریافت نتیجه موفق.
- عدم افزودن وابستگی غیرضروری.
- عدم اجرای کد ناشناس با دسترسی سرور یا نشست مدیر.
- عدم استفاده غیرمجاز از داده‌های کاربران توسط AI.
- عدم افشای اسرار به سرویس‌های خارجی.
- عدم ایجاد تغییرات مخرب در Worktreeهای دیگر.
- عدم تغییر سیاست CI و ابزارهای توسعه بدون تأیید مالک.
- عدم اجرای عملیات واقعی مالی یا ارسال پیام واقعی بدون مجوز.
- عدم Merge، Release، Deploy یا تغییر Production بدون تأیید مالک.

## ۴۵. دستور شروع توسعه

ابتدا آخرین وضعیت واقعی پروژه را از Git، سورس، مستندات و شواهد اجرایی استخراج کن.

تمام الزامات این سند را با امکانات موجود تطبیق بده.

هدف، پیاده‌سازی کورکورانه فهرست امکانات نیست؛ هدف تکامل اصولی معماری موجود، رفع مشکلات واقعی و تکمیل شکاف‌های تأییدشده است.

قابلیت‌های موجود دوباره ساخته نشوند.

ابتدا Full Platform Audit، Gap Analysis، Architecture Blueprint، Configuration Coverage Matrix، Theme Coverage Matrix، Performance Baseline، Protected UI Baseline و Roadmap اجرایی ارائه شوند.

پس از تأیید برنامه توسط مالک، توسعه به‌صورت بسته‌های کوچک، منسجم، قابل تست، قابل بازبینی و قابل بازیابی آغاز شود.

در هر بسته توسعه:

1. مسئله واقعی مشخص شود.
2. مالک معتبر شناسایی شود.
3. قرارداد و محدوده تغییر ثبت شود.
4. ریسک‌ها بررسی شوند.
5. پیاده‌سازی اصولی انجام شود.
6. تست‌های مرتبط اجرا شوند.
7. امنیت و عملکرد بررسی شوند.
8. نتیجه مستقل بازبینی شود.
9. مستندات به‌روزرسانی شوند.
10. شواهد و محدودیت‌ها گزارش شوند.

از انجام هم‌زمان تمام مراحل، بازنویسی گسترده و افزودن امکانات بدون اولویت خودداری شود.

این سند پس از تطبیق با مستندات موجود، به‌عنوان مرجع راهبردی دائمی پروژه ثبت شود.

دستورهای معتبر AGENTS.md و قراردادهای موجود بدون بررسی جایگزین نشوند.

MoboCom must be a unified, intelligent, configurable and commercially extensible platform, not a collection of disconnected features.

One Core.
One Identity.
One Theme Engine.
Two Theme Types.
One Global Public Shell.
One Content Source.
One Translation System.
Fully Configurable.
Modular by Architecture.
Intelligent by Design.
Optimized by Evidence.
Secure by Architecture.
Commercial by Design.

Preserve the default design. Empower controlled customization.