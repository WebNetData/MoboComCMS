import { languageName, languageTag } from '@/i18n/language-direction'
import { EditionLinks } from '@/i18n/TranslationDocument'

export default function PublicationLanguages({ paths, current, register = true }: { paths: Record<string, string>; current: string; register?: boolean }) {
  const menu = register ? <EditionLinks links={paths} /> : null
  const links = Object.entries(paths).filter(([code]) => code !== 'x-default' && languageTag(code) !== languageTag(current))
  if (!links.length) return menu
  return <nav className="container content-pdf-actions" aria-label={current === 'fa' ? 'زبان این محتوا' : 'Content language'}>
    {menu}
    {links.map(([code, href]) => <a className="btn btn-ghost btn-sm" key={code} href={href} hrefLang={languageTag(code)} lang={languageTag(code)} dir="auto">{languageName(code)}</a>)}
  </nav>
}
