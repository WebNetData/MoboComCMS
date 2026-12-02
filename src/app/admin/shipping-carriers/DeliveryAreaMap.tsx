'use client'

import { useEffect, useRef } from 'react'
import { IRAN_BOUNDS, type GeoPoint } from '@/modules/shipping/domain/delivery-areas'
import { IRAN_CENTER, PROVINCE_CENTERS } from '@/modules/shipping/domain/shipping'
import s from './DeliveryAreaMap.module.css'

type Mode = 'polygon' | 'radius'
const EMPTY_POINTS: GeoPoint[] = []

/** Local Leaflet editor for actual map-click vertices and visible delivery overlays. */
export default function DeliveryAreaMap({ mode, points = EMPTY_POINTS, center, radiusKm = 0, onPoints }: { mode: Mode; points?: GeoPoint[]; center: GeoPoint | null; radiusKm?: number; onPoints?: (points: GeoPoint[]) => void }) {
  const element = useRef<HTMLDivElement>(null)
  const mapRef = useRef<import('leaflet').Map | null>(null)
  const layerRef = useRef<import('leaflet').LayerGroup | null>(null)
  const pointChange = useRef(onPoints)
  const pointsRef = useRef(points)
  useEffect(() => { pointChange.current = onPoints; pointsRef.current = points }, [onPoints, points])

  useEffect(() => {
    let cancelled = false
    void import('leaflet').then(L => {
      if (cancelled || !element.current || mapRef.current) return
      const start = center ? [center.lat, center.lng] as [number, number] : PROVINCE_CENTERS['مازندران'] || IRAN_CENTER
      const map = L.map(element.current, { center: start, zoom: center ? 12 : 5, scrollWheelZoom: false })
      L.tileLayer(process.env.NEXT_PUBLIC_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>' }).addTo(map)
      map.setMaxBounds([[IRAN_BOUNDS.minLat, IRAN_BOUNDS.minLng], [IRAN_BOUNDS.maxLat, IRAN_BOUNDS.maxLng]])
      const layers = L.layerGroup().addTo(map)
      map.on('click', event => {
        if (mode !== 'polygon' || !pointChange.current || pointsRef.current.length >= 100 || event.latlng.lat < IRAN_BOUNDS.minLat || event.latlng.lat > IRAN_BOUNDS.maxLat || event.latlng.lng < IRAN_BOUNDS.minLng || event.latlng.lng > IRAN_BOUNDS.maxLng) return
        pointChange.current([...pointsRef.current, { lat: Math.round(event.latlng.lat * 1e5) / 1e5, lng: Math.round(event.latlng.lng * 1e5) / 1e5 }])
      })
      mapRef.current = map
      layerRef.current = layers
    }).catch(() => undefined)
    return () => { cancelled = true; layerRef.current?.clearLayers(); mapRef.current?.remove(); layerRef.current = null; mapRef.current = null }
  }, [mode, center])

  useEffect(() => {
    let cancelled = false
    void import('leaflet').then(L => {
      if (cancelled || !mapRef.current || !layerRef.current) return
      const map = mapRef.current, layer = layerRef.current
      layer.clearLayers()
      const point = (raw: GeoPoint): [number, number] => [raw.lat, raw.lng]
      if (center && mode === 'radius' && radiusKm > 0) {
        L.circle(point(center), { radius: radiusKm * 1000, color: 'var(--primary)', weight: 2, fillColor: 'var(--primary)', fillOpacity: .12 }).addTo(layer)
        L.circleMarker(point(center), { radius: 7, color: 'var(--bg)', weight: 2, fillColor: 'var(--primary)', fillOpacity: 1 }).bindTooltip('مبدأ فروشگاه').addTo(layer)
      }
      if (points.length) {
        if (points.length >= 3) L.polygon(points.map(point), { color: 'var(--primary)', weight: 2, fillColor: 'var(--primary)', fillOpacity: .16 }).addTo(layer)
        else if (points.length > 1) L.polyline(points.map(point), { color: 'var(--primary)', weight: 2, dashArray: '5 5' }).addTo(layer)
        points.forEach((value, index) => {
          const marker = L.marker(point(value), { draggable: true, keyboard: true, title: `رأس ${index + 1}`, icon: L.divIcon({ className: s.vertexMarker, html: '<span></span>', iconSize: [20, 20], iconAnchor: [10, 10] }) }).bindTooltip(`رأس ${index + 1}`)
          marker.addTo(layer).on('dragend', () => {
            const at = marker.getLatLng()
            if (at.lat < IRAN_BOUNDS.minLat || at.lat > IRAN_BOUNDS.maxLat || at.lng < IRAN_BOUNDS.minLng || at.lng > IRAN_BOUNDS.maxLng) { marker.setLatLng(point(value)); return }
            pointChange.current?.(pointsRef.current.map((current, position) => position === index ? { lat: Math.round(at.lat * 1e5) / 1e5, lng: Math.round(at.lng * 1e5) / 1e5 } : current))
          })
        })
      }
      if (mode === 'radius' && center) map.setView(point(center), Math.max(map.getZoom(), 12))
    }).catch(() => undefined)
    return () => { cancelled = true }
  }, [center, mode, points, radiusKm])

  return <div className={s.wrap}>
    <div ref={element} className={s.map} role="application" aria-label={mode === 'polygon' ? 'نقشهٔ ترسیم محدودهٔ ارسال؛ برای افزودن رأس روی نقشه کلیک کنید' : 'نقشهٔ محدودهٔ شعاعی از مبدأ فروشگاه'} tabIndex={0} />
    <small className={s.caption}>{mode === 'polygon' ? 'برای افزودن رأس روی نقشه کلیک کنید. رأس‌ها و پوشش چندضلعی نمایش داده می‌شوند؛ مختصات را هم می‌توانید پایین صفحه وارد کنید.' : center ? `شعاع ${radiusKm.toLocaleString('fa-IR')} کیلومتر از مبدأ ثبت‌شده نمایش داده شده است.` : 'برای نمایش دایره ابتدا مختصات واقعی مبدأ فروشگاه را انتخاب کنید.'}</small>
  </div>
}
