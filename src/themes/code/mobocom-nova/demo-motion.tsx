'use client'

import { useEffect, useRef } from 'react'
import { createConstellation } from './constellation'

const PREFERENCES = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
const SURFACE = '[data-nova-pointer]'
const GLOW_VARS = ['--nova-spot-x', '--nova-spot-y', '--nova-tilt-x', '--nova-tilt-y', '--nova-shift-x', '--nova-shift-y']
const clamp = (x: number) => Math.min(1, Math.max(0, x))
type Position = { x: number; y: number }

function resetSurface(surface: HTMLElement | null) {
  if (!surface) return
  surface.removeAttribute('data-nova-active')
  for (const property of GLOW_VARS) surface.style.removeProperty(property)
}

function moveSurface(surface: HTMLElement, rect: DOMRect, pointer: Position) {
  if (!rect.width || !rect.height) return
  const x = clamp((pointer.x - rect.left) / rect.width)
  const y = clamp((pointer.y - rect.top) / rect.height)
  const kind = surface.dataset.novaPointer
  surface.dataset.novaActive = ''
  if (kind === 'spot') {
    surface.style.setProperty('--nova-spot-x', `${(x * rect.width).toFixed(1)}px`)
    surface.style.setProperty('--nova-spot-y', `${(y * rect.height).toFixed(1)}px`)
  } else if (kind === 'magnet') {
    surface.style.setProperty('--nova-shift-x', `${((x - .5) * 8).toFixed(1)}px`)
    surface.style.setProperty('--nova-shift-y', `${((y - .5) * 6).toFixed(1)}px`)
  } else {
    const strength = kind === 'stack' ? 22 : 12
    surface.style.setProperty('--nova-tilt-x', `${((.5 - y) * strength).toFixed(1)}deg`)
    surface.style.setProperty('--nova-tilt-y', `${((x - .5) * strength).toFixed(1)}deg`)
  }
}

export default function DemoMotion() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    const section = element?.closest<HTMLElement>('[data-nova-field]')
    const home = section?.closest<HTMLElement>('.nova-demo-home')
    if (!element || !section || !home) return
    const layer = element
    const hero = section

    const preference = window.matchMedia(PREFERENCES)
    const context = layer.getContext('2d')
    const field = context ? createConstellation(context) : null
    const viewport = { visible: false, dark: document.documentElement.dataset.theme === 'dark' }
    let active: HTMLElement | null = null
    let pending: HTMLElement | null = null
    let bounds: DOMRect | null = null
    let fieldBounds: DOMRect | null = null
    let pointer: Position | null = null
    let overHero = false
    let fieldUntil = 0
    let frame = 0
    let size = { width: 0, height: 0 }

    const allowed = () => preference.matches && !document.hidden
    function schedule() {
      if (!frame && allowed()) frame = requestAnimationFrame(update)
    }

    function update(time: number) {
      frame = 0
      if (!allowed()) return
      const target = pending?.isConnected ? pending : null
      const nextBounds = target ? (active === target ? bounds : null) || target.getBoundingClientRect() : null
      const heroBounds = overHero && viewport.visible ? fieldBounds || layer.getBoundingClientRect() : null

      if (active !== target) resetSurface(active)
      active = target
      bounds = nextBounds
      fieldBounds = heroBounds
      if (active && bounds && pointer) moveSurface(active, bounds, pointer)
      if (field && viewport.visible && time <= fieldUntil) {
        const local = pointer && heroBounds ? { x: pointer.x - heroBounds.left, y: pointer.y - heroBounds.top } : null
        field.paint(time, local, viewport.dark)
        schedule()
      }
    }

    function move(event: PointerEvent) {
      if (!allowed() || event.pointerType !== 'mouse') return
      const hit = event.target instanceof Element ? event.target : null
      const wasOverHero = overHero
      pending = hit?.closest<HTMLElement>(SURFACE) || null
      pointer = { x: event.clientX, y: event.clientY }
      overHero = !!hit && hero.contains(hit)
      if (overHero || wasOverHero) fieldUntil = performance.now() + (overHero ? 960 : 380)
      if (pending !== active || pending || overHero || wasOverHero) schedule()
    }

    function leave() {
      pending = null
      pointer = null
      const wasOverHero = overHero
      overHero = false
      if (wasOverHero) fieldUntil = performance.now() + 380
      schedule()
    }

    function stop() {
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      fieldUntil = 0
      resetSurface(active)
      active = pending = null
      bounds = fieldBounds = null
      pointer = null
      overHero = false
    }

    function preferenceChanged() {
      hero.toggleAttribute('data-nova-visible', viewport.visible && !document.hidden)
      if (!allowed()) {
        stop()
        layer.removeAttribute('data-nova-painted')
      } else if (viewport.visible) {
        field?.resize(size.width, size.height)
        fieldUntil = performance.now() + 120
        schedule()
      }
    }

    const resize = new ResizeObserver(([entry]) => {
      bounds = fieldBounds = null
      size = entry.contentRect
      if (!allowed() || !field) return
      field.resize(size.width, size.height)
      fieldUntil = performance.now() + 120
      schedule()
    })
    const visibility = new IntersectionObserver(([entry]) => {
      viewport.visible = entry.isIntersecting
      hero.toggleAttribute('data-nova-visible', viewport.visible)
      if (viewport.visible && allowed()) {
        const { width, height } = size.width > 0 ? size : entry.boundingClientRect
        field?.resize(width, height)
        fieldUntil = performance.now() + 120
        schedule()
      } else {
        fieldUntil = 0
      }
    })
    const invalidate = () => { bounds = fieldBounds = null }
    const theme = new MutationObserver(() => {
      viewport.dark = document.documentElement.dataset.theme === 'dark'
      if (viewport.visible) {
        fieldUntil = performance.now() + 120
        schedule()
      }
    })

    resize.observe(layer)
    visibility.observe(layer)
    theme.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    home.addEventListener('pointermove', move, { passive: true })
    home.addEventListener('pointerleave', leave)
    home.addEventListener('pointercancel', leave)
    window.addEventListener('scroll', invalidate, { passive: true, capture: true })
    preference.addEventListener('change', preferenceChanged)
    document.addEventListener('visibilitychange', preferenceChanged)
    return () => {
      stop()
      resize.disconnect()
      visibility.disconnect()
      theme.disconnect()
      home.removeEventListener('pointermove', move)
      home.removeEventListener('pointerleave', leave)
      home.removeEventListener('pointercancel', leave)
      window.removeEventListener('scroll', invalidate, true)
      preference.removeEventListener('change', preferenceChanged)
      document.removeEventListener('visibilitychange', preferenceChanged)
      layer.removeAttribute('data-nova-painted')
      hero.removeAttribute('data-nova-visible')
    }
  }, [])

  return <canvas className="demo-constellation" ref={canvas} aria-hidden="true" />
}
