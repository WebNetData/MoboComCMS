'use client'

import { useEffect, useRef, useState } from 'react'
import type { Map as LeafletMap, Marker } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { IRAN_CENTER, PROVINCE_CENTERS } from '@/modules/shipping/domain/shipping'

export type Pin = { lat: number; lng: number } | null

// Open-source map (Leaflet + OpenStreetMap tiles). A self-hosted or local
// tile server can be set with NEXT_PUBLIC_MAP_TILES ({z}/{x}/{y} template).
const TILES = process.env.NEXT_PUBLIC_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const inIran = (lat: number, lng: number) => lat >= 24 && lat <= 40.5 && lng >= 43 && lng <= 64

function listenForPinMove(pin: Marker, onMove: (lat: number, lng: number) => void) {
  function movePin() {
    const point = pin.getLatLng()
    onMove(point.lat, point.lng)
  }
  pin.on('dragend', movePin)
  return () => { pin.off('dragend', movePin) }
}

/**
 * Pick the delivery point on a map: click or drag the pin, or use the
 * device location. Opens on the pin, else on the chosen city (looked up
 * through /api/geo/search), else on the province capital.
 */
export default function LocationPicker({ value, onChange, province, city, street, locale = 'fa' }: { value: Pin; onChange: (pin: Pin) => void; province?: string; city?: string; street?: string; locale?: 'fa' | 'en' }) {
  const L = (fa: string, en: string) => locale === 'en' ? en : fa
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null)
  const marker = useRef<Marker | null>(null)
  const clearDragListener = useRef<(() => void) | null>(null)
  const leaflet = useRef<typeof import('leaflet') | null>(null)
  const change = useRef(onChange)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => { change.current = onChange }, [onChange])

  // Create the map once.
  useEffect(() => {
    let cancelled = false
    void import('leaflet').then((L) => {
      if (cancelled || !box.current || map.current) return
      leaflet.current = L
      const start: [number, number] = value ? [value.lat, value.lng] : PROVINCE_CENTERS[province || ''] || IRAN_CENTER
      const created = L.map(box.current, { center: start, zoom: value ? 16 : province ? 11 : 5, zoomControl: true, attributionControl: true, scrollWheelZoom: false })
      L.tileLayer(TILES, { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>' }).addTo(created)
      created.on('click', (event) => place(event.latlng.lat, event.latlng.lng))
      created.on('focus', () => created.scrollWheelZoom.enable())
      created.on('blur', () => created.scrollWheelZoom.disable())
      map.current = created
      if (value) place(value.lat, value.lng, false)
      setReady(true)
    })
    return () => { cancelled = true; clearMarker(); map.current?.remove(); map.current = null }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function clearMarker() {
    clearDragListener.current?.()
    clearDragListener.current = null
    marker.current?.remove()
    marker.current = null
  }

  function place(lat: number, lng: number, notify = true) {
    const library = leaflet.current, m = map.current
    if (!library || !m) return
    if (!inIran(lat, lng)) { setStatus(L('این نقطه بیرون از ایران است؛ روی آدرس خود بزنید.', 'Choose a delivery location within Iran.')); return }
    const icon = library.divIcon({ className: 'lp-pin', html: '<span></span>', iconSize: [30, 42], iconAnchor: [15, 40] })
    if (marker.current) marker.current.setLatLng([lat, lng])
    else {
      const pin = library.marker([lat, lng], { draggable: true, icon, keyboard: true, title: L('موقعیت تحویل', 'Delivery location') }).addTo(m)
      clearDragListener.current = listenForPinMove(pin, place)
      marker.current = pin
    }
    setStatus('')
    if (notify) change.current({ lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 })
  }

  // Follow the province / city choice until a pin is placed.
  useEffect(() => {
    if (!ready || value || !map.current) return
    const m = map.current
    const center = PROVINCE_CENTERS[province || '']
    if (center) m.flyTo(center, 11, { duration: .6 })
    if (!city?.trim()) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/geo/search?province=${encodeURIComponent(province || '')}&city=${encodeURIComponent(city)}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => { if (data?.center && !marker.current) m.flyTo(data.center, data.zoom || 13, { duration: .6 }) })
        .catch(() => null)
    }, 700)
    return () => { clearTimeout(timer); controller.abort() }
  }, [ready, province, city]) // eslint-disable-line react-hooks/exhaustive-deps

  function locate() {
    if (!navigator.geolocation) { setStatus(L('مرورگر شما موقعیت‌یابی را پشتیبانی نمی‌کند.', 'Your browser cannot share your location.')); return }
    setStatus(L('در حال یافتن موقعیت شما…', 'Finding your location…'))
    navigator.geolocation.getCurrentPosition(
      (position) => { const { latitude, longitude } = position.coords; map.current?.flyTo([latitude, longitude], 17, { duration: .6 }); place(latitude, longitude) },
      () => setStatus(L('دسترسی به موقعیت داده نشد؛ نقطه را روی نقشه انتخاب کنید.', 'Location is unavailable. Choose a point on the map.')),
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  async function findStreet() {
    if (!street?.trim() || !map.current) return
    setStatus(L('در حال جست‌وجوی نشانی…', 'Looking for the address…'))
    const response = await fetch(`/api/geo/search?province=${encodeURIComponent(province || '')}&city=${encodeURIComponent(city || '')}&q=${encodeURIComponent(street)}`).catch(() => null)
    const data = await response?.json().catch(() => null)
    if (data?.center) map.current.flyTo(data.center, data.zoom || 15, { duration: .6 })
    setStatus(data?.source === 'search' ? L('نقشه به نشانی نزدیک شد؛ پین را دقیقاً روی ساختمان بگذارید.', 'Move the pin onto the exact building.') : L('نشانی پیدا نشد؛ پین را روی نقشه بگذارید.', 'Address not found. Place the pin on the map.'))
  }

  return <div className="lp">
    <div className="lp-toolbar">
      <span className="lp-hint">{value ? L('پین را برای جابه‌جایی بکشید یا جای دیگری بزنید.', 'Drag the pin or choose another point.') : L('روی محل دقیق تحویل بزنید تا پین گذاشته شود.', 'Place the pin at the exact delivery location.')}</span>
      <div className="lp-actions">
        {street?.trim() && <button type="button" className="lp-btn" onClick={() => void findStreet()}>{L('یافتن نشانی', 'Find address')}</button>}
        <button type="button" className="lp-btn" onClick={locate}>{L('موقعیت من', 'My location')}</button>
        {value && <button type="button" className="lp-btn" onClick={() => { clearMarker(); change.current(null) }}>{L('حذف پین', 'Remove pin')}</button>}
      </div>
    </div>
    <div ref={box} className="lp-map" role="application" aria-label={L('نقشهٔ انتخاب موقعیت تحویل', 'Delivery location map')} tabIndex={0} />
    <div className="lp-foot" aria-live="polite">{status || (value ? <>{L('موقعیت ثبت شد', 'Location saved')} · <bdi dir="ltr">{value.lat.toFixed(5)}, {value.lng.toFixed(5)}</bdi></> : L('انتخاب موقعیت اختیاری است اما تحویل را سریع‌تر و دقیق‌تر می‌کند.', 'Add a map pin to help the courier find you.'))}</div>
  </div>
}
