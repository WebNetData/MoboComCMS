'use client'

import { useEffect } from 'react'
import { sectionThemeProbeProperty, type ThemeRuntimeScope } from '@/themes/section-status'

const reported = new Set<ThemeRuntimeScope>()

function report(scope: ThemeRuntimeScope) {
  if (reported.has(scope)) return
  reported.add(scope)
  void fetch('/api/metrics/appearance', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope }),
    credentials: 'omit',
    referrerPolicy: 'origin',
    keepalive: true,
  }).then(response => {
    if (!response.ok) reported.delete(scope)
  }, () => reported.delete(scope))
}

export default function AppearanceRuntimeProbe({ scope }: { scope: ThemeRuntimeScope }) {
  useEffect(() => {
    if (window.top !== window || document.documentElement.dataset.studioPreview === 'on') return

    const packages = scope === 'package-layer'
    const frame = packages ? null : document.querySelector<HTMLElement>(
      `[data-section-theme-target="${scope}"][data-section-theme]`,
    )
    let task = 0
    const scheduleCheck = () => {
      window.cancelAnimationFrame(task)
      task = window.requestAnimationFrame(() => {
        if (packages) {
          const sheet = document.head.querySelector<HTMLStyleElement>('style[data-packages]')?.sheet
          if (!sheet || sheet.disabled) report(scope)
        } else if (frame?.isConnected && getComputedStyle(frame).getPropertyValue(sectionThemeProbeProperty).trim() !== scope) {
          report(scope)
        }
      })
    }

    const observer = new MutationObserver(scheduleCheck)
    if (packages) observer.observe(document.head, { childList: true })
    else if (frame) observer.observe(frame, { attributes: true, attributeFilter: ['style'] })
    scheduleCheck()
    return () => {
      observer.disconnect()
      window.cancelAnimationFrame(task)
    }
  }, [scope])

  return null
}
