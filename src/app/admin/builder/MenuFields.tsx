import { useSite } from '@/components/site/SiteProvider'
import { useExtensions } from '@/extensions/client/ExtensionProvider'
import { MEGA_SECTIONS, SECTION_LABEL } from '@/modules/navigation/domain/megamenu'
import { menuFields, menuKey, menuLinks } from '@/modules/site/domain/builder-menu'

type Props = {
  props: Record<string, string>
  L: (en: string, fa: string) => string
  onProp: (key: string, value: string, history?: boolean) => void
}

export default function MenuFields({ props, L, onProp }: Props) {
  const source = props.menuSource || 'legacy'
  const links = menuLinks(useSite(), source, useExtensions(), L('en', 'fa'))
  const groups = links.filter(link => link.children?.length &&
    links.filter(candidate => menuKey(candidate) === menuKey(link)).length === 1)
  const root = props.menuRoot || ''
  const select = (key: keyof typeof menuFields, label: string, options: [string, string][]) =>
    <label className="bld-field">
      <span>{label}</span>
      <select className="select" data-menu-field={key} value={props[key] ?? options[0][0]}
        onChange={event => onProp(key, event.target.value, true)}>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>

  return <div className="bld-fields" data-menu-fields="">
    {select('menuSource', L('Menu source', 'منبع منو'), [
      ['legacy', L('Original menu', 'منوی قدیمی')],
      ['navigation', L('Main navigation', 'منوی اصلی سایت')],
      ['footer', L('Footer links', 'پیوندهای پاورقی')],
      ['pages', L('Published navigation pages', 'صفحه‌های منتشرشده در منو')],
      ['section', L('Section mega menu', 'مگامنوی بخش')],
    ])}
    {source === 'section' && <>
      {select('menuSection', L('Section', 'بخش'), MEGA_SECTIONS.map(key => [key, L(key.charAt(0).toUpperCase() + key.slice(1), SECTION_LABEL[key])]))}
      <small className="muted">{L('Uses the section’s own menu and search. Disabled menus stay hidden.', 'منو و جست‌وجو از تنظیمات همان بخش می‌آیند. منوی غیرفعال پنهان می‌ماند.')}</small>
    </>}
    {(source === 'navigation' || source === 'footer') && <>
      {(groups.length > 0 || root) && select('menuRoot', L('Show links from', 'نمایش پیوندهای'), [
        ['', L('Entire menu', 'کل منو')],
        ...groups.map((link): [string, string] => [menuKey(link), link.label]),
        ...(root && !groups.some(link => menuKey(link) === root)
          ? [[root, L('Unavailable group', 'گروه در دسترس نیست')] as [string, string]] : []),
      ])}
      {!root && select('menuPages', L('Published navigation pages', 'صفحه‌های منتشرشده در منو'), [
        ['off', L('Leave out', 'اضافه نشوند')], ['on', L('Append to menu', 'افزودن به انتهای منو')],
      ])}
      <small className="muted">{L('Labels and link order follow the site menu.', 'عنوان و ترتیب پیوندها از تنظیمات منوی سایت می‌آیند.')}</small>
    </>}
    {source !== 'legacy' && source !== 'section' && <>
      {select('menuBrand', L('Brand', 'نام سایت'), [['site', L('Use site name', 'نمایش نام سایت')], ['hidden', L('Hide', 'پنهان')]])}
      {select('menuLayout', L('Arrangement', 'چیدمان منو'), [['row', L('Horizontal', 'افقی')], ['column', L('Vertical', 'عمودی')]])}
      {select('menuSkin', L('Link style', 'ظاهر پیوندها'), [
        ['plain', L('Simple', 'ساده')], ['pills', L('Rounded tabs', 'زبانه‌های گرد')], ['underline', L('Underline', 'زیرخط')],
      ])}
      {select('menuCollapse', L('Collapse by available width', 'جمع شدن بر اساس عرض منو'), [
        ['mobile', L('Up to 767 px', 'تا ۷۶۷ پیکسل')], ['tablet', L('Up to 1024 px', 'تا ۱۰۲۴ پیکسل')],
        ['always', L('Always', 'همیشه')], ['never', L('Never', 'هرگز')],
      ])}
      {(['menuTitle', 'menuTitleEn'] as const).map(key => <label key={key} className="bld-field">
        <span>{key === 'menuTitle' ? L('Menu name (Persian)', 'نام منو (فارسی)') : L('Menu name (English)', 'نام منو (انگلیسی)')}</span>
        <input className="input" dir={key === 'menuTitle' ? 'rtl' : 'ltr'} data-menu-field={key}
          maxLength={90} value={props[key] ?? ''} onChange={event => onProp(key, event.target.value)} />
      </label>)}
    </>}
  </div>
}
