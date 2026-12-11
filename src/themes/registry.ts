import type { ThemeManifest, ThemeSectionTarget } from '@/modules/site/config/types'
export { themeSectionTargets } from '@/modules/site/config/types'
import { EXTENSION_API_VERSION, assertUniqueExtensionIds, type ExtensionManifest } from '@/platform/extensions/contracts'
import { codeThemeDesigns } from '@/themes/generated/catalog'
import { accountCommandTheme } from './section/account-command'

/** Register independently maintained bundled themes here. */
const unifiedRegistrations: ThemeManifest[] = [
  { id: 'noir', name: 'Happ Noir', description: 'زغالی عمیق، سبز نئونی و جزئیات تکنولوژی', version: '1.0.0', radius: 20, colors: { background: '#090d0c', surface: '#111916', accent: '#b6f76b', text: '#eef3ec', muted: '#94a399', border: '#26332b' } },
  { id: 'aurora', name: 'Aurora', description: 'آبی نیمه‌شب با درخشش بنفش', version: '1.0.0', radius: 24, colors: { background: '#0c1020', surface: '#141a30', accent: '#b4a0ff', text: '#f1effa', muted: '#a0a6bf', border: '#2a314c' } },
  { id: 'graphite', name: 'Graphite', description: 'خاکستری مینیمال با رنگ یخی', version: '1.0.0', radius: 10, colors: { background: '#101214', surface: '#191c20', accent: '#92dfed', text: '#f1f3f4', muted: '#a2acb5', border: '#30373d' } },
  ...codeThemeDesigns,
]

/** Application-owned metadata controls where a bundled design may be applied. */
export const bundledThemeCatalog = [
  ...unifiedRegistrations.map(theme => ({ theme, scope: 'unified' as const })),
  { scope: 'section' as const, section: 'businesses' as const, theme: {
    id: 'businesses-editorial', name: 'Businesses Editorial', description: 'قالب ویژهٔ کسب‌وکارها', version: '1.0.0', radius: 16,
    colors: { background: '#0E1B1A', surface: '#162725', accent: '#82DEC6', text: '#F2FBF8', muted: '#B5CDC5', border: '#426663' },
    lightColors: { background: '#F3F8F5', surface: '#FFFFFF', accent: '#176650', text: '#122C26', muted: '#48615A', border: '#BCCFC8' },
  } },
  { scope: 'section' as const, section: 'account' as const, theme: {
    id: 'account-indigo', name: 'نیلی حساب', description: 'قالب ویژهٔ حساب کاربری', version: '1.0.0', radius: 16,
    colors: { background: '#101426', surface: '#1A2038', accent: '#B3BEFF', text: '#F3F5FF', muted: '#B8C2E2', border: '#485578' },
    lightColors: { background: '#F5F7FF', surface: '#FFFFFF', accent: '#3D4FC4', text: '#1B2444', muted: '#535F7E', border: '#C3CAE1' },
  } },
  { scope: 'section' as const, section: 'account' as const, theme: accountCommandTheme },
  { scope: 'section' as const, section: 'cloud' as const, theme: {
    id: 'cloud-harbor', name: 'بندر ابری', description: 'قالب ویژهٔ پنل ابری', version: '1.0.0', radius: 16,
    colors: { background: '#0B1C20', surface: '#142C30', accent: '#87DED2', text: '#F1FAF9', muted: '#B3CDCA', border: '#426761' },
    lightColors: { background: '#F0F8F7', surface: '#FFFFFF', accent: '#126658', text: '#18302F', muted: '#4C6563', border: '#BDD1CE' },
  } },
  { scope: 'section' as const, section: 'pay-merchant' as const, theme: {
    id: 'pay-merchant-lapis', name: 'لاجوردی پی', description: 'قالب ویژهٔ پنل پذیرنده', version: '1.0.0', radius: 16,
    colors: { background: '#101A30', surface: '#192846', accent: '#AFC7FF', text: '#F3F7FF', muted: '#B8C8E3', border: '#465F86' },
    lightColors: { background: '#F1F6FF', surface: '#FFFFFF', accent: '#204EA3', text: '#172A48', muted: '#4C617F', border: '#BDCEE5' },
  } },
  { scope: 'section' as const, section: 'admin' as const, theme: {
    id: 'admin-graphite', name: 'گرافیت مدیریت', description: 'قالب ویژهٔ پنل مدیریت', version: '1.0.0', radius: 16,
    colors: { background: '#151A22', surface: '#222A35', accent: '#BDCEE5', text: '#F3F6FA', muted: '#C0CBD8', border: '#526171' },
    lightColors: { background: '#F3F5F8', surface: '#FFFFFF', accent: '#435B78', text: '#202C39', muted: '#536477', border: '#C5CFDA' },
  } },
  { scope: 'section' as const, section: 'journal' as const, theme: {
    id: 'journal-amber', name: 'کهربای مجله', description: 'قالب ویژهٔ مجله', version: '1.0.0', radius: 16,
    colors: { background: '#1C1815', surface: '#29221C', accent: '#E8C587', text: '#FAF3E9', muted: '#D5C3AE', border: '#6A5949' },
    lightColors: { background: '#F9F4E9', surface: '#FFFFFF', accent: '#795020', text: '#33271D', muted: '#655445', border: '#D1C2AE' },
  } },
  { scope: 'section' as const, section: 'music' as const, theme: {
    id: 'music-jade', name: 'یشم موزیک', description: 'قالب ویژهٔ موزیک', version: '1.0.0', radius: 16,
    colors: { background: '#101D1B', surface: '#1B2B28', accent: '#91DBB7', text: '#F0FAF4', muted: '#BED1C6', border: '#50695E' },
    lightColors: { background: '#F0F8F3', surface: '#FFFFFF', accent: '#176943', text: '#1C3027', muted: '#4C6658', border: '#BED1C4' },
  } },
  { scope: 'section' as const, section: 'cinema' as const, theme: {
    id: 'cinema-ember', name: 'اخگر سینما', description: 'قالب ویژهٔ سینما', version: '1.0.0', radius: 16,
    colors: { background: '#1D1515', surface: '#2B1F20', accent: '#F3AA89', text: '#FAF1EE', muted: '#DEC3B9', border: '#725047' },
    lightColors: { background: '#FAF2EE', surface: '#FFFFFF', accent: '#9D4529', text: '#30211C', muted: '#6B544D', border: '#D9C1B8' },
  } },
  { scope: 'section' as const, section: 'games' as const, theme: {
    id: 'games-cobalt', name: 'کبالت بازی', description: 'قالب ویژهٔ بازی', version: '1.0.0', radius: 16,
    colors: { background: '#101B29', surface: '#1C2A3A', accent: '#8DD4EC', text: '#F1F8FC', muted: '#B9CEDB', border: '#506B7D' },
    lightColors: { background: '#EFF6FA', surface: '#FFFFFF', accent: '#155D7B', text: '#1D303E', muted: '#4B6371', border: '#BDD0DB' },
  } },
  { scope: 'section' as const, section: 'software' as const, theme: {
    id: 'software-amethyst', name: 'آمتیست نرم‌افزار', description: 'قالب ویژهٔ نرم‌افزار', version: '1.0.0', radius: 16,
    colors: { background: '#1A1828', surface: '#29263A', accent: '#CABDF3', text: '#F6F3FC', muted: '#D0C6E0', border: '#625A78' },
    lightColors: { background: '#F6F3FA', surface: '#FFFFFF', accent: '#59427C', text: '#2C243A', muted: '#60556D', border: '#CCC1D9' },
  } },
  { scope: 'section' as const, section: 'forum' as const, theme: {
    id: 'forum-teal', name: 'فیروزهٔ تالار', description: 'قالب ویژهٔ تالار', version: '1.0.0', radius: 16,
    colors: { background: '#14252B', surface: '#20363B', accent: '#9FDED0', text: '#EEF9F6', muted: '#B3CECE', border: '#4D6B70' },
    lightColors: { background: '#F0F7F6', surface: '#FFFFFF', accent: '#126564', text: '#1B3639', muted: '#45666A', border: '#B7CFCC' },
  } },
  { scope: 'section' as const, section: 'store' as const, theme: {
    id: 'store-copper', name: 'مس فروشگاه', description: 'قالب ویژهٔ فروشگاه', version: '1.0.0', radius: 16,
    colors: { background: '#241B18', surface: '#342721', accent: '#F0B598', text: '#FDF1E8', muted: '#DCC0B1', border: '#765C4D' },
    lightColors: { background: '#FBF5EE', surface: '#FFFFFF', accent: '#8D4523', text: '#312017', muted: '#665246', border: '#D8C3B4' },
  } },
  { scope: 'section' as const, section: 'community' as const, theme: {
    id: 'community-rose', name: 'رز جامعهٔ کاربری', description: 'قالب ویژهٔ جامعهٔ کاربری', version: '1.0.0', radius: 16,
    colors: { background: '#261D2B', surface: '#37283B', accent: '#F3AFD0', text: '#FFF0F8', muted: '#DFC1D4', border: '#775970' },
    lightColors: { background: '#FCF4F7', surface: '#FFFFFF', accent: '#8D3A62', text: '#332333', muted: '#685363', border: '#DCC5D0' },
  } },
  { scope: 'section' as const, section: 'support' as const, theme: {
    id: 'support-sky', name: 'آبی پشتیبانی', description: 'قالب ویژهٔ پشتیبانی', version: '1.0.0', radius: 16,
    colors: { background: '#172331', surface: '#23344A', accent: '#A9D0F5', text: '#EEF7FF', muted: '#B5C9DF', border: '#50667E' },
    lightColors: { background: '#F1F7FC', surface: '#FFFFFF', accent: '#245887', text: '#20374B', muted: '#4E6174', border: '#C0D1E0' },
  } },
  { scope: 'section' as const, section: 'crm' as const, theme: {
    id: 'crm-petrol', name: 'آبی پروندهٔ مشتری', description: 'قالب ویژهٔ مدیریت مشتریان', version: '1.0.0', radius: 16,
    colors: { background: '#14262E', surface: '#203743', accent: '#9FD5E6', text: '#EFF8FB', muted: '#B3CCD6', border: '#4F6B78' },
    lightColors: { background: '#F1F7F9', surface: '#FFFFFF', accent: '#245C70', text: '#1D3945', muted: '#476570', border: '#BED0D8' },
  } },
  { scope: 'section' as const, section: 'retail' as const, theme: {
    id: 'retail-amber', name: 'کهربای صندوق', description: 'قالب ویژهٔ خرده‌فروشی', version: '1.0.0', radius: 16,
    colors: { background: '#272119', surface: '#392F25', accent: '#F0CC87', text: '#F9F1DF', muted: '#D6C4A5', border: '#786548' },
    lightColors: { background: '#FBF7EC', surface: '#FFFFFF', accent: '#70501F', text: '#34281B', muted: '#655747', border: '#D6C7AB' },
  } },
  { scope: 'section' as const, section: 'repair' as const, theme: {
    id: 'repair-slate', name: 'سنگ‌لوح تعمیر', description: 'قالب ویژهٔ تعمیرات', version: '1.0.0', radius: 16,
    colors: { background: '#18242E', surface: '#233743', accent: '#B1D7EC', text: '#F2F9FF', muted: '#BDD0DD', border: '#526D7D' },
    lightColors: { background: '#F1F6F9', surface: '#FFFFFF', accent: '#355C71', text: '#213544', muted: '#506475', border: '#BFD0DA' },
  } },
]
export const bundledThemes: ThemeManifest[] = bundledThemeCatalog.filter(entry => entry.scope === 'unified').map(entry => entry.theme)
export const sectionThemes = bundledThemeCatalog.filter(entry => entry.scope === 'section').map(entry => entry.theme)
export const sectionThemeTargets: Record<ThemeSectionTarget, ThemeManifest[]> = {
  businesses: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'businesses').map(entry => entry.theme),
  account: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'account').map(entry => entry.theme),
  cloud: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'cloud').map(entry => entry.theme),
  'pay-merchant': bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'pay-merchant').map(entry => entry.theme),
  admin: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'admin').map(entry => entry.theme),
  journal: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'journal').map(entry => entry.theme),
  music: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'music').map(entry => entry.theme),
  cinema: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'cinema').map(entry => entry.theme),
  games: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'games').map(entry => entry.theme),
  software: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'software').map(entry => entry.theme),
  forum: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'forum').map(entry => entry.theme),
  store: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'store').map(entry => entry.theme),
  community: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'community').map(entry => entry.theme),
  support: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'support').map(entry => entry.theme),
  crm: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'crm').map(entry => entry.theme),
  retail: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'retail').map(entry => entry.theme),
  repair: bundledThemeCatalog.filter(entry => entry.scope === 'section' && entry.section === 'repair').map(entry => entry.theme),
}
export const isSectionThemeId = (id: string | undefined) => !!id && sectionThemes.some(theme => theme.id === id)

export const themeCatalog: readonly ExtensionManifest[] = bundledThemeCatalog.map(({ theme }) => ({
  id: theme.id,
  name: theme.name,
  description: theme.description,
  version: theme.version,
  kind: 'theme',
  apiVersion: EXTENSION_API_VERSION,
  capabilities: ['ui'],
}))

assertUniqueExtensionIds(themeCatalog)
