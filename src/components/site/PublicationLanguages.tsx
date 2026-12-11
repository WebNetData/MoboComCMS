import { languageName, languageTag } from '@/i18n/language-direction'

export default function PublicationLanguages({ paths, current }: { paths: Record<string, string>; current: string }) {
  const links = Object.entries(paths).filter(([code]) => code !== 'x-default' && languageTag(code) !== languageTag(current))
  if (!links.length) return null
  return <nav className="container content-pdf-actions" aria-label={current === 'fa' ? 'زبان این محتوا' : 'Content language'}>
    {links.map(([code, href]) => <a className="btn btn-ghost btn-sm" key={code} href={href} hrefLang={languageTag(code)} lang={languageTag(code)}>{languageName(code)}</a>)}
  </nav>
}
