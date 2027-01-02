'use client'

import { useEffect, useId, useMemo, useState } from 'react'
import { mediaRelationsFor, type MediaRelation } from '@/modules/media/domain/builder-relations'
import { DASHBOARD_PARTS, DASHBOARD_LABELS, DYNAMIC_FIELDS } from '@/modules/site/domain/builder-surfaces'
import { BOX_ICONS, SOCIAL_NETWORKS, BUILDER_ITEMS_LIMIT, BUILDER_ITEM_TEXT_LIMIT, galleryFields, widgetItemLimit, WIDGET_LABELS, type BuilderDoc, type BuilderWidget, type WidgetType } from '@/modules/site/domain/builder'
import { deckFields, slideEffect, type SlideEffect } from '@/modules/site/domain/builder-deck'
import { retiredTemplates, tabResolver } from '@/modules/site/domain/builder-embeds'
import { isLoopTemplate } from '@/modules/site/domain/builder-loop'
import {
  addColumn, applyWidgetStyle, equalizeColumns, getSection, getWidget, nudgeSection, nudgeWidget,
  patchColumn, patchSection, patchSectionStyle, patchWidget, removeColumn, type Sel, type WidgetRef, patchAdvanced } from './state'
import LayoutInspector, { ColumnFlowFields } from './LayoutInspector'
import FormPicker from './FormPicker'
import FormAppearance from './FormAppearance'
import { DEFAULT_LAYOUT, hasOwner, protectedWidget } from '@/modules/site/domain/builder-layout'
import CoverField from '@/app/admin/cms/CoverField'
import AdvancedStyleFields from './advanced-style'
import EdgeInspector from './SectionEdges'
import { acceptsPattern, hasImageSequence } from '@/modules/site/domain/builder-artwork'
import PhotoFocusField from './PhotoFocusField'
import MaskFields from './MaskFields'
import { MASK_PRESET_NAMES, MASK_PRESETS } from './mask-presets'
import BackgroundLayers from './BackgroundLayers'
import AiCodePanel from './AiCodePanel'
import DisplayRules from './DisplayRules'
import HotspotField from './HotspotField'
import ComponentFields from './ComponentFields'
import FeedPresets from './FeedPresets'
import JournalAuthors from './JournalAuthors'
import FeedEntries from './FeedEntries'
import MediaMoreFields from './MediaMoreFields'
import MenuFields from './MenuFields'
import JournalTags from './JournalTags'
import NamedFeedQueries from './NamedFeedQueries'
import { useKit } from './kit-panel'
import { editFeedField, resolveQuery } from '@/modules/site/domain/builder-queries'
import DynamicFields from './DynamicFields'
import DynamicFieldOptions, { DynamicMediaHint } from './DynamicFieldOptions'
import ProductSpecField from './ProductSpecField'
import { watchTemplateListing, type PageTemplateListing } from './template-listing'
import { clearTabDesign } from '@/modules/site/domain/builder-tab-library'
import { BLANK_PANEL, tabCanvas } from '@/modules/site/domain/builder-tab-canvas'
import { blankTabDoc } from '@/modules/site/domain/builder-embeds'
import CountdownDateField from './CountdownDateField'
import { TabTemplateFields } from './TabCopyFields'
import './tab-items.css'

type Field = {
  key: string
  en: string
  fa: string
  kind: 'text' | 'area' | 'rich' | 'url' | 'image' | 'datetime' | 'select' | 'items' | 'toggle' | 'template' | 'post-category' | 'product-category' | 'slide-settings' | 'journal-authors' | 'journal-tags' | 'feed-entries'
  hint?: [string, string]
  ltr?: boolean
  rows?: number
  options?: { value: string; en: string; fa: string }[]
}

const TAB_PRESENTATIONS = {
  tabs: {
    name: ['Tabs', 'زبانه‌ها'], item: ['Tab', 'زبانهٔ'], add: ['Add tab', 'افزودن زبانه'],
    title: ['Tab', 'عنوان زبانه'], initial: ['Open initially', 'نمایش در آغاز'],
    template: ['Tab content template', 'الگوی محتوای زبانه'],
  },
  accordion: {
    name: ['Accordion', 'آکاردئون'], item: ['Panel', 'بخش'], add: ['Add panel', 'افزودن بخش'],
    title: ['Panel heading', 'عنوان بخش'], initial: ['Expand initially', 'باز شدن در آغاز'],
    template: ['Panel content template', 'الگوی محتوای بخش'],
  },
  slides: {
    name: ['Slides', 'اسلایدها'], item: ['Slide', 'اسلاید'], add: ['Add slide', 'افزودن اسلاید'],
    title: ['Slide title', 'عنوان اسلاید'], initial: ['Start on this slide', 'شروع از این اسلاید'],
    template: ['Slide content template', 'الگوی محتوای اسلاید'],
  },
} as const

function tabPresentation(value: string | undefined) {
  return value === 'accordion' || value === 'slides' ? value : 'tabs'
}

const limitOptions = [{ value: '2', en: '2 items', fa: '۲ مورد' }, { value: '3', en: '3 items', fa: '۳ مورد' }, { value: '4', en: '4 items', fa: '۴ مورد' }, { value: '6', en: '6 items', fa: '۶ مورد' }]
const feedLimits = [...limitOptions, { value: '8', en: '8 items', fa: '۸ مورد' }, { value: '9', en: '9 items', fa: '۹ مورد' }, { value: '12', en: '12 items', fa: '۱۲ مورد' }]

const countOptions = (values: readonly string[]) => values.map(value => ({ value, fa: Number(value).toLocaleString('fa-IR'), en: value }))
const gridSizes = (values: string[]) => [{ value: '', en: 'Auto', fa: 'خودکار' }, ...countOptions(values)]

type SlideOption = Pick<Field, 'en' | 'fa' | 'hint' | 'ltr'> & {
  key: keyof typeof deckFields
  options: NonNullable<Field['options']>
}

const SLIDE_EFFECT_LABELS: Record<SlideEffect, [string, string]> = {
  none: ['None', 'بدون افکت'],
  fade: ['Fade', 'محو شدن'],
  slide: ['Slide', 'لغزیدن'],
  zoom: ['Zoom', 'بزرگ‌نمایی'],
}
const SLIDE_EFFECT_OPTIONS = deckFields.slideEffect.enum.map(value => {
  const [en, fa] = SLIDE_EFFECT_LABELS[value]
  return { value, en, fa }
})

const ON_OFF_OPTIONS = [
  { value: 'on', en: 'Enabled', fa: 'فعال' },
  { value: 'off', en: 'Disabled', fa: 'غیرفعال' },
]

const BASIC_SLIDE_OPTIONS: SlideOption[] = [
  { key: 'slidesD', en: 'Visible slides on desktop', fa: 'تعداد اسلاید در دسکتاپ', ltr: true, options: countOptions(deckFields.slidesD.enum) },
  { key: 'slidesT', en: 'Visible slides on tablet', fa: 'تعداد اسلاید در تبلت', ltr: true, options: countOptions(deckFields.slidesT.enum) },
  { key: 'slidesM', en: 'Visible slides on phone', fa: 'تعداد اسلاید در موبایل', ltr: true, options: countOptions(deckFields.slidesM.enum) },
  { key: 'swipe', en: 'Swipe navigation', fa: 'حرکت با کشیدن انگشت', options: ON_OFF_OPTIONS },
]

const SLIDE_PAGER_LABELS = {
  none: ['None', 'بدون نشانگر'],
  dots: ['Dots', 'نقطه‌ای'],
  numbers: ['Numbers', 'شماره‌دار'],
} as const

const ADVANCED_SLIDE_OPTIONS: SlideOption[] = [
  { key: 'slideGap', en: 'Gap between slides (px)', fa: 'فاصلهٔ اسلایدها (پیکسل)', options: deckFields.slideGap.enum.map(value =>
    value ? { value, en: value, fa: Number(value).toLocaleString('fa-IR') } : { value, en: 'Theme default', fa: 'پیش‌فرض پوسته' }) },
  { key: 'slideEffect', en: 'Transition effect', fa: 'افکت جابه‌جایی', options: SLIDE_EFFECT_OPTIONS },
  { key: 'slideDuration', en: 'Transition duration (ms)', fa: 'مدت جابه‌جایی (میلی‌ثانیه)', ltr: true, options: countOptions(deckFields.slideDuration.enum) },
  { key: 'slidePager', en: 'Page indicators', fa: 'نشانگر صفحه‌ها', options: deckFields.slidePager.enum.map(value => {
    const [en, fa] = SLIDE_PAGER_LABELS[value]
    return { value, en, fa }
  }) },
  { key: 'slideStep', en: 'Slides per move', fa: 'تعداد اسلاید در هر حرکت', ltr: true, options: countOptions(deckFields.slideStep.enum),
    hint: ['Each move advances at most the visible slide count.', 'در هر حرکت، حداکثر به تعداد اسلایدهای قابل مشاهده جلو می‌روید.'] },
  { key: 'slideLoop', en: 'Wrap at the ends', fa: 'ادامه از ابتدا یا انتها', options: ON_OFF_OPTIONS },
]

const GRID_ONLY_FIELDS = new Set(['columnsD', 'columnsT', 'columnsM', 'cardGap', 'alternateWidth'])
const loopPresentationOptions = [
  { value: 'grid', en: 'Grid', fa: 'شبکه‌ای' },
  { value: 'slides', en: 'Carousel', fa: 'اسلایدی' },
  { value: 'masonry', en: 'Masonry', fa: 'آجری' },
]
const loopPresentationField: Field = { key: 'presentation', en: 'List presentation', fa: 'شیوهٔ نمایش فهرست', kind: 'select', options: loopPresentationOptions }
const slideSettingsField: Field = { key: 'slide-settings', en: 'Slide settings', fa: 'تنظیمات اسلاید', kind: 'slide-settings' }
const loopCardFields: Field[] = [
  { key: 'cardId', en: 'Card template', fa: 'قالب کارت', kind: 'template', hint: [
    'Use a heading bound to Title or a Title entry value visible on all devices. Save one section with up to three columns and ten blocks. Cards support headings, dividers, spacers and entry values except URL and Author.',
    'یک تیتر یا بلوک دادهٔ پویا را به عنوان محتوا وصل کنید و در همهٔ دستگاه‌ها نمایش دهید. قالب کارت یک بخش با حداکثر سه ستون و ده بلوک دارد. تیتر، جداکننده، فاصله و داده‌های پویا به‌جز نشانی و نویسنده مجازند.',
  ] },
  { key: 'alternateCardId', en: 'Alternate template', fa: 'قالب کارت شاخص', kind: 'template' },
  { key: 'alternateEvery', en: 'Feature', fa: 'تکرار کارت شاخص', kind: 'select', options: [
    { value: 'first', en: 'First result only', fa: 'فقط اولین نتیجه' },
    ...['2','3','4','5','6'].map(value => ({ value, fa: 'از ابتدا، هر ' + Number(value).toLocaleString('fa-IR') + ' کارت', en: 'Every ' + value + ' cards, starting with the first' })),
  ] },
  { key: 'alternateWidth', en: 'Feature width', fa: 'عرض کارت شاخص', kind: 'select', options: [
    { value: 'normal', en: 'One column', fa: 'یک ستون' }, { value: 'wide', en: 'Span two (set desktop columns first)', fa: 'دو ستون (با تعیین ستون‌های دسکتاپ)' },
    { value: 'full', en: 'Full row', fa: 'یک ردیف کامل' },
  ] },
  { key: 'columnsD', en: 'Desktop columns', fa: 'ستون در دسکتاپ', kind: 'select', options: gridSizes(['1','2','3','4','5','6']) },
  { key: 'columnsT', en: 'Tablet columns', fa: 'ستون در تبلت', kind: 'select', options: gridSizes(['1','2','3','4']) },
  { key: 'columnsM', en: 'Phone columns', fa: 'ستون در موبایل', kind: 'select', options: gridSizes(['1','2']) },
  { key: 'cardGap', en: 'Gap (px)', fa: 'فاصلهٔ کارت‌ها (پیکسل)', kind: 'select', options: gridSizes(['0','8','12','16','24','32']) },
]
const loopPaginationFields: Field[] = [
  { key: 'pageSize', en: 'Cards per page', fa: 'تعداد در هر صفحه', kind: 'select', options: [{ value: '0', en: 'No paging', fa: 'بدون صفحه‌بندی' }, ...limitOptions] },
  { key: 'paginationStyle', en: 'Page navigation', fa: 'نمایش صفحه‌بندی', kind: 'select', options: [
    { value: 'arrows', en: 'Previous and next', fa: 'قبلی و بعدی' },
    { value: 'numbers', en: 'Page numbers and jump', fa: 'شماره‌ها و پرش به صفحه' },
    { value: 'more', en: 'Load more', fa: 'بارگیری بیشتر' },
    { value: 'infinite', en: 'Infinite scroll', fa: 'پیمایش بی‌پایان' },
  ] },
]
const loopFilterOptions = [
  { value: 'none', en: 'None', fa: 'بدون فیلتر' }, { value: 'category', en: 'Category', fa: 'دسته‌بندی' },
  { value: 'search', en: 'Search', fa: 'جست‌وجو' }, { value: 'both', en: 'Both', fa: 'هر دو' },
]
const loopFilterField: Field = { key: 'filter', en: 'Within this list', fa: 'فیلتر در همین فهرست', kind: 'select', options: loopFilterOptions }
const feedEntriesField: Field = { key: 'entries', en: 'Choose items', fa: 'انتخاب موارد', kind: 'feed-entries' }
const gridFields: Field[] = [
  feedEntriesField,
  loopPresentationField,
  slideSettingsField,
  { key: 'featured', en: 'Selection', fa: 'انتخاب محتوا', kind: 'select', options: [{ value: 'all', en: 'All', fa: 'همه' }, { value: 'only', en: 'Featured only', fa: 'فقط ویژه‌ها' }] },
  { key: 'skip', en: 'Skip first', fa: 'رد کردن از ابتدا', kind: 'select', options: ['0','1','2','3','4','6','8','12','24'].map(value => ({ value, fa: value, en: value })) },
  ...loopCardFields,
  { key: 'paging', en: 'Pagination', fa: 'روش صفحه‌بندی', kind: 'select', options: [
    { value: 'local', en: 'Local', fa: 'محلی' },
    { value: 'server', en: 'Server', fa: 'سمت سرور' },
  ], hint: [
    'Local paging uses the items loaded by this block. Server paging covers all matching records.',
    'صفحه‌بندی محلی فقط موارد بارگیری‌شدهٔ همین بلوک را ورق می‌زند. حالت سمت سرور همهٔ موارد مطابق تنظیمات فهرست را در بر می‌گیرد.',
  ] },
  ...loopPaginationFields,
  loopFilterField,
]
const mediaLoopFields: Field[] = [
  slideSettingsField,
  ...loopCardFields,
  { key: 'mediaRatio', en: 'Cover shape', fa: 'نسبت تصویر کارت', kind: 'select', options: [
    { value: 'auto', en: 'By source', fa: 'متناسب با منبع' },
    { value: 'square', en: 'Square (1:1)', fa: 'مربع (۱ به ۱)' },
    { value: 'poster', en: 'Poster (2:3)', fa: 'پوستر (۲ به ۳)' },
    { value: 'landscape', en: 'Landscape (16:10)', fa: 'افقی (۱۶ به ۱۰)' },
    { value: 'wide', en: 'Wide (16:9)', fa: 'عریض (۱۶ به ۹)' },
  ] },
  { key: 'mediaFit', en: 'Cover framing', fa: 'جای‌گیری تصویر کارت', kind: 'select', options: [
    { value: 'cover', en: 'Fill and crop', fa: 'پر کردن با برش' },
    { value: 'contain', en: 'Show full image', fa: 'نمایش کامل تصویر' },
  ] },
  ...loopPaginationFields,
  { ...loopFilterField, options: loopFilterOptions.filter(option => option.value === 'none' || option.value === 'search') },
]
const FIELDS: Partial<Record<WidgetType, Field[]>> = {
  'dynamic-value': [
    { key: 'field', en: 'Current entry value', fa: 'دادهٔ همین محتوا', kind: 'select' },
    { key: 'as', en: 'Text element', fa: 'عنصر متن', kind: 'select', options: ['h1', 'h2', 'h3', 'p'].map(value => ({ value, en: value, fa: value })) },
    { key: 'fallback', en: 'Fallback text', fa: 'متن جایگزین در نبود داده', kind: 'text' },
  ],
  'dashboard-part': [{ key: 'part', en: 'Dashboard part', fa: 'بخش پیشخوان', kind: 'select', options: DASHBOARD_PARTS.map(value => ({value,en:value,fa:DASHBOARD_LABELS[value]})) }],
  hosting: [{ key: 'title', en: 'Title', fa: 'عنوان', kind: 'text' }, { key: 'group', en: 'Catalogue', fa: 'کاتالوگ', kind: 'select', options: [{ value: 'all', en: 'All', fa: 'همه' }, { value: 'hosting', en: 'Hosting', fa: 'میزبانی وب' }, { value: 'servers', en: 'Servers', fa: 'سرورها' }] }],
  'icon-box': [
    { key: 'icon', en: 'Icon', fa: 'آیکن', kind: 'select', options: BOX_ICONS.map((name) => ({ value: name, en: name, fa: name })) },
    { key: 'layout', en: 'Layout', fa: 'چیدمان', kind: 'select', options: [{ value: 'top', en: 'Icon on top', fa: 'آیکن بالا' }, { value: 'side', en: 'Icon at the side', fa: 'آیکن کنار' }] },
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'text', en: 'Text (FA)', fa: 'متن (فا)', kind: 'area', rows: 3 },
    { key: 'textEn', en: 'Text (EN)', fa: 'متن (EN)', kind: 'area', rows: 3, ltr: true },
    { key: 'href', en: 'Link (optional)', fa: 'پیوند (اختیاری)', kind: 'url', ltr: true },
  ],
  tabs: [
    { key: 'presentation', en: 'Presentation', fa: 'شیوهٔ نمایش', kind: 'select',
      options: Object.entries(TAB_PRESENTATIONS).map(([value, { name: [en, fa] }]) => ({ value, en, fa })) },
    { key: 'slide-settings', en: 'Slide settings', fa: 'تنظیمات اسلاید', kind: 'slide-settings' },
    { key: 'label', en: 'Group label (FA, optional)', fa: 'نام گروه (فارسی، اختیاری)', kind: 'text',
      hint: ['Assistive technology uses this name to identify the group.', 'فناوری کمکی گروه را با این نام معرفی می‌کند.'] },
    { key: 'labelEn', en: 'Group label (EN, optional)', fa: 'نام گروه (انگلیسی، اختیاری)', kind: 'text', ltr: true },
    { key: 'items', en: 'Tabs', fa: 'زبانه‌ها', kind: 'items' },
  ],
  testimonials: [
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'items', en: 'Testimonials', fa: 'نظرها', kind: 'items' },
  ],
  counters: [{ key: 'items', en: 'Counters', fa: 'شمارنده‌ها', kind: 'items' }],
  hotspots: [
    { key: 'src', en: 'Main image', fa: 'تصویر اصلی', kind: 'image' },
    { key: 'alt', en: 'Alternative text', fa: 'متن جایگزین', kind: 'text' },
    { key: 'items', en: 'Points', fa: 'نقاط', kind: 'items' },
  ],
  'filter-gallery': [
    { key: 'columns', en: 'Columns', fa: 'ستون‌ها', kind: 'select', options: ['2', '3', '4', '5'].map(value => ({ value, en: value, fa: value })) },
    { key: 'compact', en: 'Columns up to 620 px wide', fa: 'ستون‌ها تا عرض ۶۲۰ پیکسل گالری', kind: 'select', options: countOptions(galleryFields.compact.enum) },
    { key: 'narrow', en: 'Columns up to 310 px wide', fa: 'ستون‌ها تا عرض ۳۱۰ پیکسل گالری', kind: 'select', options: countOptions(galleryFields.narrow.enum) },
    { key: 'galleryGap', en: 'Photo gap (px)', fa: 'فاصلهٔ تصاویر (پیکسل)', kind: 'select', options: galleryFields.galleryGap.enum.map(value =>
      value === 'auto' ? { value, en: 'Automatic', fa: 'خودکار' } : { value, en: value, fa: value }) },
    { key: 'thumbnails', en: 'Viewer thumbnails', fa: 'تصاویر بندانگشتی در نمایشگر', kind: 'select', options: ON_OFF_OPTIONS },
    { key: 'swipe', en: 'Swipe navigation', fa: 'ورق زدن با کشیدن انگشت', kind: 'select', options: ON_OFF_OPTIONS },
    { key: 'shape', en: 'Frame', fa: 'قاب', kind: 'select', options: [{ value: 'landscape', en: 'Landscape', fa: 'افقی' }, { value: 'square', en: 'Square', fa: 'مربع' }, { value: 'portrait', en: 'Portrait', fa: 'عمودی' }] },
    { key: 'items', en: 'Photos', fa: 'تصاویر', kind: 'items' },
  ],
  'content-switch': [
    { key: 'templateId', en: 'First template', fa: 'قالب اول', kind: 'template' },
    { key: 'label', en: 'First label', fa: 'نام اول', kind: 'text' },
    { key: 'labelEn', en: 'First label (EN)', fa: 'نام اول (EN)', kind: 'text', ltr: true },
    { key: 'otherId', en: 'Second template', fa: 'قالب دوم', kind: 'template' },
    { key: 'other', en: 'Second label', fa: 'نام دوم', kind: 'text' },
    { key: 'otherEn', en: 'Second label (EN)', fa: 'نام دوم (EN)', kind: 'text', ltr: true },
  ],
  panel: [
    { key: 'templateId', en: 'Panel template', fa: 'قالب داخل پنل', kind: 'template' },
    { key: 'label', en: 'Open button', fa: 'متن دکمه', kind: 'text' },
    { key: 'labelEn', en: 'Open button (EN)', fa: 'متن دکمه (EN)', kind: 'text', ltr: true },
    { key: 'position', en: 'Position', fa: 'محل نمایش', kind: 'select', options: [{ value: 'center', en: 'Dialog', fa: 'وسط صفحه' }, { value: 'start', en: 'Start', fa: 'ابتدای سطر' }, { value: 'end', en: 'End', fa: 'انتهای سطر' }, { value: 'bottom', en: 'Bottom sheet', fa: 'پایین صفحه' }] },
    { key: 'size', en: 'Width', fa: 'عرض', kind: 'select', options: [{ value: 'compact', en: 'Compact', fa: 'کوچک' }, { value: 'medium', en: 'Medium', fa: 'متوسط' }, { value: 'wide', en: 'Wide', fa: 'عریض' }] },
  ],
  toc: [
    { key: 'title', en: 'Title', fa: 'عنوان', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'depth', en: 'Through level', fa: 'تا سطح تیتر', kind: 'select', options: ['2', '3', '4'].map(value => ({ value, en: 'H' + value, fa: 'H' + value })) },
  ],
  'reading-progress': [{ key: 'edge', en: 'Position', fa: 'جایگاه', kind: 'select', options: [{ value: 'top', en: 'Top', fa: 'بالا' }, { value: 'bottom', en: 'Bottom', fa: 'پایین' }, { value: 'inline', en: 'In place', fa: 'در محل بلوک' }] }],
  'share-tools': [{ key: 'label', en: 'Button', fa: 'متن دکمه', kind: 'text' }, { key: 'labelEn', en: 'Button (EN)', fa: 'متن دکمه (EN)', kind: 'text', ltr: true }],
  'back-top': [{ key: 'label', en: 'Button', fa: 'متن دکمه', kind: 'text' }, { key: 'labelEn', en: 'Button (EN)', fa: 'متن دکمه (EN)', kind: 'text', ltr: true }],
  gallery: [
    { key: 'columns', en: 'Columns', fa: 'ستون‌ها', kind: 'select', options: ['2', '3', '4', '5'].map((value) => ({ value, en: value, fa: value })) },
    { key: 'items', en: 'Pictures', fa: 'تصویرها', kind: 'items' },
  ],
  carousel: [{ key: 'items', en: 'Slides', fa: 'اسلایدها', kind: 'items' }],
  accordion: [
    { key: 'look', en: 'Look', fa: 'ظاهر', kind: 'select', options: [{ value: 'cards', en: 'Cards', fa: 'کارت‌ها' }, { value: 'lines', en: 'Lines', fa: 'خطی' }, { value: 'boxed', en: 'One box', fa: 'یک کادر' }] },
    { key: 'single', en: 'Open at a time', fa: 'باز شدن', kind: 'select', options: [{ value: '1', en: 'One at a time', fa: 'هر بار یکی' }, { value: '0', en: 'Any number', fa: 'چند تا با هم' }] },
    { key: 'first', en: 'First item', fa: 'مورد اول', kind: 'select', options: [{ value: '1', en: 'Open', fa: 'باز' }, { value: '0', en: 'Closed', fa: 'بسته' }] },
    { key: 'icon', en: 'Icon', fa: 'آیکن', kind: 'select', options: [{ value: 'chevron', en: 'Chevron', fa: 'فلش' }, { value: 'plus', en: 'Plus', fa: 'به‌علاوه' }] },
    { key: 'items', en: 'Items', fa: 'موارد', kind: 'items' },
  ],
  'flip-box': [
    { key: 'icon', en: 'Icon', fa: 'آیکن', kind: 'select', options: BOX_ICONS.map((name) => ({ value: name, en: name, fa: name })) },
    { key: 'title', en: 'Front title', fa: 'تیتر روی کارت', kind: 'text' },
    { key: 'text', en: 'Front text', fa: 'متن روی کارت', kind: 'area', rows: 2 },
    { key: 'backTitle', en: 'Back title', fa: 'تیتر پشت کارت', kind: 'text' },
    { key: 'backText', en: 'Back text', fa: 'متن پشت کارت', kind: 'area', rows: 3 },
    { key: 'label', en: 'Button', fa: 'دکمه', kind: 'text' },
    { key: 'href', en: 'Button link', fa: 'پیوند دکمه', kind: 'url', ltr: true },
    { key: 'direction', en: 'Turns', fa: 'جهت چرخش', kind: 'select', options: [{ value: 'horizontal', en: 'Sideways', fa: 'افقی' }, { value: 'vertical', en: 'Up and down', fa: 'عمودی' }] },
    { key: 'height', en: 'Height', fa: 'ارتفاع', kind: 'select', options: [{ value: 'sm', en: 'Short', fa: 'کوتاه' }, { value: 'md', en: 'Medium', fa: 'متوسط' }, { value: 'lg', en: 'Tall', fa: 'بلند' }] },
  ],
  'animated-headline': [
    { key: 'before', en: 'Text before', fa: 'متن پیش از کلمه‌ها', kind: 'text' },
    { key: 'words', en: 'Changing words (one per line)', fa: 'کلمه‌های متغیر (هر خط یکی)', kind: 'area', rows: 4 },
    { key: 'after', en: 'Text after', fa: 'متن پس از کلمه‌ها', kind: 'text' },
    { key: 'effect', en: 'Animation', fa: 'نوع حرکت', kind: 'select', options: [{ value: 'type', en: 'Typing', fa: 'تایپ' }, { value: 'slide', en: 'Slide up', fa: 'لغزش' }, { value: 'fade', en: 'Fade', fa: 'محو' }] },
    { key: 'level', en: 'Level', fa: 'سطح', kind: 'select', options: [{ value: 'h1', en: 'H1', fa: 'H1' }, { value: 'h2', en: 'H2', fa: 'H2' }, { value: 'h3', en: 'H3', fa: 'H3' }] },
  ],
  'before-after': [
    { key: 'before', en: 'Before picture', fa: 'تصویر قبل', kind: 'image' },
    { key: 'after', en: 'After picture', fa: 'تصویر بعد', kind: 'image' },
    { key: 'beforeLabel', en: 'Before label', fa: 'برچسب قبل', kind: 'text' },
    { key: 'afterLabel', en: 'After label', fa: 'برچسب بعد', kind: 'text' },
    { key: 'alt', en: 'What the pictures show', fa: 'توضیح تصویرها', kind: 'text' },
    { key: 'start', en: 'Handle starts at', fa: 'جای اولیهٔ دستگیره', kind: 'select', options: [{ value: '30', en: '30%', fa: '۳۰٪' }, { value: '50', en: 'Middle', fa: 'وسط' }, { value: '70', en: '70%', fa: '۷۰٪' }] },
  ],
  timeline: [{ key: 'items', en: 'Events', fa: 'رویدادها', kind: 'items' }],
  team: [
    { key: 'columns', en: 'Columns', fa: 'ستون‌ها', kind: 'select', options: [{ value: '2', en: '2', fa: '۲' }, { value: '3', en: '3', fa: '۳' }, { value: '4', en: '4', fa: '۴' }] },
    { key: 'items', en: 'Members', fa: 'اعضا', kind: 'items' },
  ],
  logos: [
    { key: 'title', en: 'Title above (optional)', fa: 'عنوان بالای نوار (اختیاری)', kind: 'text' },
    { key: 'speed', en: 'Speed', fa: 'سرعت', kind: 'select', options: [{ value: 'normal', en: 'Normal', fa: 'معمولی' }, { value: 'slow', en: 'Slow', fa: 'آرام' }, { value: 'fast', en: 'Fast', fa: 'سریع' }] },
    { key: 'items', en: 'Logos', fa: 'لوگوها', kind: 'items' },
  ],
  marquee: [
    { key: 'text', en: 'Words (one per line)', fa: 'کلمه‌ها (هر خط یکی)', kind: 'area', rows: 4 },
    { key: 'speed', en: 'Speed', fa: 'سرعت', kind: 'select', options: [{ value: 'normal', en: 'Normal', fa: 'معمولی' }, { value: 'slow', en: 'Slow', fa: 'آرام' }, { value: 'fast', en: 'Fast', fa: 'سریع' }] },
    { key: 'size', en: 'Size', fa: 'اندازه', kind: 'select', options: [{ value: 'sm', en: 'Small', fa: 'کوچک' }, { value: 'md', en: 'Medium', fa: 'متوسط' }, { value: 'lg', en: 'Large', fa: 'بزرگ' }] },
    { key: 'separator', en: 'Between words', fa: 'جداکننده', kind: 'select', options: [{ value: 'dot', en: 'Dot', fa: 'نقطه' }, { value: 'star', en: 'Star', fa: 'ستاره' }, { value: 'slash', en: 'Slash', fa: 'خط مورب' }] },
  ],
  steps: [
    { key: 'layout', en: 'Layout', fa: 'چیدمان', kind: 'select', options: [{ value: 'row', en: 'In a row', fa: 'افقی' }, { value: 'column', en: 'One under another', fa: 'عمودی' }] },
    { key: 'items', en: 'Steps', fa: 'مراحل', kind: 'items' },
  ],
  comparison: [
    { key: 'names', en: 'Column names (one per line, up to 4)', fa: 'نام ستون‌ها (هر خط یکی، تا ۴)', kind: 'area', rows: 4 },
    { key: 'highlight', en: 'Highlighted column', fa: 'ستون برجسته', kind: 'select', options: [{ value: '', en: 'None', fa: 'بدون' }, { value: '1', en: 'First', fa: 'اول' }, { value: '2', en: 'Second', fa: 'دوم' }, { value: '3', en: 'Third', fa: 'سوم' }, { value: '4', en: 'Fourth', fa: 'چهارم' }] },
    { key: 'items', en: 'Rows', fa: 'ردیف‌ها', kind: 'items' },
  ],
  'video-box': [
    { key: 'url', en: 'Video address (YouTube, Aparat …)', fa: 'نشانی ویدیو (یوتیوب، آپارات …)', kind: 'url', ltr: true },
    { key: 'cover', en: 'Cover picture', fa: 'تصویر کاور', kind: 'image' },
    { key: 'title', en: 'Title', fa: 'عنوان', kind: 'text' },
    { key: 'text', en: 'Text', fa: 'متن', kind: 'text' },
  ],
  alert: [
    { key: 'tone', en: 'Kind', fa: 'نوع', kind: 'select', options: [{ value: 'info', en: 'Information', fa: 'اطلاع' }, { value: 'success', en: 'Success', fa: 'موفقیت' }, { value: 'warning', en: 'Warning', fa: 'هشدار' }, { value: 'danger', en: 'Important', fa: 'مهم' }] },
    { key: 'title', en: 'Title', fa: 'عنوان', kind: 'text' },
    { key: 'text', en: 'Text', fa: 'متن', kind: 'area', rows: 3 },
    { key: 'label', en: 'Link text', fa: 'متن پیوند', kind: 'text' },
    { key: 'href', en: 'Link', fa: 'پیوند', kind: 'url', ltr: true },
  ],
  rating: [
    { key: 'value', en: 'Score', fa: 'امتیاز', kind: 'select', options: [{ value: '5', en: '5', fa: '5' }, { value: '4.5', en: '4.5', fa: '4.5' }, { value: '4', en: '4', fa: '4' }, { value: '3.5', en: '3.5', fa: '3.5' }, { value: '3', en: '3', fa: '3' }, { value: '2.5', en: '2.5', fa: '2.5' }, { value: '2', en: '2', fa: '2' }, { value: '1.5', en: '1.5', fa: '1.5' }, { value: '1', en: '1', fa: '1' }] },
    { key: 'count', en: 'Count (e.g. 120 reviews)', fa: 'تعداد (مثلاً ۱۲۰ نظر)', kind: 'text' },
    { key: 'label', en: 'Label', fa: 'برچسب', kind: 'text' },
  ],
  slides: [
    { key: 'height', en: 'Height', fa: 'ارتفاع', kind: 'select', options: [{ value: 'sm', en: 'Short', fa: 'کوتاه' }, { value: 'md', en: 'Medium', fa: 'متوسط' }, { value: 'lg', en: 'Tall', fa: 'بلند' }, { value: 'full', en: 'Full screen', fa: 'تمام‌صفحه' }] },
    { key: 'effect', en: 'Transition', fa: 'جلوهٔ گذار', kind: 'select', options: [{ value: 'slide', en: 'Slide', fa: 'کشویی' }, { value: 'fade', en: 'Fade', fa: 'محو' }, { value: 'zoom', en: 'Fade with slow zoom', fa: 'محو با زوم آرام' }] },
    { key: 'autoplay', en: 'Autoplay', fa: 'پخش خودکار', kind: 'select', options: [{ value: '0', en: 'Off', fa: 'خاموش' }, { value: '4', en: 'Every 4 s', fa: 'هر ۴ ثانیه' }, { value: '6', en: 'Every 6 s', fa: 'هر ۶ ثانیه' }, { value: '8', en: 'Every 8 s', fa: 'هر ۸ ثانیه' }, { value: '10', en: 'Every 10 s', fa: 'هر ۱۰ ثانیه' }] },
    { key: 'overlay', en: 'Shade over the picture', fa: 'سایهٔ روی تصویر', kind: 'select', options: [{ value: 'none', en: 'None', fa: 'بدون' }, { value: 'soft', en: 'Soft', fa: 'ملایم' }, { value: 'strong', en: 'Strong', fa: 'پررنگ' }, { value: 'brand', en: 'Brand colour', fa: 'رنگ برند' }] },
    { key: 'align', en: 'Text position', fa: 'جای متن', kind: 'select', options: [{ value: 'start', en: 'Start', fa: 'ابتدا' }, { value: 'center', en: 'Centre', fa: 'وسط' }, { value: 'end', en: 'End', fa: 'انتها' }] },
    { key: 'items', en: 'Slides', fa: 'اسلایدها', kind: 'items' },
  ],
  pricing: [
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'items', en: 'Plans', fa: 'پلن‌ها', kind: 'items' },
  ],
  countdown: [
    { key: 'until', en: 'Date, time and timezone', fa: 'تاریخ، ساعت و منطقهٔ زمانی', kind: 'datetime', ltr: true },
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'expiry', en: 'When the countdown ends', fa: 'پس از پایان شمارش', kind: 'select', options: [
      { value: 'message', en: 'Show message', fa: 'نمایش پیام' },
      { value: 'button', en: 'Show message and button', fa: 'نمایش پیام و دکمه' },
      { value: 'hide', en: 'Hide block', fa: 'مخفی کردن بلوک' },
    ] },
    { key: 'done', en: 'Text when it is over (FA)', fa: 'متن پس از پایان (فا)', kind: 'text' },
    { key: 'doneEn', en: 'Text when it is over (EN)', fa: 'متن پس از پایان (EN)', kind: 'text', ltr: true },
    { key: 'label', en: 'Button text (FA)', fa: 'متن دکمه (فا)', kind: 'text' },
    { key: 'labelEn', en: 'Button text (EN)', fa: 'متن دکمه (EN)', kind: 'text', ltr: true },
    { key: 'href', en: 'Button URL', fa: 'نشانی دکمه', kind: 'url', ltr: true,
      hint: ['The button needs both text and a URL.', 'برای نمایش دکمه، متن و نشانی آن را وارد کنید.'] },
  ],
  social: [{ key: 'items', en: 'Links', fa: 'پیوندها', kind: 'items' }],
  progress: [{ key: 'items', en: 'Bars', fa: 'نوارها', kind: 'items' }],
  heading: [
    { key: 'level', en: 'Level', fa: 'سطح', kind: 'select', options: [{ value: 'h1', en: 'H1', fa: 'H1' }, { value: 'h2', en: 'H2', fa: 'H2' }, { value: 'h3', en: 'H3', fa: 'H3' }, { value: 'h4', en: 'H4', fa: 'H4' }, { value: 'p', en: 'Paragraph', fa: 'پاراگراف' }] },
    { key: 'text', en: 'Text (FA)', fa: 'متن (فا)', kind: 'text' },
    { key: 'textEn', en: 'Text (EN)', fa: 'متن (EN)', kind: 'text', ltr: true },
  ],
  text: [
    { key: 'html', en: 'HTML (FA)', fa: 'HTML (فا)', kind: 'rich', rows: 8 },
    { key: 'htmlEn', en: 'HTML (EN)', fa: 'HTML (EN)', kind: 'rich', rows: 8, ltr: true },
  ],
  image: [
    { key: 'src', en: 'Image', fa: 'تصویر', kind: 'image' },
    { key: 'alt', en: 'Alt text', fa: 'متن جایگزین', kind: 'text' },
    { key: 'href', en: 'Link', fa: 'پیوند', kind: 'url', ltr: true },
    { key: 'label', en: 'Link text (FA)', fa: 'متن دکمه (فا)', kind: 'text' },
    { key: 'labelEn', en: 'Link text (EN)', fa: 'متن دکمه (EN)', kind: 'text', ltr: true },
  ],
  button: [
    { key: 'label', en: 'Label (FA)', fa: 'متن (فا)', kind: 'text' },
    { key: 'labelEn', en: 'Label (EN)', fa: 'متن (EN)', kind: 'text', ltr: true },
    { key: 'href', en: 'URL', fa: 'نشانی', kind: 'url', ltr: true },
    { key: 'variant', en: 'Variant', fa: 'ظاهر', kind: 'select', options: [{ value: 'primary', en: 'Primary', fa: 'اصلی' }, { value: 'ghost', en: 'Ghost', fa: 'ساده' }, { value: 'link', en: 'Text link', fa: 'پیوند متنی' }] },
    { key: 'secondaryLabel', en: 'Second label (FA)', fa: 'دکمه دوم (فا)', kind: 'text' },
    { key: 'secondaryLabelEn', en: 'Second label (EN)', fa: 'دکمه دوم (EN)', kind: 'text', ltr: true },
    { key: 'secondaryHref', en: 'Second URL', fa: 'نشانی دوم', kind: 'url', ltr: true },
  ],
  divider: [],
  spacer: [],
  video: [
    { key: 'url', en: 'Video URL', fa: 'نشانی ویدیو', kind: 'url', ltr: true, hint: ['YouTube, Aparat and Vimeo links are converted to their player automatically.', 'لینک یوتیوب، آپارات و ویمئو خودکار به پخش‌کننده تبدیل می‌شود.'] },
    { key: 'title', en: 'Title', fa: 'عنوان', kind: 'text' },
  ],
  stats: [{ key: 'items', en: 'Items', fa: 'موارد', kind: 'items' }],
  list: [
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'items', en: 'Cards', fa: 'کارت‌ها', kind: 'items' },
  ],
  faq: [
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'items', en: 'Questions', fa: 'پرسش‌ها', kind: 'items' },
  ],
  html: [
    { key: 'advanced', en: 'Advanced mode — allow JavaScript (site admins only)', fa: 'حالت پیشرفته — اجازه جاوااسکریپت (فقط مدیر کل سایت)', kind: 'toggle' },
    { key: 'html', en: 'HTML', fa: 'HTML', kind: 'rich', rows: 8, ltr: true },
    { key: 'css', en: 'CSS', fa: 'CSS', kind: 'rich', rows: 6, ltr: true },
    { key: 'js', en: 'JavaScript (advanced mode only)', fa: 'جاوااسکریپت (فقط حالت پیشرفته)', kind: 'rich', rows: 6, ltr: true },
  ],
  template: [{ key: 'templateId', en: 'Template', fa: 'قالب', kind: 'template', hint: ['Edits to the saved template appear everywhere it is used.', 'تغییر قالب ذخیره‌شده در همه جاهایی که استفاده شده اعمال می‌شود.'] }],
  hero: [
    { key: 'eyebrow', en: 'Eyebrow (FA)', fa: 'بالاتیتر (فا)', kind: 'text' },
    { key: 'eyebrowEn', en: 'Eyebrow (EN)', fa: 'بالاتیتر (EN)', kind: 'text', ltr: true },
    { key: 'title', en: 'Title (FA)', fa: 'تیتر (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'تیتر (EN)', kind: 'text', ltr: true },
    { key: 'text', en: 'Text (FA)', fa: 'متن (فا)', kind: 'area', rows: 3 },
    { key: 'textEn', en: 'Text (EN)', fa: 'متن (EN)', kind: 'area', rows: 3, ltr: true },
    { key: 'src', en: 'Image', fa: 'تصویر', kind: 'image' },
    { key: 'alt', en: 'Image alt text', fa: 'متن جایگزین تصویر', kind: 'text' },
    { key: 'label', en: 'Primary button (FA)', fa: 'دکمه اصلی (فا)', kind: 'text' },
    { key: 'labelEn', en: 'Primary button (EN)', fa: 'دکمه اصلی (EN)', kind: 'text', ltr: true },
    { key: 'href', en: 'Primary URL', fa: 'نشانی دکمه', kind: 'url', ltr: true },
    { key: 'secondaryLabel', en: 'Second button (FA)', fa: 'دکمه دوم (فا)', kind: 'text' },
    { key: 'secondaryLabelEn', en: 'Second button (EN)', fa: 'دکمه دوم (EN)', kind: 'text', ltr: true },
    { key: 'secondaryHref', en: 'Second URL', fa: 'نشانی دوم', kind: 'url', ltr: true },
  ],
  cta: [
    { key: 'title', en: 'Title (FA)', fa: 'تیتر (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'تیتر (EN)', kind: 'text', ltr: true },
    { key: 'text', en: 'Text (FA)', fa: 'متن (فا)', kind: 'area', rows: 3 },
    { key: 'textEn', en: 'Text (EN)', fa: 'متن (EN)', kind: 'area', rows: 3, ltr: true },
    { key: 'label', en: 'Button (FA)', fa: 'دکمه (فا)', kind: 'text' },
    { key: 'labelEn', en: 'Button (EN)', fa: 'دکمه (EN)', kind: 'text', ltr: true },
    { key: 'href', en: 'Button URL', fa: 'نشانی دکمه', kind: 'url', ltr: true },
  ],
  plans: [
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'limit', en: 'Max plans', fa: 'حداکثر پلن', kind: 'select', options: limitOptions },
  ],
  posts: [
    { key: 'relationship', en: 'Related articles', fa: 'ارتباط مقاله‌ها', kind: 'select', options: [
      { value: 'none', en: 'No restriction', fa: 'بدون محدودیت' },
      { value: 'product', en: 'Mentioning this product', fa: 'دارای پیوند به این محصول' },
      { value: 'shared', en: 'Linked items in common', fa: 'پیوند مشترک با این مقاله' },
    ], hint: ['Use on a product or article page. Without a matching public link, the list stays empty.',
      'در صفحهٔ محصول یا مقاله استفاده کنید. اگر پیوند عمومی مرتبطی وجود نداشته باشد، فهرست خالی می‌ماند.'] },
    { key: 'tags', en: 'Article tags', fa: 'برچسب‌های مقاله', kind: 'journal-tags' },
    { key: 'authors', en: 'Authors', fa: 'نویسندگان', kind: 'journal-authors' },
    { key: 'facetMode', en: 'Category matching', fa: 'روش تطبیق دسته‌ها', kind: 'select', options: [
      { value: 'primary', en: 'Primary category only', fa: 'فقط دستهٔ اصلی' },
      { value: 'assigned', en: 'One category, including secondary', fa: 'انتخاب یک دستهٔ اصلی یا فرعی' },
      { value: 'any', en: 'Any selected category', fa: 'حداقل یکی از دسته‌های انتخابی' },
      { value: 'all', en: 'All selected categories', fa: 'همهٔ دسته‌های انتخابی' },
    ], hint: ['Enable category filtering in this list. Visitors can choose up to five categories in multi-select modes.',
      'فیلتر دسته‌بندی را در همین فهرست فعال کنید. در حالت چندانتخابی، بازدیدکننده می‌تواند تا پنج دسته را انتخاب کند.'] },
    { key: 'sort', en: 'Order', fa: 'ترتیب', kind: 'select', options: [{ value: 'latest', en: 'Latest', fa: 'تازه‌ترین' }, { value: 'oldest', en: 'Oldest', fa: 'قدیمی‌ترین' }, { value: 'popular', en: 'Most viewed', fa: 'پربازدیدترین' }, { value: 'title', en: 'Title', fa: 'عنوان' }] },
    ...gridFields,
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'category', en: 'Category', fa: 'دسته‌بندی', kind: 'post-category', hint: ['“This section / post” follows the section or article the block is shown on.', '«همین بخش / همین پست» مطابق بخش یا مقاله‌ای که بلوک در آن نمایش داده می‌شود عمل می‌کند.'] },
    { key: 'limit', en: 'Max posts', fa: 'حداکثر مطلب', kind: 'select', options: feedLimits },
  ],
  products: [
    { key: 'relationship', en: 'Related products', fa: 'ارتباط محصولات', kind: 'select', options: [
      { value: 'none', en: 'No restriction', fa: 'بدون محدودیت' },
      { value: 'article', en: 'Linked from this article', fa: 'محصولات پیوندشده در این مقاله' },
    ], hint: ['Uses the public product links of the current article. Without links the list stays empty.',
      'از پیوندهای عمومی محصول در مقالهٔ جاری استفاده می‌کند. بدون پیوند، فهرست خالی می‌ماند.'] },
    { key: 'sort', en: 'Order', fa: 'ترتیب', kind: 'select', options: [{ value: 'default', en: 'Store order', fa: 'ترتیب فروشگاه' }, { value: 'newest', en: 'Newest', fa: 'جدیدترین' }, { value: 'title', en: 'Name', fa: 'نام محصول' }] },
    ...gridFields,
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'category', en: 'Category', fa: 'دسته‌بندی', kind: 'product-category' },
    { key: 'kind', en: 'Product kind', fa: 'نوع محصول', kind: 'select', options: [{ value: '', en: 'All products', fa: 'همه' }, { value: 'VIRTUAL', en: 'Digital only', fa: 'فقط مجازی' }, { value: 'PHYSICAL', en: 'Physical only', fa: 'فقط فیزیکی' }] },
    { key: 'limit', en: 'Max products', fa: 'حداکثر محصول', kind: 'select', options: feedLimits },
  ],
  network: [
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'text', en: 'Text (FA)', fa: 'متن (فا)', kind: 'area', rows: 3 },
    { key: 'textEn', en: 'Text (EN)', fa: 'متن (EN)', kind: 'area', rows: 3, ltr: true },
  ],
  form: [
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'slug', en: 'Form', fa: 'فرم', kind: 'text' },
  ],
  media: [
    { key: 'source', en: 'Feed', fa: 'فهرست', kind: 'select', options: [
      { value: 'software-new', en: 'Software · new', fa: 'نرم‌افزار · تازه‌ها' },
      { value: 'software-top', en: 'Software · popular', fa: 'نرم‌افزار · محبوب‌ها' },
      { value: 'music-new', en: 'Music · new songs', fa: 'موزیک · جدیدترین آهنگ‌ها' },
      { value: 'music-top', en: 'Music · top chart', fa: 'موزیک · پربازدیدترین‌ها' },
      { value: 'music-albums', en: 'Music · albums', fa: 'موزیک · آلبوم‌ها' },
      { value: 'cinema-movies', en: 'Cinema · new movies', fa: 'سینما · فیلم‌های جدید' },
      { value: 'cinema-series', en: 'Cinema · new series', fa: 'سینما · سریال‌های جدید' },
      { value: 'cinema-top', en: 'Cinema · top IMDb', fa: 'سینما · برترین IMDb' },
      { value: 'cinema-dubbed', en: 'Cinema · Persian dub', fa: 'سینما · دوبله فارسی' },
      { value: 'cinema-vip', en: 'Cinema · VIP only', fa: 'سینما · ویژه VIP' },
      { value: 'games-new', en: 'Games · latest', fa: 'بازی · تازه‌ها' },
      { value: 'games-top', en: 'Games · top rated', fa: 'بازی · برترین‌ها' },
    ] },
    { key: 'relation', en: 'Related media', fa: 'آثار مرتبط', kind: 'select' },
    feedEntriesField,
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'limit', en: 'Max items', fa: 'حداکثر مورد', kind: 'select', options: [{ value: '4', en: '4 items', fa: '۴ مورد' }, { value: '6', en: '6 items', fa: '۶ مورد' }, { value: '8', en: '8 items', fa: '۸ مورد' }, { value: '10', en: '10 items', fa: '۱۰ مورد' }, { value: '12', en: '12 items', fa: '۱۲ مورد' }, { value: '16', en: '16 items', fa: '۱۶ مورد' }] },
    { ...loopPresentationField, options: [{ value: 'native', en: 'Native cards', fa: 'کارت‌های اصلی' }, ...loopPresentationOptions] },
  ],
  'vip-cta': [
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text', hint: ['Empty = default copy. Hidden automatically when the VIP module is off.', 'خالی = متن پیش‌فرض. اگر ماژول VIP خاموش باشد خودکار پنهان می‌شود.'] },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'text', en: 'Text (FA)', fa: 'متن (فا)', kind: 'area', rows: 2 },
    { key: 'textEn', en: 'Text (EN)', fa: 'متن (EN)', kind: 'area', rows: 2, ltr: true },
    { key: 'label', en: 'Button (FA)', fa: 'دکمه (فا)', kind: 'text' },
    { key: 'labelEn', en: 'Button (EN)', fa: 'دکمه (EN)', kind: 'text', ltr: true },
  ],
}

const ITEM_KEYS: Record<string, Field[]> = {
  tabs: [
    { key: 'title', en: 'Tab (FA)', fa: 'تب (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Tab (EN)', fa: 'تب (EN)', kind: 'text', ltr: true },
    { key: 'text', en: 'Text (FA)', fa: 'متن (فا)', kind: 'area', rows: 3 },
    { key: 'textEn', en: 'Text (EN)', fa: 'متن (EN)', kind: 'area', rows: 3, ltr: true },
  ],
  testimonials: [
    { key: 'quote', en: 'Quote (FA)', fa: 'متن نظر (فا)', kind: 'area', rows: 3 },
    { key: 'quoteEn', en: 'Quote (EN)', fa: 'متن نظر (EN)', kind: 'area', rows: 3, ltr: true },
    { key: 'name', en: 'Name', fa: 'نام', kind: 'text' },
    { key: 'role', en: 'Role (FA)', fa: 'سمت (فا)', kind: 'text' },
    { key: 'roleEn', en: 'Role (EN)', fa: 'سمت (EN)', kind: 'text', ltr: true },
    { key: 'avatar', en: 'Picture address (optional)', fa: 'نشانی عکس (اختیاری)', kind: 'text', ltr: true },
  ],
  counters: [
    { key: 'value', en: 'Number', fa: 'عدد', kind: 'text', ltr: true },
    { key: 'suffix', en: 'Suffix (+, %, k)', fa: 'پسوند (+، ٪، k)', kind: 'text' },
    { key: 'label', en: 'Label (FA)', fa: 'برچسب (فا)', kind: 'text' },
    { key: 'labelEn', en: 'Label (EN)', fa: 'برچسب (EN)', kind: 'text', ltr: true },
  ],
  'filter-gallery': [
    { key: 'src', en: 'Picture address', fa: 'نشانی تصویر', kind: 'text', ltr: true },
    { key: 'alt', en: 'Alternative text', fa: 'متن جایگزین', kind: 'text' },
    { key: 'title', en: 'Caption', fa: 'زیرنویس', kind: 'text' },
    { key: 'titleEn', en: 'Caption (EN)', fa: 'زیرنویس (EN)', kind: 'text', ltr: true },
    { key: 'group', en: 'Filter', fa: 'گروه فیلتر', kind: 'text' },
    { key: 'groupEn', en: 'Filter (EN)', fa: 'گروه فیلتر (EN)', kind: 'text', ltr: true },
  ],
  gallery: [
    { key: 'src', en: 'Picture address', fa: 'نشانی تصویر', kind: 'text', ltr: true },
    { key: 'alt', en: 'Alternative text', fa: 'متن جایگزین', kind: 'text' },
  ],
  accordion: [
    { key: 'title', en: 'Title', fa: 'عنوان', kind: 'text' },
    { key: 'text', en: 'Text', fa: 'متن', kind: 'area', rows: 4 },
  ],
  timeline: [
    { key: 'date', en: 'Date or label', fa: 'تاریخ یا برچسب', kind: 'text' },
    { key: 'title', en: 'Title', fa: 'عنوان', kind: 'text' },
    { key: 'text', en: 'Text', fa: 'متن', kind: 'area', rows: 2 },
  ],
  team: [
    { key: 'photo', en: 'Photo address', fa: 'نشانی عکس', kind: 'text', ltr: true },
    { key: 'name', en: 'Name', fa: 'نام', kind: 'text' },
    { key: 'role', en: 'Role', fa: 'نقش', kind: 'text' },
    { key: 'text', en: 'About', fa: 'دربارهٔ او', kind: 'area', rows: 2 },
    { key: 'href', en: 'Profile link', fa: 'پیوند پروفایل', kind: 'text', ltr: true },
  ],
  logos: [
    { key: 'src', en: 'Logo address', fa: 'نشانی لوگو', kind: 'text', ltr: true },
    { key: 'alt', en: 'Brand name', fa: 'نام برند', kind: 'text' },
    { key: 'href', en: 'Link (optional)', fa: 'پیوند (اختیاری)', kind: 'text', ltr: true },
  ],
  steps: [
    { key: 'title', en: 'Title', fa: 'عنوان', kind: 'text' },
    { key: 'text', en: 'Text', fa: 'متن', kind: 'area', rows: 2 },
  ],
  comparison: [
    { key: 'feature', en: 'Feature', fa: 'ویژگی', kind: 'text' },
    { key: 'v1', en: 'Column 1 (yes, no or text)', fa: 'ستون ۱ (yes، no یا متن)', kind: 'text' },
    { key: 'v2', en: 'Column 2', fa: 'ستون ۲', kind: 'text' },
    { key: 'v3', en: 'Column 3', fa: 'ستون ۳', kind: 'text' },
    { key: 'v4', en: 'Column 4', fa: 'ستون ۴', kind: 'text' },
  ],
  slides: [
    { key: 'src', en: 'Background picture address', fa: 'نشانی تصویر پس‌زمینه', kind: 'text', ltr: true },
    { key: 'eyebrow', en: 'Eyebrow', fa: 'روتیتر', kind: 'text' },
    { key: 'title', en: 'Title', fa: 'تیتر', kind: 'text' },
    { key: 'text', en: 'Text', fa: 'متن', kind: 'area', rows: 2 },
    { key: 'label', en: 'Button', fa: 'دکمه', kind: 'text' },
    { key: 'href', en: 'Button link', fa: 'پیوند دکمه', kind: 'text', ltr: true },
    { key: 'label2', en: 'Second button', fa: 'دکمهٔ دوم', kind: 'text' },
    { key: 'href2', en: 'Second button link', fa: 'پیوند دکمهٔ دوم', kind: 'text', ltr: true },
  ],
  carousel: [
    { key: 'src', en: 'Picture address', fa: 'نشانی تصویر', kind: 'text', ltr: true },
    { key: 'alt', en: 'Alternative text', fa: 'متن جایگزین', kind: 'text' },
    { key: 'title', en: 'Caption (FA)', fa: 'زیرنویس (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Caption (EN)', fa: 'زیرنویس (EN)', kind: 'text', ltr: true },
    { key: 'href', en: 'Link (optional)', fa: 'پیوند (اختیاری)', kind: 'text', ltr: true },
  ],
  pricing: [
    { key: 'title', en: 'Plan (FA)', fa: 'نام پلن (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Plan (EN)', fa: 'نام پلن (EN)', kind: 'text', ltr: true },
    { key: 'price', en: 'Price (FA)', fa: 'قیمت (فا)', kind: 'text' },
    { key: 'priceEn', en: 'Price (EN)', fa: 'قیمت (EN)', kind: 'text', ltr: true },
    { key: 'period', en: 'Period (FA)', fa: 'دوره (فا)', kind: 'text' },
    { key: 'periodEn', en: 'Period (EN)', fa: 'دوره (EN)', kind: 'text', ltr: true },
    { key: 'features', en: 'Features (one per line) (FA)', fa: 'ویژگی‌ها (هر خط یکی) (فا)', kind: 'area', rows: 4 },
    { key: 'featuresEn', en: 'Features (one per line) (EN)', fa: 'ویژگی‌ها (هر خط یکی) (EN)', kind: 'area', rows: 4, ltr: true },
    { key: 'label', en: 'Button (FA)', fa: 'دکمه (فا)', kind: 'text' },
    { key: 'labelEn', en: 'Button (EN)', fa: 'دکمه (EN)', kind: 'text', ltr: true },
    { key: 'href', en: 'Button link', fa: 'پیوند دکمه', kind: 'text', ltr: true },
    { key: 'featured', en: 'Highlight (write 1)', fa: 'برجسته (۱ بنویسید)', kind: 'text', ltr: true },
  ],
  social: [
    { key: 'network', en: 'Network (telegram, instagram, x, youtube, aparat, linkedin, whatsapp, github, email, website)', fa: 'شبکه (telegram، instagram، x، youtube، aparat، linkedin، whatsapp، github، email، website)', kind: 'text', ltr: true },
    { key: 'href', en: 'Address', fa: 'نشانی', kind: 'text', ltr: true },
  ],
  progress: [
    { key: 'label', en: 'Label (FA)', fa: 'برچسب (فا)', kind: 'text' },
    { key: 'labelEn', en: 'Label (EN)', fa: 'برچسب (EN)', kind: 'text', ltr: true },
    { key: 'value', en: 'Percent (0–100)', fa: 'درصد (۰ تا ۱۰۰)', kind: 'text', ltr: true },
  ],
  stats: [{ key: 'value', en: 'Value', fa: 'مقدار', kind: 'text' }, { key: 'label', en: 'Label (FA)', fa: 'برچسب (فا)', kind: 'text' }, { key: 'labelEn', en: 'Label (EN)', fa: 'برچسب (EN)', kind: 'text', ltr: true }],
  list: [
    { key: 'icon', en: 'Icon / emoji', fa: 'آیکون / ایموجی', kind: 'text', ltr: true },
    { key: 'title', en: 'Title (FA)', fa: 'عنوان (فا)', kind: 'text' },
    { key: 'titleEn', en: 'Title (EN)', fa: 'عنوان (EN)', kind: 'text', ltr: true },
    { key: 'text', en: 'Text (FA)', fa: 'متن (فا)', kind: 'area', rows: 2 },
    { key: 'textEn', en: 'Text (EN)', fa: 'متن (EN)', kind: 'area', rows: 2, ltr: true },
    { key: 'href', en: 'Read more link (optional)', fa: 'پیوند بیشتر بخوانید (اختیاری)', kind: 'text', ltr: true },
  ],
  faq: [
    { key: 'q', en: 'Question (FA)', fa: 'پرسش (فا)', kind: 'text' },
    { key: 'qEn', en: 'Question (EN)', fa: 'پرسش (EN)', kind: 'text', ltr: true },
    { key: 'a', en: 'Answer (FA)', fa: 'پاسخ (فا)', kind: 'area', rows: 2 },
    { key: 'aEn', en: 'Answer (EN)', fa: 'پاسخ (EN)', kind: 'area', rows: 2, ltr: true },
  ],
}

type L = (en: string, fa: string) => string

function Row({ label, children, ltr }: { label: string; children: React.ReactNode; ltr?: boolean }) {
  return <label className="bld-field"><span>{label}</span><div dir={ltr ? 'ltr' : undefined}>{children}</div></label>
}

function MediaSourceField({ field, value, L, onChange }: { field: Field; value: string; L: L; onChange: (value: string) => void }) {
  const hintId = useId()
  const label = L(field.en, field.fa)
  return <Row label={label} ltr>
    <select className="select" value={value} aria-label={label} aria-describedby={hintId}
      onChange={event => onChange(event.currentTarget.value)}>
      {field.options?.map(option => <option key={option.value} value={option.value} data-vip={option.value === 'cinema-vip' ? '' : undefined}>{L(option.en, option.fa)}</option>)}
    </select>
    <small className="muted text-sm" id={hintId} dir="auto">{L(
      'Changing the feed clears the selected items and relationship filter.',
      'با تغییر فهرست، انتخاب آثار و شرط ارتباط پاک می‌شوند.',
    )}</small>
  </Row>
}

const MEDIA_RELATION_LABELS: Record<MediaRelation, [string, string]> = {
  artist: ['Same primary artist', 'همان هنرمند اصلی'],
  album: ['Same album', 'همان آلبوم'],
  credit: ['Artist in track credits', 'هنرمند در عوامل قطعه'],
  director: ['Shared director', 'کارگردان مشترک'],
  actor: ['Shared cast member', 'بازیگر مشترک'],
  producer: ['Shared producer', 'تهیه‌کنندهٔ مشترک'],
  format: ['Same format', 'همان قالب سینمایی'],
  studio: ['Same developer studio', 'همان استودیوی سازنده'],
  publisher: ['Same publisher', 'همان ناشر'],
  category: ['Same category', 'همان دسته‌بندی'],
}

function mediaRelationHint(source: string, L: L) {
  if (source.startsWith('cinema-')) return L(
    'On celebrity profiles, role filters find films or series credited to that person. On film and series pages, they match shared credits and omit the current title.',
    'در پروفایل چهره، فیلتر نقش آثار همان شخص را پیدا می‌کند. در صفحهٔ فیلم یا سریال، آثار با عوامل مشترک نمایش داده می‌شوند و اثر فعلی حذف می‌شود.',
  )
  if (source === 'music-albums') return L(
    'Use the primary artist of the current track or album, or the artist linked to the celebrity profile.',
    'آلبوم‌های هنرمند اصلیِ قطعه یا آلبوم فعلی، یا آلبوم‌های هنرمندِ پیوندخورده به پروفایل چهره نمایش داده می‌شوند.',
  )
  if (source.startsWith('music-')) return L(
    'On celebrity profiles, choose primary tracks or tracks listing the artist in the credits. On track and album pages, the rules use the current artist or album.',
    'در پروفایل چهره، قطعه‌های اصلی هنرمند یا قطعه‌هایی را بیاورید که نام او در عواملشان است. در صفحهٔ قطعه و آلبوم، فیلترها بر اساس هنرمند یا آلبوم فعلی عمل می‌کنند.',
  )
  return L(
    'On studio profiles and review archives, choose games or software by this developer or publisher. Detail pages exclude the current item.',
    'در پروفایل و دیدگاه‌های سازنده، بازی‌ها یا نرم‌افزارهای همین سازنده یا ناشر را انتخاب کنید. در صفحهٔ هر اثر، خود آن اثر در فهرست نمی‌آید.',
  )
}

function MediaRelationField({ field, source, surface, value, L, onChange }: { field: Field; source: string; surface?: string; value?: string; L: L; onChange: (value: string) => void }) {
  const hintId = useId()
  const label = L(field.en, field.fa)
  const relations = mediaRelationsFor(source, surface)
  const saved = value || 'all'
  if (!relations.length && saved === 'all') return null
  const unavailable = saved !== 'all' && !relations.some(relation => relation === saved)
  return <Row label={label}>
    <select className="select" value={unavailable ? '@missing' : saved} aria-label={label} aria-describedby={hintId} data-media-relation=""
      onChange={event => onChange(event.currentTarget.value)}>
      <option value="all">{L('No relationship filter', 'بدون شرط ارتباط')}</option>
      {unavailable && <option value="@missing" disabled>{L('Saved relationship unavailable', 'شرط ارتباط ذخیره‌شده در دسترس نیست')}</option>}
      {relations.map(relation => <option key={relation} value={relation}>{L(...MEDIA_RELATION_LABELS[relation])}</option>)}
    </select>
    <small className="muted text-sm" id={hintId} dir="auto">{unavailable
      ? L('This rule cannot run on this page. Pick another rule or remove the filter.', 'این شرط در این صفحه اجرا نمی‌شود. شرط دیگری انتخاب کنید یا فیلتر را بردارید.')
      : mediaRelationHint(source, L)}</small>
  </Row>
}

function PanelChoice({ field, value, change, L }: {
  field: string; value: string; change: (value: string) => void; L: L
}) {
  if (field === 'featured') return <label className="bld-item-row">
    <span>{L('Highlight this plan', 'برجسته کردن این طرح')}</span>
    <select className="select" value={value === '1' ? '1' : ''} onChange={event => change(event.target.value)}>
      <option value="">{L('Standard', 'عادی')}</option>
      <option value="1">{L('Highlighted', 'برجسته')}</option>
    </select>
  </label>
  return <label className="bld-item-row">
    <span>{L('Network', 'شبکه')}</span>
    <select className="select" value={value || 'website'} onChange={event => change(event.target.value)}>
      {SOCIAL_NETWORKS.map(network => <option key={network} value={network}>{network === 'email'
        ? L('Email', 'ایمیل') : network === 'website' ? L('Website', 'وب‌سایت') : network}</option>)}
    </select>
  </label>
}

function galleryImageTitle(item: Record<string, string>, L: L) {
  const title = typeof item.title === 'string' && item.title.trim()
  const english = typeof item.titleEn === 'string' && item.titleEn.trim()
  return L(english || title || 'Gallery image', title || english || 'تصویر گالری')
}

function parseInspectorRows(value: string): Record<string, string>[] | null {
  try {
    const rows: unknown = JSON.parse(value || '[]')
    if (!Array.isArray(rows)) return null
    return rows.map(row => row && typeof row === 'object' && !Array.isArray(row) ? row : {})
  } catch {
    return null
  }
}

function ItemsField({ panel, value, onBusy, onChange, widgetType, image, pageId, sections, presentation, masked, L }: { panel?: boolean; sections: BuilderDoc['sections']; masked?: boolean; image?: string; pageId: string; presentation?: string; onBusy: (busy: boolean) => void; value: string; onChange: (next: string, history?: boolean) => void; widgetType: WidgetType; L: L }) {
  const initialGroup = useId()
  const [tooLong, setTooLong] = useState(false)
  const parsed = parseInspectorRows(value)
  const items = parsed ?? []
  const tabs = widgetType === 'tabs'
  const listing = useTabListing(tabs && items.length ? pageId : null)
  const mode = tabPresentation(presentation)
  const names = TAB_PRESENTATIONS[mode]
  const keys = ITEM_KEYS[widgetType] || ITEM_KEYS.list
  const emit = (next: Record<string, string>[], history = true) => {
    const serialized = JSON.stringify(next)
    if (serialized.length > BUILDER_ITEMS_LIMIT || next.some(row => Object.values(row).some(text => typeof text === 'string' && text.length > BUILDER_ITEM_TEXT_LIMIT))) {
      setTooLong(true)
      return
    }
    if (tooLong) setTooLong(false)
    onChange(serialized, history)
  }
  if (!parsed) {
    return <div className="bld-field is-error">
      <label htmlFor={initialGroup}>{L('Items (JSON array)', 'موارد (آرایه JSON)')}</label>
      <textarea id={initialGroup} aria-invalid="true" aria-describedby={initialGroup + '-error'} className="textarea bld-json" dir="ltr" rows={6} value={value} onChange={(event) => onChange(event.target.value)} />
      <small id={initialGroup + '-error'}>{L('Invalid JSON. Fix the list or reset it.', 'فهرست JSON نامعتبر است. آن را اصلاح یا بازنشانی کنید.')}</small>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => emit([{}])}>{L('Reset', 'بازنشانی')}</button>
    </div>
  }
  if (widgetType === 'hotspots') return <HotspotField items={items} image={image} L={L}
    onChange={(next, history) => onChange(JSON.stringify(next), history)} />
  const initial = Math.max(0, items.findIndex(item => item.initial === '1'))
  const limit = widgetItemLimit(widgetType)
  const full = limit !== undefined && items.length >= limit
  const layouts = tabs ? items.map(tabCanvas) : []
  const setPhoto = (index: number, key: 'photoFocus' | 'maskUse', option: string) => emit(items.map((item, row) => {
    if (row !== index) return item
    const next = { ...item }
    if (option) next[key] = option
    else delete next[key]
    return next
  }), true)
  const chooseInitial = (index: number) => emit(items.map((item, row) => {
    if (row === index) return { ...item, initial: '1' }
    if (item.initial === undefined) return item
    const next = { ...item }
    delete next.initial
    return next
  }))
  const changeTemplate = (index: number, templateId: string) => emit(items.map((item, row) => {
    if (row !== index) return item
    if ((layouts[index] ? BLANK_PANEL : item.templateId || '') === templateId) return item
    const clean = clearTabDesign(item)
    if (templateId === BLANK_PANEL) return { ...clean, tabColumns: '1' }
    return templateId ? { ...clean, templateId } : clean
  }))
  return <div className="bld-items">
    {tooLong && <p role="alert" className="error-text">{L('This change exceeds the list limit. Shorten the content or image address.',
      'این تغییر از ظرفیت فهرست بیشتر است. متن یا نشانی تصویر را کوتاه‌تر کنید.')}</p>}
    <div className="bld-items-head">
      <span>{tabs ? L(names.name[0], names.name[1]) : L('Items', 'موارد')} {limit !== undefined && <bdi dir="ltr">{items.length} / {limit}</bdi>}</span>
      <button type="button" className="btn btn-ghost btn-sm" disabled={full}
        onClick={() => emit([...items, Object.fromEntries(keys.map((key) => [key.key, '']))])}>＋ {tabs ? L(names.add[0], names.add[1]) : L('Add', 'افزودن')}</button>
    </div>
    {items.length === 0 && <p className="muted text-sm">{L('No items yet.', 'هنوز موردی نیست.')}</p>}
    {items.map((item, index) => <div className="bld-item" key={index}>
      <div className="bld-item-head">
        <b>#{index + 1}</b>
        <div>
          <button type="button" aria-label={L('Move up', 'بالا')} disabled={index === 0} onClick={() => { const next = [...items]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; emit(next) }}>↑</button>
          <button type="button" aria-label={L('Move down', 'پایین')} disabled={index === items.length - 1} onClick={() => { const next = [...items]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; emit(next) }}>↓</button>
          <button type="button" aria-label={L('Delete', 'حذف')} onClick={() => emit(items.filter((_, i) => i !== index))}>×</button>
        </div>
      </div>
      {tabs && <div className="bld-tab-fields">
        <label className="bld-tab-initial">
          <input type="radio" name={initialGroup} data-tab-initial="" checked={index === initial}
            aria-label={L(`${names.initial[0]} · ${names.item[0]} ${index + 1}`, `${names.initial[1]} · ${names.item[1]} ${(index + 1).toLocaleString('fa-IR')}`)}
            onChange={() => chooseInitial(index)} />
          <span>{L(names.initial[0], names.initial[1])}</span>
        </label>
        <label className="bld-item-row">
          <span>{L(names.template[0], names.template[1])}</span>
          <TemplateSelect listing={listing} value={layouts[index] ? BLANK_PANEL : item.templateId || ''} L={L} mode="tab"
            description={`${initialGroup}-text-${index}`} onChange={(next) => changeTemplate(index, next)} />
        </label>
        <small id={`${initialGroup}-text-${index}`}>{L('The text below appears if the layout is empty or unavailable.', 'اگر طرح خالی یا در دسترس نباشد، متن زیر نمایش داده می‌شود.')}
          {item.tabBlock0p0 && L(' Switching designs removes local blocks.', ' با تغییر طرح، بلوک‌های اختصاصی حذف می‌شوند.')}</small>
        {(!!item.templateId || !!layouts[index]) && <TabTemplateFields key={item.templateId || BLANK_PANEL} item={item} L={L} pageId={pageId} sections={sections}
          room={BUILDER_ITEMS_LIMIT - value.length}
          renderBlock={(widget, update) => <>
            <WidgetFields panel widget={widget} sections={sections} L={L} pageId={pageId} onBusy={onBusy}
              onProp={(key, value, history) => update({ props: { ...widget.props, [key]: value } }, history)} />
            <BlockStyle compact widget={widget} L={L}
              change={(patch, history) => update({ style: { ...widget.style, ...patch } }, history)} />
            <AdvancedStyleFields panel value={widget.adv} L={L}
              onChange={(adv, history) => update({ adv }, history)} />
          </>}
          doc={layouts[index] ? blankTabDoc(layouts[index]) : listing?.data?.mine?.find(entry => entry.id === item.templateId)?.doc
            ?? listing?.data?.bundled?.find(entry => entry.id === item.templateId)?.doc}
          onChange={(next, history) => emit(items.map((entry, i) => i === index ? next : entry), history)} />}
      </div>}
      {keys.map((key) => panel && (key.key === 'network' || key.key === 'featured')
        ? <PanelChoice key={key.key} field={key.key} value={item[key.key]} L={L}
          change={value => emit(items.map((entry, i) => i === index ? { ...entry, [key.key]: value } : entry))} />
        : key.key === 'src' && (widgetType === 'filter-gallery' || (panel && hasImageSequence(widgetType)))
        ? <CoverField key={key.key} mode="section" onBusy={onBusy} role="gallery" title={galleryImageTitle(item, L)} value={item.src || ''} onChange={(src) => emit(items.map((entry, i) => i === index ? { ...entry, src } : entry))} />
        : key.kind === 'area'
        ? <label key={key.key} className="bld-item-row"><span>{L(key.en, key.fa)}</span><textarea dir={key.ltr ? 'ltr' : undefined} rows={key.rows || 2} value={item[key.key] || ''} onChange={(event) => emit(items.map((entry, i) => (i === index ? { ...entry, [key.key]: event.target.value } : entry)), false)} /></label>
        : <label key={key.key} className="bld-item-row"><span>{tabs && key.key === 'title'
          ? L(`${names.title[0]} (FA)`, `${names.title[1]} (فارسی)`)
          : tabs && key.key === 'titleEn'
          ? L(`${names.title[0]} (EN)`, `${names.title[1]} (انگلیسی)`)
          : L(key.en, key.fa)}</span><input className="input" dir={key.ltr ? 'ltr' : undefined} value={item[key.key] || ''} onChange={(event) => emit(items.map((entry, i) => (i === index ? { ...entry, [key.key]: event.target.value } : entry)), false)} /></label>)}
      {hasImageSequence(widgetType) && <>
        <PhotoFocusField className="bld-item-row" value={item.photoFocus || ''} L={L}
          onChange={option => setPhoto(index, 'photoFocus', option)} />
        <label className="bld-item-row">
          <span>{L('Photo mask', 'ماسک این عکس')}</span>
          <select className="select" data-photo-mask="" value={item.maskUse || ''}
            onChange={event => setPhoto(index, 'maskUse', event.target.value)}>
            <option value="">{L('Follow order', 'طبق ترتیب نمایش')}</option>
            {(masked || item.maskUse === 'on') && <option value="on" disabled={!masked}>{L('Use widget mask', 'با ماسک بلوک')}</option>}
            <option value="off">{L('No mask', 'بدون ماسک')}</option>
            {MASK_PRESETS.map(shape => <option key={shape} value={shape}>{L(...MASK_PRESET_NAMES[shape])}</option>)}
          </select>
        </label>
      </>}
      {tabs && mode === 'slides' && <label className="bld-item-row">
        <span>{L('Transition for this slide', 'افکت این اسلاید')}</span>
        <select className="select" data-slide-item-effect value={slideEffect(item.slideEffect) ?? ''}
          aria-label={L(`Transition for slide ${index + 1}`, `افکت اسلاید ${(index + 1).toLocaleString('fa-IR')}`)}
          onChange={event => {
            const next = { ...item }
            if (event.target.value) next.slideEffect = event.target.value
            else delete next.slideEffect
            emit(items.map((entry, i) => i === index ? next : entry), true)
          }}>
          <option value="">{L('Use carousel effect', 'افکت اسلایدر')}</option>
          {SLIDE_EFFECT_OPTIONS.map(option => <option key={option.value} value={option.value}>{L(option.en, option.fa)}</option>)}
        </select>
      </label>}
    </div>)}
  </div>
}

type CategoryRow = { id: number; name: string; nameEn: string; slug: string }

let catalogCache: Promise<{ post: CategoryRow[]; product: CategoryRow[] }> | null = null
function loadCatalog() {
  catalogCache ||= fetch('/api/admin/theme-templates', { cache: 'no-store' })
    .then(response => {
      if (!response.ok) throw new Error('Catalog unavailable')
      return response.json()
    })
    .then(data => ({ post: data.postCategories, product: data.productCategories }))
    .catch(error => { catalogCache = null; throw error })
  return catalogCache
}

function useCategoryRows(source: 'post' | 'product') {
  const [attempt, setAttempt] = useState(0)
  const [rows, setRows] = useState<CategoryRow[] | null>()
  useEffect(() => {
    let alive = true
    void loadCatalog().then(data => {
      if (alive) setRows(data[source] || [])
    }, () => { if (alive) setRows(null) })
    return () => { alive = false }
  }, [source, attempt])
  return { rows, retry: () => { setRows(undefined); setAttempt(n => n + 1) } }
}

function TagPicker(props: Omit<React.ComponentProps<typeof JournalTags>, 'categories'>) {
  const { rows, retry } = useCategoryRows('post')
  if (rows === undefined) return <p role="status">{props.L('Loading tags…', 'در حال دریافت برچسب‌ها…')}</p>
  if (rows === null) return <button type="button" className="btn btn-ghost btn-sm" onClick={retry}>
    {props.L('Retry loading tags', 'تلاش دوباره برای دریافت برچسب‌ها')}
  </button>
  return <JournalTags {...props} categories={rows} />
}

function CategoryPicker({ source, value, L, onChange }: { source: 'post' | 'product'; value: string; L: L; onChange: (next: string) => void }) {
  const { rows } = useCategoryRows(source)
  const known = !value || value.startsWith('@') || !rows || rows.some((row) => row.slug === value)
  return <select aria-label={L('Item', 'انتخاب مورد')} className="select" value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">{source === 'post' ? L('Latest from all categories', 'آخرین‌ها از همه دسته‌ها') : L('All categories', 'همه دسته‌ها')}</option>
    <option value="@section">{source === 'post' ? L('This section / post category', 'همین بخش / دستهٔ همین پست') : L('This section / product category', 'همین بخش / دستهٔ همین محصول')}</option>
    {!known && <option value={value}>{value}</option>}
    {(rows || []).map((row) => <option key={row.id} value={row.slug}>{L(row.nameEn || row.name, row.name)}</option>)}
  </select>
}

function useTemplateListing(pageId: string | null) {
  const [listing, setListing] = useState<PageTemplateListing>(null)
  useEffect(() => {
    if (!pageId) return
    return watchTemplateListing(pageId, setListing)
  }, [pageId])
  return listing?.pageId === pageId ? listing : null
}

function useTabListing(pageId: string | null, menu = false) {
  const listing = useTemplateListing(pageId)
  return useMemo(() => {
    const data = listing?.data
    if (!data) return listing
    const bundled = data.bundled ?? []
    const mine = data.mine ?? []
    const templates = new Map<string, BuilderDoc>()
    for (const entry of [...bundled, ...mine]) {
      if (entry.doc) templates.set(entry.id, entry.doc)
    }
    const resolve = tabResolver(templates, retiredTemplates(mine))
    const compatible = (entry: { id: string; doc?: BuilderDoc }) => !!entry.doc && !!resolve(entry.id, 0, menu)
    return { ...listing, data: { bundled: bundled.filter(compatible), mine: mine.filter(compatible) } }
  }, [listing, menu])
}

function TabTemplateStatus({ status, empty, L }: { status: 'loading' | 'loaded' | 'error'; empty: boolean; L: L }) {
  if (status === 'loading') return <option disabled>{L('Loading templates…', 'در حال بارگذاری الگوها…')}</option>
  if (status === 'error') return <option disabled>{L('Could not load templates', 'الگوها بارگذاری نشدند')}</option>
  if (empty) return <option disabled>{L('No compatible templates', 'الگوی سازگاری موجود نیست')}</option>
  return null
}

function missingTemplateLabel(value: string, L: L, loaded: boolean, tab: boolean, cardsOnly: boolean) {
  if (!loaded) return value
  if (tab) return L('Saved selection (unavailable)', 'انتخاب ذخیره‌شده (در دسترس نیست)')
  return value + (cardsOnly ? L(' (unavailable for cards)', ' (برای کارت در دسترس نیست)') : L(' (missing)', ' (حذف‌شده)'))
}

const TEMPLATE_PICKER_LABELS = {
  pattern: { label: ['Pattern', 'انتخاب الگو'], empty: ['— choose a template —', '— انتخاب قالب —'] },
  card: { label: ['Card template', 'قالب کارت'], empty: ['Default card', 'کارت پیش‌فرض'] },
  alternate: { label: ['Alternate template', 'قالب کارت شاخص'], empty: ['Off', 'غیرفعال'] },
  tab: { label: null, empty: ['Text only', 'فقط متن'] },
  menu: { label: ['Panel template', 'قالب پنل'], empty: ['Original links only', 'فقط پیوندهای اصلی'] },
} as const

type TemplateSelectProps = {
  listing: PageTemplateListing
  value: string
  L: L
  onChange: (next: string) => void
  mode?: keyof typeof TEMPLATE_PICKER_LABELS
  mediaCard?: boolean
  description?: string
}

function TemplateSelect({ listing, value, L, onChange, mode = 'pattern', mediaCard = false, description }: TemplateSelectProps) {
  const data = listing?.data
  const tab = mode === 'tab' || mode === 'menu'
  const cardsOnly = mode === 'card' || mode === 'alternate'
  const allowed = (entry: { doc?: BuilderDoc }) => !cardsOnly || (!!entry.doc && isLoopTemplate(entry.doc, mediaCard))
  const mine = (data?.mine ?? []).filter(entry => entry.kind !== 'post' && allowed(entry))
    .map(entry => ({ id: entry.id, label: L(entry.nameEn || entry.name, entry.name) }))
  const bundled = (data?.bundled ?? []).filter(allowed)
    .map(entry => ({ id: entry.id, label: L(entry.en, entry.fa) }))
  const known = !value || (mode === 'tab' && value === BLANK_PANEL) || [...bundled, ...mine].some(entry => entry.id === value)
  const labels = TEMPLATE_PICKER_LABELS[mode]
  const defaultMediaCard = mediaCard && mode === 'card'
  const initialLabel = defaultMediaCard ? L('Feature card (default)', 'کارت تصویری (پیش‌فرض)')
    : tab || data ? L(labels.empty[0], labels.empty[1]) : L('Loading…', 'در حال بارگذاری…')
  const status = data ? 'loaded' : listing ? 'error' : 'loading'
  const empty = mine.length + bundled.length === 0
  return <select aria-label={labels.label ? L(labels.label[0], labels.label[1]) : undefined}
    aria-describedby={description} data-tab-template={mode === 'tab' ? '' : undefined} data-menu-template={mode === 'menu' ? '' : undefined}
    className="select" value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">{initialLabel}</option>
    {mode === 'tab' && <option value={BLANK_PANEL}>{L('Start from scratch', 'طراحی از صفر')}</option>}
    {!known && <option value={value}>{missingTemplateLabel(value, L, !!data, tab, cardsOnly)}</option>}
    {tab && <TabTemplateStatus status={status} empty={empty} L={L} />}
    {data && cardsOnly && empty && <option disabled>{L('No compatible card templates yet', 'هنوز قالب کارت سازگاری وجود ندارد')}</option>}
    {!!mine.length && <optgroup label={L('My templates', 'قالب‌های من')}>{mine.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</optgroup>}
    {!!bundled.length && <optgroup label={L('Built-in', 'آماده')}>{bundled.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</optgroup>}
  </select>
}

function MenuTemplatePicker({ pageId, ...props }: Omit<TemplateSelectProps, 'listing' | 'mode'> & { pageId: string }) {
  const listing = useTabListing(pageId, true)
  return <TemplateSelect listing={listing} mode="menu" {...props} />
}

function TemplatePicker({ pageId, ...props }: Omit<TemplateSelectProps, 'listing' | 'mode'> & { pageId: string; mode: 'pattern' | 'card' | 'alternate' }) {
  const listing = useTemplateListing(pageId)
  return <TemplateSelect listing={listing} {...props} />
}

function SlideSettings({ props, L, onProp, feed }: {
  props: BuilderWidget['props']
  L: L
  onProp: (key: string, value: string, history: boolean) => void
  feed: boolean
}) {
  const hintId = useId()
  const render = (field: SlideOption) => {
    const value = field.options.find(option => option.value === props[field.key])?.value ?? field.options[0].value
    const description = field.hint ? `${hintId}-${field.key}` : undefined
    const label = feed && field.key === 'slidePager' ? L('Slide indicators', 'نشانگر اسلایدها') : L(field.en, field.fa)
    return <Row key={field.key} label={label} ltr={field.ltr}>
      <select className="select" value={value} data-slide-option={field.key} aria-describedby={description}
        onChange={event => onProp(field.key, event.target.value, true)}>
        {field.options.map(option => <option key={option.value} value={option.value}>{L(option.en, option.fa)}</option>)}
      </select>
      {field.hint && <small className="muted text-sm" id={description} dir="auto">{L(field.hint[0], field.hint[1])}</small>}
    </Row>
  }
  return <>
    {feed && <p className="muted text-sm">{L(
      'Slide controls move through cards on the current results page. Pagination opens another page of results.',
      'کنترل‌های اسلاید، کارت‌های صفحهٔ فعلی نتایج را جابه‌جا می‌کنند. با صفحه‌بندی به صفحهٔ دیگری از نتایج می‌روید.',
    )}</p>}
    {BASIC_SLIDE_OPTIONS.map(render)}
    <details className="bld-style bld-slide-settings" data-slide-settings>
      <summary>{L('Advanced slide settings', 'تنظیمات پیشرفتهٔ اسلاید')}</summary>
      {ADVANCED_SLIDE_OPTIONS.map(render)}
    </details>
  </>
}

function WidgetFields({ panel, widget, pinCover, pageId, sections, surface, L, onProp, onBusy }: { panel?: boolean; sections: BuilderDoc['sections']; widget: BuilderWidget; pinCover?: string; pageId: string; surface?: string; L: L; onProp: (key: string, value: string, history?: boolean) => void; onBusy: (busy: boolean) => void }) {
  const media = widget.type === 'media'
  const mediaSource = widget.props.source || 'music-new'
  const feed = media || widget.type === 'posts' || widget.type === 'products'
  const slides = widget.props.presentation === 'slides'
  const masonry = widget.props.presentation === 'masonry'
  const customLayout = slides || masonry || widget.props.presentation === 'grid'
  const presentation = feed
    ? customLayout ? widget.props.presentation : media ? 'native' : 'grid'
    : tabPresentation(widget.props.presentation)
  const baseFields = FIELDS[widget.type] || []
  const fields = media && customLayout ? [...baseFields, ...mediaLoopFields] : baseFields
  const isServerList = feed && !media && widget.props.paging === 'server'
  if (widget.type === 'component') return null
  if (widget.type === 'nav') return <MenuFields key={widget.id} props={widget.props} L={L} onProp={onProp}
    picker={(value, onChange) => <MenuTemplatePicker pageId={pageId} value={value} L={L} onChange={onChange} />} />
  if (!fields.length) return <p className="muted text-sm">{L('This block has no content fields — tune it in the Style section.', 'این بلوک تنظیم محتوایی ندارد؛ از بخش استایل استفاده کنید.')}</p>
  return <>{fields.map((field) => {
    if (widget.type === 'countdown') {
      if (widget.props.expiry === 'hide' && (field.key === 'done' || field.key === 'doneEn')) return null
      if (widget.props.expiry !== 'button' && ['label', 'labelEn', 'href'].includes(field.key)) return null
    }
    if (feed && slides && GRID_ONLY_FIELDS.has(field.key)) return null
    if (feed && masonry && field.key === 'alternateWidth') return null
    if (isServerList && field.key === 'pageSize') return null
    if (!isServerList && field.key === 'paginationStyle' && widget.props.pageSize === '0') return null
    if ((field.key === 'alternateEvery' || field.key === 'alternateWidth') && !widget.props.alternateCardId) return null
    if (field.kind === 'feed-entries' && (widget.type === 'posts' || widget.type === 'products' || widget.type === 'media')) return <FeedEntries
      key={[pageId, 'entries', widget.id, media ? mediaSource : undefined].join(':')} pageId={pageId} type={widget.type} source={media ? mediaSource : undefined} L={L}
      entries={widget.props.entries ?? ''} entryMode={widget.props.entryMode ?? 'include'}
      onEntries={value => onProp('entries', value, true)} onMode={value => onProp('entryMode', value, true)} />
    if (feed && field.key === 'sort' && widget.props.entries && widget.props.entryMode === 'manual') return null
    if (field.kind === 'journal-tags') return <TagPicker key={pageId + ':tags:' + widget.id}
      tags={widget.props.tags ?? ''} tagMode={widget.props.tagMode ?? 'any'} L={L}
      onTags={value => onProp('tags', value, true)} onMode={value => onProp('tagMode', value, true)} />
    if (field.kind === 'journal-authors') return <JournalAuthors key={pageId + ':authors:' + widget.id} pageId={pageId}
      authors={widget.props.authors ?? ''} authorMode={widget.props.authorMode ?? 'include'} L={L}
      onAuthors={value => onProp('authors', value, true)} onMode={value => onProp('authorMode', value, true)} />
    if (field.kind === 'slide-settings') return slides
      ? <SlideSettings key={field.key} props={widget.props} L={L} onProp={onProp} feed={feed} />
      : null
    if (media && field.key === 'source') return <MediaSourceField key={field.key} field={field} value={mediaSource} L={L}
      onChange={value => onProp(field.key, value, true)} />
    if (media && field.key === 'relation') return <MediaRelationField key={field.key} field={field} source={mediaSource} surface={surface} value={widget.props.relation} L={L}
      onChange={value => onProp(field.key, value, true)} />
    const value = field.key === 'presentation' ? presentation : widget.props[field.key] || (field.key === 'paging' ? 'local' : '')
    let hintText = field.hint
    if (field.key === 'paginationStyle' && value === 'numbers') hintText = [
      'Lists with more than seven pages include a page number field.',
      'در فهرست‌های بیش از هفت صفحه، می‌توانید شمارهٔ صفحه را هم وارد کنید.',
    ]
    if (field.key === 'paginationStyle' && value === 'infinite') hintText = [
      'More results load near the end of the list. Visitors can pause automatic loading and use the Load more button.',
      'نزدیک انتهای فهرست، نتایج بیشتری بارگیری می‌شود. بازدیدکنندگان می‌توانند بارگیری خودکار را متوقف کنند و از دکمهٔ «بارگیری بیشتر» استفاده کنند.',
    ]
    const hint = hintText ? <small className="muted text-sm">{L(hintText[0], hintText[1])}</small> : null
    if (field.kind === 'toggle') return <label className="bld-switch bld-field" key={field.key}>
      <input type="checkbox" checked={value === '1'} onChange={(event) => onProp(field.key, event.target.checked ? '1' : '')} />
      <span>{L(field.en, field.fa)}</span>
    </label>
    if (field.kind === 'post-category' || field.kind === 'product-category') return <label className="bld-field" key={field.key}><span>{L(field.en, field.fa)}</span>
      <CategoryPicker source={field.kind === 'post-category' ? 'post' : 'product'} value={value} L={L} onChange={(next) => onProp(field.key, next)} />
      {hint}
    </label>
    if (field.kind === 'template') return <label className="bld-field" key={field.key}><span>{L(field.en, field.fa)}</span>
      <TemplatePicker pageId={pageId} value={value} L={L} mediaCard={media} onChange={(next) => onProp(field.key, next)}
        mode={field.key === 'alternateCardId' ? 'alternate' : field.key === 'cardId' ? 'card' : 'pattern'} />
      {hint}
    </label>
    if (field.key === 'js' && widget.type === 'html' && widget.props.advanced !== '1') return <label className="bld-field is-disabled" key={field.key}><span>{L(field.en, field.fa)}</span>
      <textarea className="textarea bld-code mono" dir="ltr" rows={3} value="" readOnly placeholder={L('Enable advanced mode to run JavaScript.', 'برای اجرای جاوااسکریپت حالت پیشرفته را روشن کنید.')} />
    </label>
    if (field.kind === 'items') return <ItemsField panel={panel} sections={sections} masked={!!widget.style.mask} key={widget.id + field.key} onBusy={onBusy} value={value} widgetType={widget.type} pageId={pageId}
      image={widget.type === 'hotspots' && widget.props.srcSource === 'cover' && pinCover ? pinCover : widget.props.src}
      presentation={widget.props.presentation} L={L} onChange={(next, history) => onProp(field.key, next, history)} />
    if (field.kind === 'datetime' && widget.type === 'countdown' && field.key === 'until') return <CountdownDateField key={widget.id} value={value} L={L} onChange={next => onProp(field.key, next, true)} />
    if (field.kind === 'image') return <div className="bld-field" key={field.key}><span>{L(field.en, field.fa)}</span>
      <CoverField mode="section" value={value} title={widget.props.title || widget.props.text || widget.type} onChange={(next) => onProp(field.key, next)} onBusy={onBusy} />
    </div>
    if (widget.type === 'dynamic-value' && field.key === 'field') return <div key={field.key} className="bld-field">
      <Row label={L(field.en, field.fa)}>
        <select className="select" value={value || 'title'} data-dynamic-value-field="" aria-label={L(field.en, field.fa)}
          onChange={event => onProp(field.key, event.currentTarget.value, true)}>
          <DynamicFieldOptions choices={DYNAMIC_FIELDS} L={L} />
        </select>
        <DynamicMediaHint source={value} L={L} />
      </Row>
      {value === 'productSpec' && <ProductSpecField target="field" value={widget.props.specKey ?? ''} L={L}
        onChange={specKey => onProp('specKey', specKey)} />}
    </div>
    if (widget.type === 'form' && field.key === 'slug') return <FormPicker key={widget.id} value={value} L={L}
      fieldStyles={widget.props.formFields} onFields={next => onProp('formFields', next, true)}
      onChange={next => onProp(field.key, next, true)} />
    if (field.kind === 'select') return <Row key={field.key}
      label={isServerList && field.key === 'limit' ? L('Cards per page', 'تعداد کارت در هر صفحه') : L(field.en, field.fa)} ltr={field.key !== 'presentation'}>
      <select className="select" value={value}
        data-tab-presentation={field.key === 'presentation' && widget.type === 'tabs' ? '' : undefined}
        data-feed-presentation={field.key === 'presentation' && feed ? '' : undefined}
        onChange={(event) => onProp(field.key, event.target.value, field.key === 'presentation')}>
        {(field.options || []).map((option) => <option key={option.value} value={option.value} data-vip={option.value === 'cinema-vip' ? '' : undefined}>{L(option.en, option.fa)}</option>)}
      </select>
      {hint}
    </Row>
    if (field.kind === 'area' || field.kind === 'rich') return <label className="bld-field" key={field.key}><span>{L(field.en, field.fa)}</span>
      <textarea className={`textarea ${field.kind === 'rich' ? 'bld-code mono' : ''}`} dir={field.ltr ? 'ltr' : undefined} rows={field.rows || 3} value={value} onChange={(event) => onProp(field.key, event.target.value)} />
    </label>
    return <label className="bld-field" key={field.key}><span>{L(field.en, field.fa)}</span>
      <input className="input" dir={field.ltr ? 'ltr' : undefined} value={value} onChange={(event) => onProp(field.key, event.target.value)} />
      {hint}
    </label>
  })}{media && <MediaMoreFields key={widget.id} props={widget.props} L={L} onProp={onProp} />}</>
}

function BlockStyle({ widget, L, change, compact }: {
  widget: BuilderWidget; L: L; compact?: boolean
  change: (patch: Partial<BuilderWidget['style']>, history?: boolean) => void
}) {
  return <details className="bld-style" open={!compact}>
    <summary>{L('Style', 'استایل')}</summary>
    <label className="bld-field"><span>{L('Alignment', 'چیدمان')}</span>
      <select className="select" value={widget.style.align} onChange={(event) => change({ align: event.target.value as never }, false)}>
        <option value="start">{L('Start', 'ابتدا')}</option>
        <option value="center">{L('Center', 'وسط')}</option>
        <option value="end">{L('End', 'انتها')}</option>
      </select>
    </label>
    <div className="bld-field"><span>{L('Block width', 'عرض بلوک')} · {widget.style.width ? `${widget.style.width}%` : L('full', 'تمام ستون')}</span>
      <span className="bld-range-row" dir="ltr"><input type="range" min={0} max={100} step={1} value={widget.style.width} aria-label={L('Block width in percent', 'عرض بلوک به درصد')} onChange={(event) => change({ width: Number(event.target.value) }, false)} />
        <input className="input num" type="number" min={0} max={100} value={widget.style.width || ''} placeholder="100" aria-label={L('Block width in percent', 'عرض بلوک به درصد')} onChange={(event) => change({ width: Math.max(0, Math.min(100, Number(event.target.value) || 0)) }, false)} /></span>
    </div>
    <label className="bld-field"><span>{L('Vertical padding', 'فاصله عمودی')} · {widget.style.paddingY}px</span>
      <input type="range" min={0} max={160} step={4} value={widget.style.paddingY} onChange={(event) => change({ paddingY: Number(event.target.value) }, false)} />
    </label>
    {(widget.type === 'image' || widget.type === 'hero' || hasImageSequence(widget.type) ||
      (widget.type === 'dynamic-value' && widget.props.field === 'cover')) &&
      <MaskFields key={widget.id} value={widget.style.mask} L={L}
        pattern={widget.style.maskPattern}
        onPattern={hasImageSequence(widget.type) ? maskPattern => change({ maskPattern }, true) : undefined}
        onChange={(mask, history) => {
          const pattern = widget.style.maskPattern
          const maskPattern = mask && pattern && acceptsPattern(mask, pattern) ? pattern : undefined
          change({ mask, maskPattern }, history)
        }} />}
    <label className="bld-field"><span>{L('Corner radius', 'گردی گوشه')} · {widget.style.radius}px</span>
      <input type="range" min={0} max={48} step={2} value={widget.style.radius} onChange={(event) => change({ radius: Number(event.target.value) }, false)} />
    </label>
    <label className="bld-field"><span>{L('Surface', 'پس‌زمینه')}</span>
      <select className="select" value={widget.style.tone} onChange={(event) => change({ tone: event.target.value as never }, false)}>
        <option value="none">{L('None', 'بدون')}</option>
        <option value="light">{L('Light card', 'کارت روشن')}</option>
        <option value="dark">{L('Dark card', 'کارت تیره')}</option>
        <option value="accent">{L('Accent card', 'کارت رنگی')}</option>
      </select>
    </label>
    <label className="bld-field"><span>{L('Visibility', 'نمایش')}</span>
      <select className="select" value={widget.style.hideOn || 'none'} onChange={(event) => change({ hideOn: event.target.value as never })}>{visibilityOptions(L)}</select>
    </label>
    <div className="bld-field"><span>{L('Text color', 'رنگ متن')}</span>
      <div className="bld-color" dir="ltr">
        <input type="color" aria-label={L('Text color', 'رنگ متن')} value={widget.style.color || '#000000'} onChange={(event) => change({ color: event.target.value }, false)} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => change({ color: '' })}>{L('Auto', 'خودکار')}</button>
      </div>
    </div>
  </details>
}

const visibilityOptions = (L: L) => <>
  <option value="none">{L('All devices', 'همه دستگاه‌ها')}</option>
  <option value="mobile">{L('Hide on mobile', 'مخفی در موبایل')}</option>
  <option value="desktop">{L('Hide on desktop', 'مخفی در دسکتاپ')}</option>
</>

type InspectorProps = {
  surface?: string
  pinCover?: string
  pageId: string
  doc: BuilderDoc
  sel: Sel | null
  fa: boolean
  L: L
  onBusy: (busy: boolean) => void
  onChange: (next: BuilderDoc, newSel?: Sel, history?: boolean) => void
  onDuplicate: () => void
  onRemove: () => void
}

function LayerNameField({ value, L, change }: { value?: string; L: L; change: (name: string) => void }) {
  return <label className="bld-field">
    <span>{L('Layer name', 'نام لایه')}</span>
    <input className="input" dir="auto" data-layer-name="" maxLength={80}
      placeholder={L('Only in the editor', 'فقط در ویرایشگر')}
      value={value ?? ''} onChange={event => change(event.target.value)} />
  </label>
}

export default function Inspector({ pageId, surface, doc, sel, L, pinCover, onBusy, onChange, onDuplicate, onRemove }: InspectorProps) {
  const kit = useKit()
  if (!sel) return <div className="builder-panel builder-inspector"><h2>{L('Settings', 'تنظیمات')}</h2><p className="muted">{L('Select a section, column or block on the canvas.', 'یک بخش یا بلوک را روی بوم انتخاب کنید.')}</p></div>

  if (sel.kind === 'section') {
    const section = getSection(doc, sel.sectionId)
    if (!section) return <aside className="builder-panel builder-inspector"><h2>{L('Settings', 'تنظیمات')}</h2><p className="muted">{L('This element belongs to a template or the page layout and cannot be edited here.', 'این عنصر متعلق به قالب یا چیدمان صفحه است و اینجا قابل ویرایش نیست.')}</p></aside>
    return <aside className="builder-panel builder-inspector">
      <h2>{L('Section', 'بخش')}</h2>
      <div className="bld-fields">
        <LayerNameField value={section.layerName} L={L} change={layerName => onChange(patchSection(doc, section.id, { layerName }), sel, false)} />
        <label className="bld-field"><span>{L('Anchor id (optional)', 'شناسه لنگر (اختیاری)')}</span>
          <input className="input mono" dir="ltr" value={section.anchor} onChange={(event) => onChange(patchSection(doc, section.id, { anchor: event.target.value.replace(/[^a-zA-Z0-9-_]/g, '').slice(0, 64) }), sel, false)} />
        </label>
        <label className="bld-field"><span>{L('Surface', 'پس‌زمینه')}</span>
          <select className="select" value={section.style.tone} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { tone: event.target.value as never }), sel)}>
            <option value="none">{L('Default', 'پیش‌فرض')}</option>
            <option value="light">{L('Light', 'روشن')}</option>
            <option value="dark">{L('Dark', 'تیره')}</option>
            <option value="accent">{L('Accent', 'رنگی')}</option>
          </select>
        </label>
        <div className="bld-field"><span>{L('Background color', 'رنگ پس‌زمینه')}</span>
          <div className="bld-color" dir="ltr">
            <input type="color" aria-label={L('Pick a background colour', 'انتخاب رنگ پس‌زمینه')} value={section.style.bg || '#ffffff'} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { bg: event.target.value }), sel, false)} />
            <input aria-label={L('Background colour', 'رنگ پس‌زمینه')} className="input mono" dir="ltr" placeholder="#RRGGBB" value={section.style.bg} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { bg: event.target.value }), sel, false)} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(patchSectionStyle(doc, section.id, { bg: '' }), sel)}>{L('Clear', 'حذف')}</button>
          </div>
        </div>
        <div className="bld-field"><span>{L('Background image', 'تصویر پس‌زمینه')}</span>
          <CoverField mode="section" value={section.style.bgImage} title={section.anchor || 'section'} onChange={(next) => onChange(patchSectionStyle(doc, section.id, { bgImage: next }), sel, false)} onBusy={onBusy} />
        </div>
        <BackgroundLayers key={'layers-' + section.id} value={section.style.layers} L={L}
          onChange={(layers, history, tone) => onChange(patchSectionStyle(doc, section.id, { layers, ...(tone && { tone }) }), sel, history)} />
        <EdgeInspector key={'edges-' + section.id} edges={section.style.edges} L={L}
          onChange={(edges, history) => onChange(patchSectionStyle(doc, section.id, { edges }), sel, history)} />
        <label className="bld-field"><span>{L('Vertical padding', 'فاصله عمودی')} · {section.style.paddingY}px</span>
          <input type="range" min={0} max={200} step={4} value={section.style.paddingY} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { paddingY: Number(event.target.value) }), sel, false)} />
        </label>
        <label className="bld-field"><span>{L('Content width', 'عرض محتوا')}</span>
          <select className="select" value={section.style.width || 'boxed'} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { width: event.target.value as never }), sel)}>
            <option value="boxed">{L('Boxed (site width)', 'کادر سایت')}</option>
            <option value="narrow">{L('Narrow (reading width)', 'باریک (عرض خواندن)')}</option>
            <option value="full">{L('Full width', 'تمام‌عرض')}</option>
          </select>
        </label>
        <label className="bld-field"><span>{L('Column alignment', 'تراز عمودی ستون‌ها')}</span>
          <select className="select" value={section.style.valign || 'start'} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { valign: event.target.value as never }), sel)}>
            <option value="start">{L('Top', 'بالا')}</option>
            <option value="center">{L('Middle', 'وسط')}</option>
            <option value="end">{L('Bottom', 'پایین')}</option>
            <option value="stretch">{L('Equal height', 'هم‌ارتفاع')}</option>
          </select>
        </label>
        <div className="bld-field"><span>{L('Content width', 'عرض محتوای بخش')} · {section.style.widthPct ? `${section.style.widthPct}%` : L('as chosen above', 'طبق گزینهٔ بالا')}</span>
          <div className="bld-range-row" dir="ltr"><input type="range" min={30} max={100} step={1} value={section.style.widthPct || 100} aria-label={L('Content width in percent', 'عرض محتوا به درصد')} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { widthPct: Number(event.target.value) }), sel)} />
            <input className="input num" type="number" min={30} max={100} value={section.style.widthPct || ''} placeholder="—" aria-label={L('Content width in percent', 'عرض محتوا به درصد')} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { widthPct: event.target.value ? Math.max(30, Math.min(100, Number(event.target.value))) : undefined }), sel)} />
            {section.style.widthPct ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(patchSectionStyle(doc, section.id, { widthPct: undefined }), sel)}>{L('Reset', 'پیش‌فرض')}</button> : null}</div>
        </div>
        <label className="bld-field"><span>{L('Space between columns', 'فاصلهٔ ستون‌ها')}</span>
          <select className="select" value={section.style.gap || 'md'} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { gap: event.target.value as never }), sel)}>
            <option value="none">{L('None', 'بدون')}</option><option value="sm">{L('Small', 'کم')}</option><option value="md">{L('Medium', 'متوسط')}</option><option value="lg">{L('Large', 'زیاد')}</option><option value="xl">{L('Very large', 'خیلی زیاد')}</option>
          </select>
        </label>
        <label className="bld-field"><span>{L('Columns on phones', 'ستون‌ها در موبایل')}</span>
          <select className="select" value={section.style.stackM || 'stack'} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { stackM: event.target.value as never }), sel)}>
            <option value="stack">{L('One under another', 'زیر هم')}</option><option value="keep">{L('Still side by side', 'همچنان کنار هم')}</option>
          </select>
        </label>
        {section.style.stackM !== 'keep' && <label className="sa-check"><input type="checkbox" checked={!!section.style.reverseM} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { reverseM: event.target.checked }), sel)} /> {L('Reverse their order on phones', 'ترتیب ستون‌ها در موبایل برعکس شود')}</label>}
        <label className="bld-field"><span>{L('Visibility', 'نمایش')}</span>
          <select className="select" value={section.style.hideOn || 'none'} onChange={(event) => onChange(patchSectionStyle(doc, section.id, { hideOn: event.target.value as never }), sel)}>{visibilityOptions(L)}</select>
        </label>
        <div className="bld-field"><span>{L('Columns', 'ستون‌ها')} ({section.columns.length}/4)</span>
          <div className="bld-cols">
            {section.columns.map((column) => <div className="bld-col-row" key={column.id}>
              <button type="button" className={`btn btn-sm ${sel.kind === 'section' && column.id ? '' : 'btn-ghost'}`} onClick={() => onChange(doc, { kind: 'column', sectionId: section.id, columnId: column.id }, false)}>{column.width}%</button>
              <input aria-label={L('Column width', 'عرض ستون')} type="range" min={5} max={100} step={5} value={column.width} onChange={(event) => onChange(patchColumn(doc, section.id, column.id, { width: Number(event.target.value) }), sel, false)} />
              <button aria-label={L('Remove column', 'حذف ستون')} type="button" className="btn btn-ghost btn-sm" disabled={section.columns.length <= 1} onClick={() => { onChange(removeColumn(doc, section.id, column.id), { kind: 'section', sectionId: section.id }) }}>×</button>
            </div>)}
            <div className="bld-col-row">
              <button type="button" className="btn btn-ghost btn-sm" disabled={section.columns.length >= 4} onClick={() => onChange(addColumn(doc, section.id), sel)}>＋ {L('Column', 'ستون')}</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={section.columns.length <= 1} onClick={() => onChange(equalizeColumns(doc, section.id), sel)}>{L('Equal widths', 'عرض برابر')}</button>
            </div>
          </div>
        </div>
        <DisplayRules key={'display-' + section.id} value={section.display} L={L} onChange={display => onChange(patchSection(doc, section.id, { display }), sel, true)} />
        <AdvancedStyleFields key={section.id} section value={section.adv} L={L}
          protectedContent={section.columns.some(hasOwner)}
          clearBackground={section.style.bg || section.style.bgImage
            ? () => onChange(patchSectionStyle(doc, section.id, { bg: '', bgImage: '' }), sel, true)
            : undefined}
          motionContext={{ sectionId: section.id, sections: doc.sections }}
          onChange={(adv, history) => onChange(patchAdvanced(doc, { sectionId: section.id }, adv), sel, !!history)} />
      </div>
      <div className="bld-actions">
        <button type="button" className="btn btn-ghost btn-sm" aria-label={L('Move up', 'انتقال به بالا')} disabled={doc.sections[0]?.id === section.id} onClick={() => onChange(nudgeSection(doc, section.id, -1), sel)}>↑</button>
        <button type="button" className="btn btn-ghost btn-sm" aria-label={L('Move down', 'انتقال به پایین')} disabled={doc.sections[doc.sections.length - 1]?.id === section.id} onClick={() => onChange(nudgeSection(doc, section.id, 1), sel)}>↓</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDuplicate}>{L('Duplicate', 'تکثیر')}</button>
        <button type="button" className="btn btn-ghost btn-sm bld-danger" onClick={onRemove}>{L('Delete section', 'حذف بخش')}</button>
      </div>
    </aside>
  }

  if (sel.kind === 'column') {
    const section = getSection(doc, sel.sectionId)
    const column = section?.columns.find((col) => col.id === sel.columnId)
    if (!section || !column) return null
    return <aside className="builder-panel builder-inspector">
      <h2>{L('Column', 'ستون')}</h2>
      <LayerNameField value={column.layerName} L={L} change={layerName => onChange(patchColumn(doc, section.id, column.id, { layerName }), sel, false)} />
      <div className="bld-field"><span>{L('Width', 'عرض ستون')} · {column.width}%</span>
        <div className="bld-range-row" dir="ltr"><input type="range" min={5} max={100} step={1} value={column.width} aria-label={L('Column width in percent', 'عرض ستون به درصد')} onChange={(event) => onChange(patchColumn(doc, section.id, column.id, { width: Number(event.target.value) }), sel, false)} />
          <input className="input num" type="number" min={5} max={100} value={column.width} aria-label={L('Column width in percent', 'عرض ستون به درصد')} onChange={(event) => onChange(patchColumn(doc, section.id, column.id, { width: Math.max(5, Math.min(100, Number(event.target.value) || 5)) }), sel, false)} /></div>
        <small className="muted">{L('Columns share the row by these numbers; on phones they stack unless the section keeps them side by side.', 'ستون‌ها ردیف را به نسبت همین عددها تقسیم می‌کنند؛ در موبایل زیر هم می‌روند مگر بخش آن‌ها را کنار هم نگه دارد.')}</small>
      </div>
      <p className="muted text-sm">{L(`${column.widgets.length} blocks inside.`, `${column.widgets.length} بلوک داخل این ستون.`)}</p>
      <h3 className="bld-sub">{L('Layout of its blocks', 'چیدمان بلوک‌های داخل ستون')}</h3>
      <ColumnFlowFields key={column.id} layout={column.layout ?? DEFAULT_LAYOUT} L={L}
        change={(layout, history) => onChange(patchColumn(doc, section.id, column.id, { layout }), sel, history)} />
      {column.layout && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(patchColumn(doc, section.id, column.id, { layout: undefined }), sel, true)}>{L('Back to the default layout', 'بازگشت به چیدمان پیش‌فرض')}</button>}
      <DisplayRules key={'display-' + column.id} value={column.display} L={L} onChange={display => onChange(patchColumn(doc, section.id, column.id, { display }), sel, true)} />
      <AdvancedStyleFields key={column.id} section value={column.adv} L={L}
        protectedContent={hasOwner(column)}
        motionContext={{ sectionId: section.id, sections: doc.sections }}
        onChange={(adv, history) => onChange(patchColumn(doc, section.id, column.id, { adv }), sel, !!history)} />
      <div className="bld-actions">
        <button type="button" className="btn btn-ghost btn-sm" disabled={section.columns.length <= 1} onClick={() => onChange(removeColumn(doc, section.id, column.id), { kind: 'section', sectionId: section.id })}>{L('Delete column', 'حذف ستون')}</button>
      </div>
    </aside>
  }

  const ref: WidgetRef = { sectionId: sel.sectionId, columnId: sel.columnId, widgetId: sel.widgetId }
  const stored = getWidget(doc, ref)
  const column = getSection(doc, ref.sectionId)?.columns.find((col) => col.id === ref.columnId)
  if (!stored) return <aside className="builder-panel builder-inspector"><h2>{L('Settings', 'تنظیمات')}</h2><p className="muted">{L('This element belongs to a template or the page layout and cannot be edited here.', 'این عنصر متعلق به قالب یا چیدمان صفحه است و اینجا قابل ویرایش نیست.')}</p></aside>
  const widget = resolveQuery(stored, kit?.queries?.find(query => query.id === stored.props.queryId))
  const label = WIDGET_LABELS[widget.type]
  return <aside className="builder-panel builder-inspector">
    <h2>{L(label.en, label.fa)}</h2>
    <div className="bld-fields">
      <LayerNameField value={stored.layerName} L={L} change={layerName => onChange(patchWidget(doc, ref, { layerName }), sel, false)} />
      {column && <LayoutInspector column={column} widget={widget} L={L}
        change={(next, history) => onChange(patchColumn(doc, ref.sectionId, column.id, { ...next, containers: next.containers }), sel, history)} />}
      {(widget.type === 'posts' || widget.type === 'products') && <NamedFeedQueries key={'queries-' + widget.id} widget={stored} L={L}
        onApply={props => onChange(patchWidget(doc, ref, { props }), sel, true)} />}
      <FeedPresets pageId={pageId} doc={doc} widget={stored} L={L} queries={kit?.queries}
        onApply={props => onChange(patchWidget(doc, ref, { props }), sel, true)} />
      <DynamicFields key={'bindings-' + widget.id} widget={widget} L={L}
        onApply={(props, history = true) => onChange(patchWidget(doc, ref, { props }), sel, history)} />
      <WidgetFields
        sections={doc.sections}
        surface={surface}
        pinCover={pinCover}
        widget={widget}
        pageId={pageId}
        L={L}
        onBusy={onBusy}
        onProp={(key, value, history = false) => {
          const props = editFeedField(stored, key, value, widget)
          if (widget.type === 'form' && ((key === 'slug' && value !== widget.props.slug) || (key === 'formFields' && !value))) delete props.formFields
          if (widget.type === 'nav' && key === 'menuSource') props.menuRoot = ''
          if (widget.type === 'nav' && (key === 'menuSource' || key === 'menuRoot')) delete props.menuPanels
          if (widget.type === 'dynamic-value' && key === 'field' && value !== 'productSpec') delete props.specKey
          const next = patchWidget(doc, ref, { props })
          onChange(next, sel, history)
        }}
      />
      {widget.type === 'component' && <ComponentFields L={L} componentId={widget.props.componentId || ''} values={widget.props.values || '{}'} onChange={(next, history) => onChange(patchWidget(doc, ref, { props: { ...widget.props, ...next } }), sel, !!history)} />}
      {widget.type === 'form' && <FormAppearance key={'appearance-' + widget.id} value={widget.props.formAppearance} L={L}
        hasFields={!!widget.props.formFields} onChange={(value, reset) => {
          const props = { ...widget.props }
          if (reset) delete props.formFields
          if (value) props.formAppearance = value
          else delete props.formAppearance
          onChange(patchWidget(doc, ref, { props }), sel, true)
        }} />}
      {widget.type === 'html' && <AiCodePanel target="widget" L={L} current={{ html: widget.props.html || '', css: widget.props.css || '', js: widget.props.js || '' }} onApply={(code) => onChange(patchWidget(doc, ref, { props: { ...widget.props, html: code.html, css: code.css, js: code.js, advanced: code.js.trim() ? '1' : widget.props.advanced } }), sel, false)} />}
      <BlockStyle widget={widget} L={L}
        change={(patch, history) => onChange(applyWidgetStyle(doc, ref, patch), sel, history)} />
      <DisplayRules key={'display-' + widget.id} value={widget.display} L={L} onChange={display => onChange(patchWidget(doc, ref, { display }), sel, true)} />
      <AdvancedStyleFields key={widget.id} value={widget.adv} L={L}
        protectedContent={protectedWidget(widget.type)}
        motionContext={{ sectionId: ref.sectionId, sections: doc.sections }}
        onChange={(adv, history) => onChange(patchAdvanced(doc, ref, adv), sel, !!history)} />
    </div>
    <div className="bld-actions">
      <button type="button" className="btn btn-ghost btn-sm" aria-label={L('Move up', 'انتقال به بالا')} disabled={column?.widgets[0]?.id === widget.id} onClick={() => onChange(nudgeWidget(doc, ref, -1), sel)}>↑</button>
      <button type="button" className="btn btn-ghost btn-sm" aria-label={L('Move down', 'انتقال به پایین')} disabled={column?.widgets[column.widgets.length - 1]?.id === widget.id} onClick={() => onChange(nudgeWidget(doc, ref, 1), sel)}>↓</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onDuplicate}>{L('Duplicate', 'تکثیر')}</button>
      <button type="button" className="btn btn-ghost btn-sm bld-danger" onClick={onRemove}>{L('Delete block', 'حذف بلوک')}</button>
    </div>
  </aside>
}
