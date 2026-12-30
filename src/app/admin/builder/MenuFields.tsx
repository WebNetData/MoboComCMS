import { useState, type ReactNode } from 'react'
import { useSite } from '@/components/site/SiteProvider'
import { useExtensions } from '@/extensions/client/ExtensionProvider'
import { MEGA_SECTIONS, SECTION_LABEL } from '@/modules/navigation/domain/megamenu'
import { MENU_PANEL_LIMIT, menuFields, menuKey, menuLinks, menuPanels, menuSelection, panelTargets,
  type MenuPanel } from '@/modules/site/domain/builder-menu'

type Props = {
  props: Record<string, string>
  L: (en: string, fa: string) => string
  onProp: (key: string, value: string, history?: boolean) => void
  picker: (value: string, change: (id: string) => void) => ReactNode
}

function PanelFields({ props, L, onProp, picker, targets }: Props & { targets: ReturnType<typeof panelTargets> }) {
  const [chosen, choose] = useState('')
  const rows = menuPanels(props)
  const options = new Map(targets.map(link => [menuKey(link), link.label]))
  const unavailable = rows.filter(row => !options.has(row.target))
  const target = options.has(chosen) || rows.some(row => row.target === chosen) ? chosen : ''
  const current = rows.find(row => row.target === target)
  const update = (templateId: string, width: MenuPanel['width'] = current?.width ?? 'mega', after = !!current?.after) => {
    const next = rows.filter(row => row.target !== target)
    if (templateId && target) next.push({ target, templateId, width, ...(after ? { after: true } : {}) })
    onProp('menuPanels', JSON.stringify(next), true)
  }
  if (!options.size && !rows.length) return null
  return <details className="bld-style" data-menu-panels="">
    <summary>{L('Visual menu panels', 'پنل‌های تصویری منو')} · {rows.length}/{MENU_PANEL_LIMIT}</summary>
    <label className="bld-field">
      <span>{L('Menu item', 'گزینهٔ منو')}</span>
      <select className="select" data-menu-target="" value={target} onChange={event => choose(event.target.value)}>
        <option value="">{L('Select an item', 'گزینه‌ای را انتخاب کنید')}</option>
        {targets.map(link => <option key={menuKey(link)} value={menuKey(link)}>
          {link.label}{rows.some(row => row.target === menuKey(link)) ? L(' · Has panel', ' · دارای پنل') : ''}
        </option>)}
        {unavailable.map(row => <option key={row.target} value={row.target}>{L('Unavailable', 'خارج از دسترس')} · {row.target}</option>)}
      </select>
    </label>
    {target && (current || rows.length < MENU_PANEL_LIMIT ? <>
      <label className="bld-field">
        <span>{L('Panel template', 'قالب پنل')}</span>
        {picker(current?.templateId ?? '', id => update(id))}
      </label>
      {current && <label className="bld-field">
        <span>{L('Desktop panel width', 'عرض پنل در دسکتاپ')}</span>
        <select className="select" data-menu-width="" value={current.width}
          onChange={event => update(current.templateId, event.target.value === 'mega' ? 'mega' : 'dropdown')}>
          <option value="mega">{L('Wide panel', 'پنل عریض')}</option>
          <option value="dropdown">{L('Compact dropdown', 'کشویی جمع‌وجور')}</option>
        </select>
      </label>}
      {current && options.get(target) && targets.find(link => menuKey(link) === target)?.children?.length ? <label className="bld-field">
        <span>{L('Template position', 'جای قالب')}</span>
        <select className="select" data-menu-position="" value={current.after ? 'after' : 'before'}
          onChange={event => update(current.templateId, current.width, event.target.value === 'after')}>
          <option value="before">{L('Above links', 'بالای پیوندها')}</option>
          <option value="after">{L('Below links', 'زیر پیوندها')}</option>
        </select>
      </label> : null}
    </> : <p role="status">{L('Remove a panel before adding another.', 'ابتدا یکی از پنل‌ها را بردارید.')}</p>)}
    <small className="muted">{L('Existing links stay in the menu. Choose original links only to remove the template.',
      'پیوندهای فعلی در منو می‌مانند. با انتخاب «فقط پیوندهای اصلی» قالب را بردارید.')}</small>
  </details>
}

export default function MenuFields({ props, L, onProp, picker }: Props) {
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
    {props.menuPanels && <small className="muted">{L('Changing the source or group clears its panel assignments.',
      'با تغییر منبع یا گروه، اتصال پنل‌های این منو پاک می‌شود.')}</small>}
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
      <PanelFields key={source + ':' + root} props={props} L={L} onProp={onProp} picker={picker}
        targets={panelTargets(menuSelection(links, root, []))} />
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
