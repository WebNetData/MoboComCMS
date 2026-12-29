'use client'

import { useRef, type MouseEvent, type TouchEvent } from 'react'

type Options<T extends HTMLElement> = {
  enabled: boolean
  move: (step: number) => void
  canStart: (target: EventTarget, root: T) => boolean
  guardTap?: boolean
}

/** Move only for intentional single-finger horizontal gestures. */
export function useHorizontalSwipe<T extends HTMLElement>({ enabled, move, canStart, guardTap }: Options<T>) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null)
  const suppressUntil = useRef(0)

  function cancel() { start.current = null }

  function begin(event: TouchEvent<T>) {
    cancel()
    suppressUntil.current = 0
    if (!enabled || event.touches.length !== 1 || !canStart(event.target, event.currentTarget)) return
    const finger = event.touches[0]
    start.current = { id: finger.identifier, x: finger.clientX, y: finger.clientY }
  }

  function finish(event: TouchEvent<T>) {
    const from = start.current
    cancel()
    if (!from || !enabled || event.touches.length || event.changedTouches.length !== 1 || event.defaultPrevented) return
    const finger = event.changedTouches[0]
    const dx = finger.clientX - from.x
    const dy = finger.clientY - from.y
    if (finger.identifier !== from.id || Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy) * 1.5) return
    if (event.currentTarget.ownerDocument.getSelection()?.type === 'Range') return
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    if (guardTap) suppressUntil.current = performance.now() + 500
    move((dx > 0) === rtl ? 1 : -1)
  }

  function guardClick(event: MouseEvent<T>) {
    // Leave a keyboard activation or a fresh tap alone.
    if (!event.detail || performance.now() >= suppressUntil.current) return
    suppressUntil.current = 0
    event.preventDefault()
    event.stopPropagation()
  }

  return { onTouchStart: begin, onTouchCancel: cancel, onTouchEnd: finish, onClickCapture: guardTap ? guardClick : undefined }
}
