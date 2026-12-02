export type GeoPoint = { lat: number; lng: number }
export type DeliveryAreaShape = 'radius' | 'polygon' | 'places'
export type DeliveryArea = {
  id: string
  label: string
  enabled: boolean
  priority: number
  shape: DeliveryAreaShape
  radiusKm?: number
  polygon?: GeoPoint[]
  cities?: string[]
  provinces?: string[]
  excludeCities?: string[]
}

export const MAX_DELIVERY_AREAS = 30
export const MAX_POLYGON_POINTS = 100
export const MAX_RADIUS_KM = 300
export const IRAN_BOUNDS = { minLat: 25, maxLat: 40, minLng: 44, maxLng: 64 } as const

const text = (value: unknown, max: number) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
  : ''

export function normalizePlaceName(value: unknown): string {
  return text(value, 60).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/^(شهر|استان)(?=[\s\u200c])/, '').replace(/[\u200c\s]+/g, '')
}

export function parseGeoPoint(input: unknown): GeoPoint | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const row = input as Record<string, unknown>
  if (typeof row.lat !== 'number' || typeof row.lng !== 'number') return null
  const lat = row.lat, lng = row.lng
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < IRAN_BOUNDS.minLat || lat > IRAN_BOUNDS.maxLat || lng < IRAN_BOUNDS.minLng || lng > IRAN_BOUNDS.maxLng) return null
  return { lat, lng }
}

function uniqueNames(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const entries = input.slice(0, 100).map((textValue): [string, string] => [normalizePlaceName(textValue), text(textValue, 60)]).filter(([key, value]) => !!key && !!value)
  return [...new Map<string, string>(entries).values()]
}

export function normalizeDeliveryArea(input: unknown): DeliveryArea | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const row = input as Record<string, unknown>
  const id = typeof row.id === 'string' ? row.id.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) : ''
  const label = text(row.label, 80)
  const priority = Number.isFinite(Number(row.priority)) ? Math.max(-1000, Math.min(1000, Math.trunc(Number(row.priority)))) : 0
  const shape: DeliveryAreaShape | null = row.shape === 'radius' || row.shape === 'polygon' || row.shape === 'places' ? row.shape : null
  if (!id || !label || !shape) return null
  if (shape === 'radius') {
    const radiusKm = Number(row.radiusKm)
    if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_RADIUS_KM) return null
    return { id, label, enabled: row.enabled !== false, priority, shape, radiusKm }
  }
  if (shape === 'polygon') {
    if (!Array.isArray(row.polygon) || row.polygon.length < 3 || row.polygon.length > MAX_POLYGON_POINTS) return null
    const polygon = row.polygon.map(parseGeoPoint)
    if (polygon.some(point => !point) || !validPolygon(polygon as GeoPoint[]) || polygonRadiusKm(polygon as GeoPoint[]) > MAX_RADIUS_KM) return null
    return { id, label, enabled: row.enabled !== false, priority, shape, polygon: polygon as GeoPoint[] }
  }
  const cities = uniqueNames(row.cities), provinces = uniqueNames(row.provinces), excludeCities = uniqueNames(row.excludeCities)
  if (!cities.length && !provinces.length) return null
  return { id, label, enabled: row.enabled !== false, priority, shape, cities, provinces, excludeCities }
}

export function normalizeDeliveryAreas(input: unknown): DeliveryArea[] {
  const rows = Array.isArray(input) ? input.slice(0, MAX_DELIVERY_AREAS) : []
  const result = new Map<string, DeliveryArea>()
  for (const row of rows) {
    const area = normalizeDeliveryArea(row)
    if (area && !result.has(area.id)) result.set(area.id, area)
  }
  return [...result.values()].sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const radians = (deg: number) => deg * Math.PI / 180
  const dLat = radians(b.lat - a.lat), dLng = radians(b.lng - a.lng)
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
}

function polygonRadiusKm(polygon: GeoPoint[]) {
  const center = { lat: polygon.reduce((sum, point) => sum + point.lat, 0) / polygon.length, lng: polygon.reduce((sum, point) => sum + point.lng, 0) / polygon.length }
  let max = 0
  for (const point of polygon) max = Math.max(max, distanceKm(center, point))
  return max
}

function orient(a: GeoPoint, b: GeoPoint, c: GeoPoint) {
  return (b.lng - a.lng) * (c.lat - a.lat) - (b.lat - a.lat) * (c.lng - a.lng)
}

function segmentsIntersect(a: GeoPoint, b: GeoPoint, c: GeoPoint, d: GeoPoint) {
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b)
  const within = (x: number, a: number, b: number) => x >= Math.min(a, b) - 1e-10 && x <= Math.max(a, b) + 1e-10
  if (Math.abs(o1) < 1e-10 && within(c.lat, a.lat, b.lat) && within(c.lng, a.lng, b.lng)) return true
  if (Math.abs(o2) < 1e-10 && within(d.lat, a.lat, b.lat) && within(d.lng, a.lng, b.lng)) return true
  if (Math.abs(o3) < 1e-10 && within(a.lat, c.lat, d.lat) && within(a.lng, c.lng, d.lng)) return true
  if (Math.abs(o4) < 1e-10 && within(b.lat, c.lat, d.lat) && within(b.lng, c.lng, d.lng)) return true
  return o1 * o2 < 0 && o3 * o4 < 0
}

function validPolygon(polygon: GeoPoint[]) {
  const unique = new Set(polygon.map(point => `${point.lat}:${point.lng}`))
  if (unique.size < 3) return false
  const area2 = polygon.reduce((sum, point, index) => {
    const next = polygon[(index + 1) % polygon.length]
    return sum + point.lng * next.lat - next.lng * point.lat
  }, 0)
  if (Math.abs(area2) < 1e-12) return false
  for (let i = 0; i < polygon.length; i++) {
    const iNext = (i + 1) % polygon.length
    for (let j = i + 1; j < polygon.length; j++) {
      const jNext = (j + 1) % polygon.length
      if (i === j || iNext === j || jNext === i) continue
      if (segmentsIntersect(polygon[i], polygon[iNext], polygon[j], polygon[jNext])) return false
    }
  }
  return true
}

const cross = (a: GeoPoint, b: GeoPoint, p: GeoPoint) => (p.lng - a.lng) * (b.lat - a.lat) - (p.lat - a.lat) * (b.lng - a.lng)
const onSegment = (a: GeoPoint, b: GeoPoint, p: GeoPoint) => Math.abs(cross(a, b, p)) < 1e-10 && p.lat >= Math.min(a.lat, b.lat) - 1e-10 && p.lat <= Math.max(a.lat, b.lat) + 1e-10 && p.lng >= Math.min(a.lng, b.lng) - 1e-10 && p.lng <= Math.max(a.lng, b.lng) + 1e-10

export function pointInPolygon(point: GeoPoint, polygon: GeoPoint[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i]
    if (onSegment(a, b, point)) return true
    const intersects = ((a.lat > point.lat) !== (b.lat > point.lat)) && point.lng < (b.lng - a.lng) * (point.lat - a.lat) / (b.lat - a.lat) + a.lng
    if (intersects) inside = !inside
  }
  return inside
}

export function areaMatches(area: DeliveryArea, input: { dest?: GeoPoint | null; originPin?: GeoPoint | null; province?: string; city?: string }): boolean {
  if (!area.enabled) return false
  if (area.shape === 'places') {
    if (area.excludeCities?.some(city => normalizePlaceName(city) === normalizePlaceName(input.city))) return false
    const cityMatch = area.cities?.some(city => normalizePlaceName(city) === normalizePlaceName(input.city)) ?? false
    const provinceMatch = area.provinces?.some(province => normalizePlaceName(province) === normalizePlaceName(input.province)) ?? false
    return cityMatch || provinceMatch
  }
  if (!input.dest) return false
  if (area.shape === 'radius') {
    return !!input.originPin && distanceKm(input.originPin, input.dest) <= (area.radiusKm || 0) + 1e-7
  }
  return !!area.polygon && pointInPolygon(input.dest, area.polygon)
}

export function matchedDeliveryAreas(areas: DeliveryArea[], input: { dest?: GeoPoint | null; originPin?: GeoPoint | null; province?: string; city?: string }) {
  return areas.filter(area => areaMatches(area, input)).sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

export function maxPolygonRadiusKm(polygon: GeoPoint[]) { return polygonRadiusKm(polygon) }
export function distanceBetweenKm(a: GeoPoint, b: GeoPoint) { return distanceKm(a, b) }
