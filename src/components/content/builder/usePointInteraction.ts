'use client'

import { useCallback, useLayoutEffect, useRef, useState, type FocusEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { PointMarker } from '@/modules/site/domain/builder-hotspots'

export function isDisclosure(point?: PointMarker) {
  return !!(point?.detail || point?.activation === 'hover')
}

/** A mouse preview never replaces a pinned card or a keyboard user's link.
 * Keep it open across the gap between a marker and its details. */
export function usePointInteraction(points: PointMarker[]) {
  const figure = useRef<HTMLElement>(null)
  const panel = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const restoring = useRef(false)
  const moveFocus = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [selected, select] = useState<number | null>(() => isDisclosure(points[0]) ? null : 0)
  const [hovered, hover] = useState<number | null>(null)
  const [focused, focus] = useState<number | null>(null)
  const pinned = selected !== null && isDisclosure(points[selected])
  const active = pinned ? selected : focused ?? hovered ?? selected
  const disclosure = active !== null && isDisclosure(points[active])

  const cancelHover = useCallback(() => clearTimeout(timer.current), [])

  const close = useCallback((restore: boolean) => {
    cancelHover()
    hover(null)
    focus(null)
    if (pinned) select(null)
    if (restore) {
      restoring.current = true
      trigger.current?.focus({ preventScroll: true })
      restoring.current = false
    }
  }, [cancelHover, pinned])

  useLayoutEffect(() => cancelHover, [cancelHover])
  useLayoutEffect(() => {
    if (!disclosure) return
    if (moveFocus.current) panel.current?.focus({ preventScroll: true })
    moveFocus.current = false
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !figure.current?.contains(event.target)) close(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const inside = !!figure.current?.contains(document.activeElement)
      if (!inside && (pinned || hovered === null)) return
      event.preventDefault()
      close(inside)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [disclosure, pinned, active, hovered, close])

  function activate(index: number, button: HTMLButtonElement, keyboard: boolean) {
    if (pinned && selected === index) return close(true)
    cancelHover()
    hover(null)
    focus(null)
    trigger.current = button
    moveFocus.current = keyboard && isDisclosure(points[index])
    select(index)
  }

  function enter(index: number, event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== 'mouse' || event.buttons || pinned) return
    cancelHover()
    if (points[index].activation !== 'hover') return hover(null)
    const button = event.currentTarget
    timer.current = setTimeout(() => {
      if (!button.isConnected) return
      hover(index)
    }, 140)
  }

  function preview(index: number, button: HTMLButtonElement) {
    if (restoring.current || pinned || points[index].activation !== 'hover' || !button.matches(':focus-visible')) return
    trigger.current = button
    focus(index)
  }

  function blur(event: FocusEvent<HTMLElement>) {
    if (event.relatedTarget instanceof Node && panel.current?.contains(event.relatedTarget)) return
    focus(null)
  }

  function dismiss() {
    // A close button can also be clicked on a hover-only card.
    if (!pinned && active !== null) trigger.current = figure.current?.querySelectorAll<HTMLButtonElement>('.bri-pin')[active] ?? null
    close(true)
  }

  return { figure, panel, active, disclosure, activate, enter, cancelHover, preview, dismiss,
    onBlur: blur, onPanelFocus: () => { if (!pinned) focus(active) },
    onPointerLeave: () => { cancelHover(); hover(null) } }
}
