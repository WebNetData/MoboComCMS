'use client'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { PluginClientModule, PluginProps } from '../types'
import { LanguageFlag, NATIVE_NAMES } from './flags'
import { useTranslationDocument } from '@/i18n/TranslationDocument'
import { isRtlLanguage, offeredTranslationLanguages } from '@/i18n/translation'
import { goToLanguage, useIndexFallbacks, useLanguageLinks, writeTranslation } from '@/i18n/use-language-links'
import { LanguageMenu } from '@/extensions/sdk/language'

// Google Translate website widget, driven by its own `googtrans` cookie:
// choosing a language sets the cookie and reloads, and the widget script is
// only loaded while a translation is active, so Persian visitors never
// download it. The choice lives in the site header (flags, like international
// sites) where the theme offers `site.header-actions`; elsewhere it floats.

const SOURCE = 'fa'
const DISMISS = 'mc-translate-dismissed'
const FAILED_EVENT = 'mc-translation-failed'

type GoogleWindow = Window & { google?: { translate?: { TranslateElement: new (options: object, element: string) => unknown } }; mcTranslateInit?: () => void; __mcTranslatePatched?: boolean }

function readCookie(name: string) {
  return document.cookie.split('; ').find(part => part.startsWith(`${name}=`))?.slice(name.length + 1) || ''
}


/** Translated text nodes confuse React's reconciler; ignore the resulting stale-node errors. */
function patchDomForTranslation() {
  const w = window as GoogleWindow
  if (w.__mcTranslatePatched) return
  w.__mcTranslatePatched = true
  const remove = Node.prototype.removeChild
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child
    return remove.call(this, child) as T
  }
  const insert = Node.prototype.insertBefore
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, reference: Node | null): T {
    if (reference && reference.parentNode !== this) return node
    return insert.call(this, node, reference) as T
  }
}

function loadWidget(languages: string[]) {
  const w = window as GoogleWindow
  if (document.documentElement.hasAttribute('data-translation-failed') || document.getElementById('mc-translate-script')) return
  // The widget's own (hidden) element: the floating button renders it; a page with only the header choice gets one here.
  if (!document.getElementById('mc-translate-element')) { const element = document.createElement('div'); element.id = 'mc-translate-element'; element.hidden = true; document.body.appendChild(element) }
  const script = document.createElement('script')
  script.id = 'mc-translate-script'
  script.src = 'https://translate.google.com/translate_a/element.js?cb=mcTranslateInit'
  script.async = true
  const sourceLanguage = document.documentElement.dataset.sourceLanguage || SOURCE
  let settled = false
  const fail = () => {
    if (settled) return
    settled = true
    window.clearTimeout(timeout)
    const root = document.documentElement
    root.removeAttribute('data-translated')
    root.lang = sourceLanguage
    root.dir = isRtlLanguage(sourceLanguage) ? 'rtl' : 'ltr'
    root.setAttribute('data-translation-failed', 'true')
    script.remove()
    window.dispatchEvent(new Event(FAILED_EVENT))
  }
  const timeout = window.setTimeout(fail, 10_000)
  script.onerror = fail
  w.mcTranslateInit = () => {
    if (settled) return
    try {
      if (!w.google?.translate?.TranslateElement) { fail(); return }
      patchDomForTranslation()
      new w.google.translate.TranslateElement({ pageLanguage: SOURCE, includedLanguages: languages.join(','), autoDisplay: false }, 'mc-translate-element')
      settled = true
      window.clearTimeout(timeout)
    } catch { fail() }
  }
  document.body.appendChild(script)
}

/** The languages offered, the one in use, the browser's language to suggest, and choosing one. */
function useTranslation(settings: PluginProps['settings']) {
  const { scope, target, edition } = useTranslationDocument()
  const available = scope === 'public'
  const links = useLanguageLinks()
  const automatic = available ? offeredTranslationLanguages(settings.languages) : []
  const languages = available ? [...new Set([...Object.keys(links).filter(code => code !== SOURCE),
    ...automatic.map(code => Object.hasOwn(links, code.toLowerCase()) ? code.toLowerCase() : code)])] : []
  const [suggestion, setSuggestion] = useState('')
  const [failed, setFailed] = useState(false)
  const active = edition || (failed ? '' : target)
  const key = automatic.join(',')
  useEffect(() => {
    const onFailure = () => setFailed(true)
    window.addEventListener(FAILED_EVENT, onFailure)
    if (document.documentElement.hasAttribute('data-translation-failed')) onFailure()
    return () => window.removeEventListener(FAILED_EVENT, onFailure)
  }, [])
  useEffect(() => {
    if (!key) return
    if (target) { loadWidget(key.split(',')); return }
    if (edition || settings.suggest === false || readCookie(DISMISS)) return
    const browser = (navigator.languages?.[0] || navigator.language || '').trim()
    if (!browser || browser.toLowerCase().startsWith('fa')) return
    const match = key.split(',').find(code => code.toLowerCase() === browser.toLowerCase()) || key.split(',').find(code => code.split('-')[0] === browser.split('-')[0].toLowerCase())
    if (match) setSuggestion(match)
  }, [target, key, settings.suggest, edition])
  const choose = useCallback((code: string, translateGaps = false) => {
    const next = code || SOURCE
    const path = links[next]
    if (path) {
      // Only carry the widget into shared English views. The proxy also checks the
      // request, session, preview and maintenance state on every document.
      writeTranslation(translateGaps && next === 'en' ? 'en' : '')
      goToLanguage(path)
      return
    }
    writeTranslation(next === SOURCE ? '' : next)
    if (edition && links.fa) goToLanguage(links.fa)
    else window.location.reload()
  }, [links, edition])
  const dismiss = () => { document.cookie = `${DISMISS}=1;path=/;max-age=${60 * 60 * 24 * 90};SameSite=Lax`; setSuggestion('') }
  return { languages, active, suggestion, choose, dismiss, failed, links, automatic }
}

/** Closes a popover on a click outside it or Escape. */
function useDismiss(open: boolean, root: RefObject<HTMLElement | null>, close: (refocus: boolean) => void) {
  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) close(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(true) }
    document.addEventListener('mousedown', onPointer); document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [open, root, close])
}

function GoogleTranslate({ settings }: PluginProps) {
  const { languages, active, suggestion, choose, dismiss } = useTranslation(settings)
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, panel, close)
  if (!languages.length) return null

  return <div className="mc-translate notranslate" translate="no" ref={panel}>
    {suggestion && !active && <div className="mc-translate-suggest" role="dialog" aria-label="Translate">
      <span>This site is in Persian. Translate to {NATIVE_NAMES[suggestion] || suggestion}?</span>
      <button type="button" className="mc-translate-yes" onClick={() => choose(suggestion)}>Translate</button>
      <button type="button" onClick={dismiss} aria-label="No thanks">×</button>
    </div>}
    {/* On a phone the label is hidden; the button keeps its name for screen readers. */}
    <button type="button" className="mc-translate-button" aria-label={active ? NATIVE_NAMES[active] || active : 'Language'} aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen(value => !value)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>
      <span>{active ? NATIVE_NAMES[active] || active : 'Language'}</span>
    </button>
    {open && <div className="mc-translate-menu" role="listbox" aria-label="Language">
      <button type="button" role="option" aria-selected={!active} onClick={() => choose('')}>فارسی <small>Original</small></button>
      {languages.map(code => <button type="button" role="option" aria-selected={active === code} key={code} onClick={() => choose(code)}>{NATIVE_NAMES[code] || code}</button>)}
    </div>}
  </div>
}

function HeaderLanguage({ settings }: PluginProps) {
  const { languages, active, suggestion, choose, dismiss, failed, links, automatic } = useTranslation(settings)
  const { edition, target } = useTranslationDocument()
  const indexes = useIndexFallbacks(links)
  const gapsAllowed = automatic.includes('en') && !!links.en && settings.translate_gaps !== false
  const [fill, setFill] = useState(edition ? target === 'en' : true)
  if (!languages.length) return null
  const current = active || SOURCE
  const fa = current === SOURCE
  const translateGaps = gapsAllowed && fill
  return <LanguageMenu indexes={indexes} current={current} languages={[SOURCE, ...languages]}
    automatic={languages.filter(code => !links[code])}
    choose={code => {
      if (code !== current || failed || (code === 'en' && translateGaps !== (target === 'en'))) choose(code, translateGaps)
    }}
    footer={<>
      {gapsAllowed && <label className="mc-lang-fill">
        <input type="checkbox" checked={fill} onChange={event => setFill(event.target.checked)} />
        {fa ? 'ترجمهٔ متن‌های باقی‌مانده با گوگل در نسخهٔ انگلیسی' : 'Use Google Translate for missing English text'}
      </label>}
      {edition === 'en' && (failed || translateGaps !== (target === 'en')) &&
        <button type="button" className="mc-lang-auto" onClick={() => choose('en', translateGaps)}>{failed ? 'Retry translation' : 'Apply'}</button>}
      {!edition && automatic.includes('en') && links.en &&
        <button className="mc-lang-auto" type="button" lang="fa" dir="rtl" onClick={() => {
          writeTranslation('en')
          window.location.reload()
        }}>ترجمهٔ خودکار همین صفحه به انگلیسی</button>}
      {languages.some(code => !links[code]) && <p className="mc-lang-note">
        {fa ? 'ترجمهٔ خودکار با Google Translate انجام می‌شود.' : 'Automatic translations by Google Translate.'}
      </p>}
    </>}
    suggestion={suggestion && !active && <div className="mc-lang-suggest" role="dialog" aria-label="Translate">
      <LanguageFlag code={suggestion} className="mc-lang-option-flag"/>
      <span lang="en" dir="ltr">This site is in Persian. Read it in {NATIVE_NAMES[suggestion] || suggestion}?</span>
      <button type="button" className="mc-lang-yes" onClick={() => choose(suggestion)}>Translate</button>
      <button type="button" className="mc-lang-no" onClick={dismiss} aria-label="No thanks">×</button>
    </div>} />
}

export const plugin: PluginClientModule = { ui: [
  { slot: 'site.header-actions', Component: HeaderLanguage, order: 5 },
  // Public themes without a header slot keep the floating control.
  { slot: 'site.after-footer', Component: GoogleTranslate, order: 5 },
] }
