import type { ServedPopup } from '@/modules/popups/domain/popups'

/** One listener per trigger kind for the active page. Stop all listeners when a candidate wins. */
export function observePopupTriggers(rows: ServedPopup[], activate: (row: ServedPopup) => void) {
  const events = new AbortController()
  const { signal } = events
  const clicks = rows.filter(row => row.trigger?.kind === 'click')
  if (clicks.length) document.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null
    if (!anchor || anchor.hasAttribute('download') || anchor.hasAttribute('target')) return
    const match = clicks.find(row => row.trigger?.kind === 'click' && row.trigger.anchor === anchor.getAttribute('href'))
    if (match) { event.preventDefault(); activate(match) }
  }, { signal, capture: true })

  const exit = rows.find(row => row.trigger?.kind === 'exit')
  if (exit && window.matchMedia('(any-pointer: fine)').matches) {
    document.addEventListener('mouseout', event => {
      if (!event.relatedTarget && event.clientY <= 0 && !document.hidden) activate(exit)
    }, { signal })
  }

  const scroll = rows.filter(row => row.trigger?.kind === 'scroll')
  if (scroll.length) {
    const check = () => {
      const height = document.documentElement.scrollHeight - window.innerHeight
      if (height <= 0 || document.hidden) return
      const position = window.scrollY * 100 / height
      const match = scroll.find(row => row.trigger?.kind === 'scroll' && position >= row.trigger.percent)
      if (match) activate(match)
    }
    window.addEventListener('scroll', check, { passive: true, signal })
    check()
  }
  return () => events.abort()
}
