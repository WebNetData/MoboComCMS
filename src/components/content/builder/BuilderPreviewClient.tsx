'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createGridPreview, type GridPreview } from './grid-preview'

/**
 * Runs inside the builder's live-preview iframe (/builder-preview/<pageId>).
 *
 * - click → select the section / column / block in the editor
 * - drag a block or section inside the preview → move it
 * - drag a palette item from the editor into the preview → insert it at the drop point
 * - the editor highlights its current selection here
 *
 * It is a client component (not an inline <script>) so it also works when the page
 * streams in or is rendered on the client, and it re-scans the DOM with a
 * MutationObserver instead of relying on timers.
 */

type Incoming =
  | GridPreview
  | { source: 'happ-builder-editor'; type: 'motion'; pageId: string; reduced: boolean; replay?: boolean }
  | { source: 'happ-builder-editor'; type: 'refresh'; pageId: string }
  | { source: 'happ-builder-editor'; type: 'select'; sectionId?: string | null; columnId?: string | null; widgetId?: string | null }
  | { source: 'happ-builder-editor'; type: 'palette-drag'; active: boolean; kind?: 'widget' | 'section'; widgetType?: string; columns?: number }

type DragKind = 'widget' | 'section' | 'new-widget' | 'new-section'

const ID = /^[a-zA-Z0-9_-]{1,64}$/
const safeId = (value: unknown) => (typeof value === 'string' && ID.test(value) ? value : null)

export default function BuilderPreviewClient({ pageId, empty }: { pageId: string; empty: { fa: string; en: string } }) {
  const router = useRouter()
  useEffect(() => {
    // Opened in its own tab (the private preview of a draft), the page is for looking at: tabs, sliders and
    // buttons work as on the site. Selecting, dragging and highlighting only exist inside the editor's frame.
    if (window.parent === window) return
    const doc = document
    const origin = window.location.origin
    const post = (message: Record<string, unknown>) => {
      if (window.parent && window.parent !== window) window.parent.postMessage({ source: 'happ-builder-preview', pageId, ...message }, origin)
    }

    // ---- scroll restore between reloads ----
    const scrollKey = `happ-bp-scroll:${pageId}`
    try {
      const y = Number(sessionStorage.getItem(scrollKey) || 0)
      if (y > 0) requestAnimationFrame(() => window.scrollTo(0, y))
    } catch { /* storage blocked */ }
    let scrollTimer: ReturnType<typeof setTimeout> | undefined
    const onScroll = () => {
      clearTimeout(scrollTimer)
      scrollTimer = setTimeout(() => { try { sessionStorage.setItem(scrollKey, String(window.scrollY)) } catch { /* ignore */ } }, 150)
    }
    window.addEventListener('scroll', onScroll, { passive: true })

    // ---- draggable marking (outermost block / section only) ----
    const markDraggable = () => {
      doc.querySelectorAll<HTMLElement>('[data-bid],[data-sid]').forEach((el) => {
        const isWidget = el.hasAttribute('data-bid')
        const insideWidget = el.parentElement?.closest('[data-bid]')
        const insideSection = !isWidget && el.parentElement?.closest('[data-sid]')
        if (insideWidget || insideSection) return
        if (el.getAttribute('draggable') !== 'true') el.setAttribute('draggable', 'true')
      })
    }
    // Streamed links may still be hydrating. Disable native drag only on the
    // pressed link/image chain, before the browser chooses the drag source.
    const prepareDrag = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-bid],[data-sid]')) return
      event.target.closest('img')?.setAttribute('draggable', 'false')
      event.target.closest('a')?.setAttribute('draggable', 'false')
    }
    let markQueued = false
    const queueMark = () => {
      if (markQueued) return
      markQueued = true
      requestAnimationFrame(() => { markQueued = false; markDraggable(); applySelection() })
    }
    const observer = new MutationObserver(queueMark)
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-pin-cover'] })

    // ---- selection highlight ----
    let selected: { sectionId: string | null; columnId: string | null; widgetId: string | null } = { sectionId: null, columnId: null, widgetId: null }
    let previousCover = ''
    const sample = new URLSearchParams(window.location.search).get('sample') || ''
    const applySelection = (scroll = false) => {
      doc.querySelectorAll('.is-bld-selected').forEach((el) => el.classList.remove('is-bld-selected'))
      const selector = selected.widgetId ? `[data-bid="${selected.widgetId}"]`
        : selected.columnId ? `[data-cid="${selected.columnId}"]`
          : selected.sectionId ? `[data-sid="${selected.sectionId}"]` : ''
      const el = selector ? doc.querySelector(selector) : null
      const map = selected.widgetId && el?.querySelector<HTMLElement>('.bri-map[data-pin-cover]')
      const cover = map ? map.dataset.pinCover || '' : ''
      const key = cover ? selected.widgetId + ':' + cover : ''
      if (key !== previousCover) {
        previousCover = key
        post({ type: 'pin-cover', widgetId: selected.widgetId, sample, cover })
      }
      if (!el) return
      el.classList.add('is-bld-selected')
      if (scroll) {
        const rect = el.getBoundingClientRect()
        if (rect.bottom < 0 || rect.top > window.innerHeight) el.scrollIntoView({ block: 'center', behavior: doc.documentElement.hasAttribute('data-br-reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
      }
    }

    // Use the original row even when a slide caption covers the actual picture.
    function pictureIndex(node: Element) {
      const slide = node.closest('.br-sld.is-on:not([inert])')
      if (slide && !node.closest('[data-bld-copy], a, button')) {
        const value = slide.getAttribute('data-bld-image') ?? slide.querySelector(':scope > img.br-sld-bg')?.getAttribute('data-bld-image')
        if (value && /^(0|[1-9]\d?)$/.test(value)) return Number(value)
      }
      const frame = node.closest('.br-gallery > a, .br-carousel > .br-slide')
      const row = frame?.querySelector(':scope > img[data-bld-image]')?.getAttribute('data-bld-image')
      return row && /^(0|[1-9]\d?)$/.test(row) ? Number(row) : undefined
    }

    // ---- click to select (links never navigate inside the preview) ----
    const onClick = (event: MouseEvent) => {
      const node = event.target as Element | null
      if (!node?.closest) return
      if (node.closest('a')) event.preventDefault()
      const widget = node.closest('[data-bid]')
      const column = node.closest('[data-cid]')
      const section = node.closest('[data-sid]')
      if (!widget && !column && !section) return
      const edit = node.closest<HTMLElement>('.bri-lightbox[open] button[data-gallery-edit]')
      if (edit && widget?.matches('.br-w-filter-gallery') && !widget.parentElement?.closest('[data-bid]')) {
        event.preventDefault()
        event.stopPropagation()
        const row = edit.dataset.galleryRow
        if (!row || !/^(0|[1-9]\d?)$/.test(row)) return
        const thumbnail = widget.querySelector('.bri-photo > img[data-bld-image="' + row + '"]')
        if (!thumbnail || thumbnail.closest('[data-bid]') !== widget) return
        const field = thumbnail.parentElement?.dataset.bldCopy
        const widgetId = widget.getAttribute('data-bid')
        edit.closest('dialog')?.close()
        if (edit.dataset.galleryEdit === 'image') post({ type: 'edit-image', widgetId, index: Number(row) })
        else if (field) post({ type: 'edit-text', widgetId, field })
        return
      }
      // Keep local disclosure controls usable while selecting their owner.
      const tab = node.closest('.br-tabs-list > button[type="button"][role="tab"], .br-fold-item > button[type="button"][aria-expanded], .br-deck-nav > button[type="button"][aria-controls], .br-deck-pager > button[type="button"][aria-controls][data-deck-position]')
      const point = node.closest('.bri-picture > button.bri-pin[type="button"], .bri-detail > button.bri-dismiss[type="button"]')
      const pager = node.closest('nav[data-grid-pages] button[type="button"][data-grid-page], nav[data-grid-pages] button[type="button"][data-grid-page-action], nav[data-grid-pages] input[data-grid-page-jump]')
      const more = node.closest('.br-grid-more > button[type="button"]')
      const photo = node.closest('.bri-collection > .bri-choice > button[type="button"], .bri-collection .bri-photo[type="button"], .bri-collection dialog.bri-lightbox button[type="button"]')
      const film = node.closest('.br-section > button.br-film-toggle[type="button"], .br-section > .br-show-nav > button[type="button"]')
      const menu = node.closest('.br-w-nav [data-builder-menu] button[type="button"][aria-expanded], .br-w-nav [data-mega-section] button[type="button"][aria-expanded]')
      const summary = node.closest('.br-faq > details > summary, .br-acc > details > summary')
      const slideshow = node.closest('.br-slides > button.br-slides-arrow, .br-slides-foot > button.br-slides-pause, .br-slides-dots > button')
      if ((!tab && !point && !pager && !more && !photo && !film && !menu && !summary && !slideshow) || node.closest('a, form')) {
        event.preventDefault()
        event.stopPropagation()
      }
      post({
        type: 'select',
        index: pictureIndex(node),
        sectionId: section?.getAttribute('data-sid') || null,
        columnId: column?.getAttribute('data-cid') || null,
        widgetId: widget?.getAttribute('data-bid') || null,
      })
    }
    // Send identifiers only. The parent checks the live snapshot and reads
    // literal values from the current editor document, never from the message.
    const editContent = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return
      if (event.target.closest('.bri-collection .bri-photo')) return
      const index = pictureIndex(event.target)
      const image = index !== undefined || event.target.matches('img[data-bld-image], .br-img-ph[data-bld-image]')
      const target = image ? event.target : event.target.closest<HTMLElement>('[data-bld-copy]')
      const widget = target?.closest<HTMLElement>('[data-bid]')
      if (!target || !widget || widget.parentElement?.closest('[data-bid]')) return
      event.preventDefault()
      event.stopPropagation()
      if (!image) {
        post({ type: 'edit-text', widgetId: widget.dataset.bid, field: target.getAttribute('data-bld-copy') })
        return
      }
      if (index !== undefined && widget.matches('.br-w-gallery, .br-w-carousel, .br-w-slides')) {
        post({ type: 'edit-image', widgetId: widget.dataset.bid, index })
      } else if (target.getAttribute('data-bld-image') === '' && widget.matches('.br-w-image, .br-w-hero')) {
        post({ type: 'edit-image', widgetId: widget.dataset.bid })
      }
    }
    // Forms inside the preview must never submit.
    const onSubmit = (event: Event) => event.preventDefault()

    // ---- drag & drop ----
    let kind: DragKind | null = null
    let dragEl: HTMLElement | null = null
    let paletteType = ''
    let paletteColumns = 1
    let line: HTMLDivElement | null = null
    let emptyZone: HTMLDivElement | null = null

    const hideLine = () => { line?.remove(); line = null }
    const clearSectionMarks = () => doc.querySelectorAll('.bld-section-over,.bld-section-before,.bld-section-after').forEach((el) => el.classList.remove('bld-section-over', 'bld-section-before', 'bld-section-after'))
    const hasSections = () => !!doc.querySelector('[data-sid]')
    const showEmptyZone = () => {
      if (emptyZone || hasSections()) return
      emptyZone = doc.createElement('div')
      emptyZone.className = 'bld-empty-drop'
      emptyZone.textContent = doc.documentElement.lang === 'fa' ? empty.fa : empty.en
      doc.body.appendChild(emptyZone)
    }
    const hideEmptyZone = () => { emptyZone?.remove(); emptyZone = null }
    const clearDrag = () => {
      kind = null; dragEl = null; paletteType = ''
      hideLine(); clearSectionMarks(); hideEmptyZone()
      doc.body.classList.remove('bld-dragging')
    }

    const cellsOf = (column: Element) => Array.from(column.querySelectorAll('[data-layout-item]'))
      .filter(cell => cell.closest('[data-cid]') === column && !(dragEl && cell.contains(dragEl)))
    const dropIndex = (column: Element, y: number, x: number) => {
      const cells = cellsOf(column)
      const hovered = doc.elementFromPoint(x, y)?.closest('[data-layout-item]')
      const hit = hovered ? cells.indexOf(hovered) : -1
      if (hit >= 0) {
        const rect = cells[hit].getBoundingClientRect()
        return hit + Number(y >= rect.top + rect.height / 2)
      }
      for (let i = 0; i < cells.length; i++) {
        const rect = cells[i].getBoundingClientRect()
        if (y < rect.top + rect.height / 2) return i
      }
      return cells.length
    }
    const showLine = (column: HTMLElement, index: number) => {
      if (getComputedStyle(column).position === 'static') column.style.position = 'relative'
      if (!line) { line = doc.createElement('div'); line.className = 'bld-dline' }
      if (line.parentNode !== column) column.appendChild(line)
      const cells = cellsOf(column)
      const base = column.getBoundingClientRect()
      let top = 0
      if (index < cells.length) top = cells[index].getBoundingClientRect().top - base.top - 2
      else if (cells.length) top = cells[cells.length - 1].getBoundingClientRect().bottom - base.top + 1
      line.style.top = `${Math.max(0, top)}px`
    }
    const columnAt = (node: Element | null) => {
      const column = node?.closest?.('[data-cid]') as HTMLElement | null
      if (!column) return null
      // Columns inside a block (e.g. a saved template) are not drop targets.
      if (column.closest('[data-bid]')) return null
      return column
    }
    const sectionAt = (node: Element | null) => {
      let current = node
      while (current && current !== doc.body) {
        if (current.hasAttribute('data-sid') && !current.parentElement?.closest('[data-bid]')) return current as HTMLElement
        current = current.parentElement
      }
      return null
    }

    const onDragStart = (event: DragEvent) => {
      const el = event.target as HTMLElement | null
      if (!el?.hasAttribute) return
      if (el.hasAttribute('data-bid')) kind = 'widget'
      else if (el.hasAttribute('data-sid')) kind = 'section'
      else return
      dragEl = el
      try { event.dataTransfer?.setData('text/plain', el.getAttribute('data-bid') || el.getAttribute('data-sid') || ''); if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move' } catch { /* ignore */ }
      doc.body.classList.add('bld-dragging')
    }

    const onDragOver = (event: DragEvent) => {
      if (!kind) return
      const node = event.target as Element | null
      if (kind === 'widget' || kind === 'new-widget') {
        const column = columnAt(node)
        if (!column) {
          hideLine()
          if (kind === 'new-widget' && !hasSections()) { event.preventDefault(); showEmptyZone() }
          return
        }
        event.preventDefault()
        try { if (event.dataTransfer) event.dataTransfer.dropEffect = kind === 'widget' ? 'move' : 'copy' } catch { /* ignore */ }
        showLine(column, dropIndex(column, event.clientY, event.clientX))
        return
      }
      const target = sectionAt(node)
      clearSectionMarks()
      if (!target) {
        if (kind === 'new-section' && !hasSections()) { event.preventDefault(); showEmptyZone() }
        return
      }
      if (target === dragEl) return
      event.preventDefault()
      try { if (event.dataTransfer) event.dataTransfer.dropEffect = kind === 'section' ? 'move' : 'copy' } catch { /* ignore */ }
      const rect = target.getBoundingClientRect()
      target.classList.add('bld-section-over', event.clientY > rect.top + rect.height / 2 ? 'bld-section-after' : 'bld-section-before')
    }

    const onDrop = (event: DragEvent) => {
      if (!kind) return
      const node = event.target as Element | null
      if (kind === 'widget' || kind === 'new-widget') {
        const column = columnAt(node)
        if (!column) {
          if (kind === 'new-widget' && !hasSections()) { event.preventDefault(); post({ type: 'insert-widget', widgetType: paletteType, sectionId: null, columnId: null }) }
          clearDrag()
          return
        }
        event.preventDefault(); event.stopPropagation()
        const section = column.closest('[data-sid]')
        // The dragged block is excluded from the cells, matching the model (remove, then insert).
        if (dragEl && node && dragEl.contains(node)) { clearDrag(); return }
        const index = dropIndex(column, event.clientY, event.clientX)
        const parent = node?.closest('[data-layout-parent]')?.getAttribute('data-layout-parent') || null
        if (kind === 'widget' && dragEl) {
          post({ type: 'move-widget', widgetId: dragEl.getAttribute('data-bid'), sectionId: section?.getAttribute('data-sid') || null, columnId: column.getAttribute('data-cid'), index, parent })
        } else {
          post({ type: 'insert-widget', widgetType: paletteType, sectionId: section?.getAttribute('data-sid') || null, columnId: column.getAttribute('data-cid'), index, parent })
        }
        clearDrag()
        return
      }
      const target = sectionAt(node)
      if (!target) {
        if (kind === 'new-section' && !hasSections()) { event.preventDefault(); post({ type: 'insert-section', columns: paletteColumns, toId: null, after: true }) }
        clearDrag()
        return
      }
      if (target === dragEl) { clearDrag(); return }
      event.preventDefault(); event.stopPropagation()
      const rect = target.getBoundingClientRect()
      const after = event.clientY > rect.top + rect.height / 2
      if (kind === 'section' && dragEl) post({ type: 'move-section', fromId: dragEl.getAttribute('data-sid'), toId: target.getAttribute('data-sid'), after })
      else post({ type: 'insert-section', columns: paletteColumns, toId: target.getAttribute('data-sid'), after })
      clearDrag()
    }

    const onDragEnd = () => { if (kind === 'widget' || kind === 'section') clearDrag() }

    // Remove only generated builder motion. A paused entrance could hide its content.
    let replayFrame = 0
    // ---- messages from the editor ----
    const sizing = createGridPreview(doc, safeId)
    window.addEventListener('resize', sizing.clear)
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== window.parent) return
      const data = event.data as Incoming | null
      if (!data || data.source !== 'happ-builder-editor') return
      if (data.type === 'grid-preview') {
        if (data.pageId === pageId) sizing.apply(data)
        return
      }
      if (data.type === 'motion') {
        if (data.pageId !== pageId || typeof data.reduced !== 'boolean') return
        cancelAnimationFrame(replayFrame)
        const replay = data.replay === true && !data.reduced && !matchMedia('(prefers-reduced-motion: reduce)').matches
        doc.documentElement.toggleAttribute('data-br-reduce', data.reduced || replay)
        if (replay) replayFrame = requestAnimationFrame(() => {
          replayFrame = requestAnimationFrame(() => doc.documentElement.removeAttribute('data-br-reduce'))
        })
        return
      }
      if (data.type === 'refresh') { if (data.pageId === pageId) { sizing.clear(); router.refresh() } return }
      if (data.type === 'select') {
        selected = { sectionId: safeId(data.sectionId), columnId: safeId(data.columnId), widgetId: safeId(data.widgetId) }
        applySelection(true)
      } else if (data.type === 'palette-drag') {
        if (!data.active) { clearDrag(); return }
        kind = data.kind === 'section' ? 'new-section' : 'new-widget'
        paletteType = typeof data.widgetType === 'string' ? data.widgetType : ''
        paletteColumns = Math.min(4, Math.max(1, Number(data.columns) || 1))
        dragEl = null
        doc.body.classList.add('bld-dragging')
      }
    }

    // Editor shortcuts keep working while the preview has focus.
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      if (key !== 's' && key !== 'z' && key !== 'y') return
      const target = event.target as HTMLElement | null
      if (key !== 's' && target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      event.preventDefault()
      post({ type: 'key', key, shift: event.shiftKey })
    }

    doc.addEventListener('pointerdown', prepareDrag, true)
    doc.addEventListener('click', onClick, true)
    doc.addEventListener('dblclick', editContent, true)
    doc.addEventListener('submit', onSubmit, true)
    doc.addEventListener('dragstart', onDragStart, true)
    doc.addEventListener('dragover', onDragOver, true)
    doc.addEventListener('drop', onDrop, true)
    doc.addEventListener('dragend', onDragEnd, true)
    doc.addEventListener('keydown', onKey, true)
    window.addEventListener('message', onMessage)
    markDraggable()
    // The bridge can mount before streamed preview content has finished loading.
    let readyFrame = 0
    const announce = () => {
      readyFrame = requestAnimationFrame(() => {
        const specs = Array.from(doc.querySelectorAll<HTMLOptionElement>('[data-bld-specs] > option'))
          .slice(0, 30).map(option => ({ key: option.value, label: option.label }))
        post({ type: 'ready', sample, specs })
      })
    }
    if (doc.readyState === 'complete') announce()
    else window.addEventListener('load', announce, { once: true })

    return () => {
      window.removeEventListener('load', announce)
      cancelAnimationFrame(readyFrame)
      cancelAnimationFrame(replayFrame)
      doc.documentElement.removeAttribute('data-br-reduce')
      observer.disconnect()
      clearTimeout(scrollTimer)
      window.removeEventListener('scroll', onScroll)
      doc.removeEventListener('pointerdown', prepareDrag, true)
      doc.removeEventListener('click', onClick, true)
      doc.removeEventListener('dblclick', editContent, true)
      doc.removeEventListener('submit', onSubmit, true)
      doc.removeEventListener('dragstart', onDragStart, true)
      doc.removeEventListener('dragover', onDragOver, true)
      doc.removeEventListener('drop', onDrop, true)
      doc.removeEventListener('dragend', onDragEnd, true)
      doc.removeEventListener('keydown', onKey, true)
      window.removeEventListener('message', onMessage)
      window.removeEventListener('resize', sizing.clear)
      sizing.clear()
      clearDrag()
    }
  }, [pageId, empty.fa, empty.en, router])

  return null
}
