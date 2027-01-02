import { createSection, createWidget, emptyDoc, type BuilderDoc } from './builder'
import type { BundledTemplate } from './builder-templates'
import { DASHBOARD_PARTS } from '@/modules/site/domain/builder-surfaces'

function entry(): BuilderDoc {
  const doc = emptyDoc(), hero = createSection(1), body = createSection(1)
  hero.style.paddingY = 48
  const title = createWidget('dynamic-value'); title.props = { field: 'title', as: 'h1' }
  const lead = createWidget('dynamic-value'); lead.props = { field: 'excerpt', as: 'p' }
  hero.columns[0].widgets.push(title, lead)
  body.style.paddingY = 16; body.columns[0].widgets.push(createWidget('surface-content'))
  doc.sections.push(hero, body); return doc
}
function dashboard(): BuilderDoc {
  const doc = emptyDoc()
  for (const part of DASHBOARD_PARTS) {
    const section = createSection(1), widget = createWidget('dashboard-part')
    section.style.paddingY = 8; widget.props = { part }; section.columns[0].widgets.push(widget); doc.sections.push(section)
  }
  return doc
}
function ownerFrame(): BuilderDoc {
  const doc = emptyDoc(), body = createSection(1)
  body.style.paddingY = 0
  body.style.width = 'full'
  body.columns[0].widgets.push(createWidget('surface-content'))
  doc.sections.push(body)
  return doc
}
export const SURFACE_PRESETS: BundledTemplate[] = [
  { id: 'surface-account', fa: 'قاب حساب کاربری', en: 'Account frame', descFa: 'محتوای اصلی هر صفحهٔ حساب در جای خود می‌ماند', descEn: 'Keep each account page in its original content slot', doc: ownerFrame() },
  { id: 'surface-content-page', fa: 'قاب صفحهٔ سفارشی', en: 'Custom page frame', descFa: 'بلوک محتوای اصلی، عنوان و بدنهٔ همان صفحه را در قاب نگه می‌دارد.', descEn: 'The main content block keeps the original title and body in the frame.', doc: ownerFrame() },
  { id: 'surface-profile', fa: 'قاب پروفایل چهره', en: 'Profile frame', descFa: 'نام، زندگی‌نامه و آثار چهره را در جای دلخواه قرار دهید.', descEn: 'Place the original profile, biography and credits together.', doc: ownerFrame() },
  { id: 'surface-studio', fa: 'پروفایل سازنده یا ناشر', en: 'Studio profile', descFa: 'معرفی، محصولات و پیوندهای سازنده را در جای دلخواه قرار دهید.', descEn: 'Place the studio introduction, products and actions together.', doc: ownerFrame() },
  { id: 'surface-business-profile', fa: 'پروفایل کسب‌وکار', en: 'Business profile', descFa: 'معرفی، امتیازها و تجربه‌های منتشرشده را کنار هم نگه دارید.', descEn: 'Place the business profile, ratings and published experiences together.', doc: ownerFrame() },
  { id: 'surface-music-history', fa: 'تاریخچهٔ پخش موسیقی', en: 'Listening history', descFa: 'جای آهنگ‌های اخیر و ادامهٔ پخش را تعیین کنید. پیش‌نمایش فهرست خالی را نشان می‌دهد.', descEn: 'Place recent tracks and resume controls together. The preview uses an empty library.', doc: ownerFrame() },
  { id: 'surface-cinema-history', fa: 'تاریخچهٔ تماشای فیلم و سریال', en: 'Watch history', descFa: 'جای فیلم‌ها و قسمت‌های تماشاشده را تعیین کنید. پیش‌نمایش فهرست خالی را نشان می‌دهد.', descEn: 'Place watched films and episodes together. The preview uses an empty library.', doc: ownerFrame() },
  { id: 'surface-business-activity', fa: 'فعالیت‌های من در تجربهٔ خرید', en: 'My business activity', descFa: 'جای فعالیت‌های شخصی هر کاربر را مشخص کنید. پیش‌نمایش فقط دعوت به ورود را نشان می‌دهد.', descEn: 'Place personal activity on the page. The preview shows the guest sign-in prompt.', doc: ownerFrame() },
  { id: 'surface-community-post', fa: 'پست عمومی جامعه', en: 'Public community post', descFa: 'پست و دیدگاه‌های آن را با هم در چیدمان قرار دهید.', descEn: 'Place a public post and its comments together.', doc: ownerFrame() },
  { id: 'surface-prompt-template', fa: 'صفحهٔ الگوی پرامپت', en: 'Prompt template page', descFa: 'معرفی و نمونهٔ الگو را همراه با ابزارهای اصلی آن نمایش دهید.', descEn: 'Place the template, sample and native tools together.', doc: ownerFrame() },
  { id: 'surface-member-profile', fa: 'پروفایل عمومی اعضا', en: 'Public member profiles', descFa: 'جای پروفایل و فعالیت‌های عمومی عضو را در طرح انتخاب کنید.', descEn: 'Place the member profile and public activity together.', doc: ownerFrame() },
  { id: 'surface-studio-reviews', fa: 'دیدگاه‌های محصولات سازنده', en: 'Studio product reviews', descFa: 'جای فهرست دیدگاه‌های تأییدشده و صفحه‌بندی آن را انتخاب کنید.', descEn: 'Place the approved product reviews and their pagination together.', doc: ownerFrame() },
  { id: 'surface-browse', fa: 'قاب فهرست', en: 'Listing frame', descFa: 'فیلترها، نتایج و صفحه‌بندی اصلی را یکجا بچینید.', descEn: 'Position the native filters, results and pagination together.', doc: ownerFrame() },
  { id: 'surface-entry', fa: 'جزئیات محتوا', en: 'Entry detail', descFa: 'عنوان و توضیح پویا، همراه محتوای واقعی همان بخش', descEn: 'Dynamic title and lead with the real owner content', doc: entry() },
  { id: 'surface-dashboard', fa: 'پیشخوان ماژولار', en: 'Modular member home', descFa: 'کارت‌های واقعی هر کاربر، قابل چیدمان و استایل', descEn: 'Arrange the current member’s real dashboard parts', doc: dashboard() },
]
