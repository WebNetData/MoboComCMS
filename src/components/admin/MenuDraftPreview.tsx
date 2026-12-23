'use client'

import { useState, type CSSProperties } from 'react'
import Icon from '@/components/site/Icon'
import { localizeMenu, type PublicMenuLink } from '@/modules/site/config/menus'
import type { SiteLink } from '@/modules/site/config/types'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import MenuLanguageSelect, { type MenuLanguage } from './MenuLanguageSelect'
import styles from './MenuDraftPreview.module.css'

const rootKey = (item: PublicMenuLink) => item.id || item.href + ':' + item.label

export default function MenuDraftPreview({ navigation }: { navigation: SiteLink[] }) {
  const [root, setRoot] = useState('')
  const [wide, setWide] = useState(true)
  const [language, setLanguage] = useState<MenuLanguage>('fa')
  const menu = localizeMenu(navigation, language)
  const selected = menu.find(item => rootKey(item) === root) ?? menu[0]

  return <details className={styles.preview} dir="rtl">
    <summary>پیش‌نمایش منوی هدر</summary>
    {!selected ? <p className="muted">در پیش‌نویس هیچ مورد قابل نمایش وجود ندارد.</p> : <>
      <div className={styles.controls}>
        <MenuLanguageSelect label="زبان پیش‌نمایش" value={language} onChange={setLanguage} />
        <label className="sh-field"><span>مورد اصلی</span>
          <select className="sh-input" lang={languageTag(language)} dir={directionOfLanguage(language)} value={rootKey(selected)} onChange={event => setRoot(event.target.value)}>
            {menu.map(item => <option key={rootKey(item)} value={rootKey(item)}>{item.label || 'بدون عنوان'}</option>)}
          </select>
        </label>
        <div className={styles.devices} role="group" aria-label="اندازهٔ پیش‌نمایش">
          <button type="button" className="btn btn-ghost" aria-pressed={wide} onClick={() => setWide(true)}>دسکتاپ</button>
          <button type="button" className="btn btn-ghost" aria-pressed={!wide} onClick={() => setWide(false)}>موبایل</button>
        </div>
      </div>
      <div lang={languageTag(language)} dir={directionOfLanguage(language)}>
        <MenuBranch selected={selected} wide={wide} />
      </div>
    </>}
  </details>
}

function MenuBranch({ selected, wide }: { selected: PublicMenuLink; wide: boolean }) {
  const nodes = selected.children ?? []
  const mega = wide && selected.menuDisplay === 'mega'
  const columns = mega ? selected.menuColumns ?? 3 : 1
  return <div className={styles.canvas} data-width={wide ? 'desktop' : 'mobile'}>
    <section className={styles.branch} aria-label="نمای چیدمان زیرمنو">
      <header className={styles.branchHeader}>
        <strong>{selected.label || 'بدون عنوان'}</strong>
        {nodes.length > 0 && <small>{mega ? `مگامنو · ${columns.toLocaleString('fa-IR')} ستون` : 'فهرست زیرمنوها'}</small>}
      </header>
      {nodes.length > 0 ? <MenuNodes nodes={nodes} columns={columns} /> : <p className="muted">این مورد زیرمنوی قابل نمایش ندارد.</p>}
    </section>
  </div>
}

function MenuNodes({ nodes, columns }: { nodes: PublicMenuLink[]; columns?: number }) {
  return <ul className={columns ? styles.nodes : styles.nested} style={columns ? { '--menu-preview-columns': columns } as CSSProperties : undefined}>
    {nodes.map(node => <li key={rootKey(node)}>
      <div className={styles.entry}>{node.icon && <Icon name={node.icon} size={18} />}
        <span><b>{node.label || 'بدون عنوان'}</b>{node.description && <small>{node.description}</small>}</span>
      </div>
      {node.children?.length ? <MenuNodes nodes={node.children} /> : null}
    </li>)}
  </ul>
}
