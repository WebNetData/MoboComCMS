'use client'

import { useEffect } from 'react'

/** Deep links arrive before the editors have fetched and mounted the saved form. */
export function usePublicationFocus(ready: boolean) {
  useEffect(() => {
    if (!ready) return
    const id = window.location.hash.slice(1)
    if (!/^(?:cms-field-|mx-field-|sa-)[a-zA-Z0-9-]+$|^(?:info|media|download|requirements)$/.test(id)) return
    const frame = window.requestAnimationFrame(() => {
      const field = document.getElementById(id)
      if (!field) return
      field.scrollIntoView({ block: 'start' })
      const control = field.querySelector<HTMLElement>('input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable=true]')
      if (control) control.focus({ preventScroll: true })
      else {
        field.tabIndex = -1
        field.focus({ preventScroll: true })
      }
    })
    return () => window.cancelAnimationFrame(frame)
  }, [ready])
}
