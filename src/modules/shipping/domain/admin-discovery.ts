import { latinDigits } from '@/shared/text/digits'
import { ruleOpen, type Carrier, type FreeShippingRule } from './carriers'
import { normalizeDeliveryArea, parseGeoPoint, type DeliveryArea, type GeoPoint } from './delivery-areas'

const fold = (value: string) => latinDigits(value).toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\s\u200c]+/g, '')
const matches = (query: string, values: string[]) => !query || values.some(value => fold(value).includes(query))
const enabled = (state: string, value: boolean) => !state || value === (state === 'enabled')

export function findCarriers(rows: readonly Carrier[], filters: { q: string; state: string; kind: string; pricing: string; coverage: string }) {
  const query = fold(filters.q)
  return rows.filter(row => matches(query, [row.name, row.id]) && enabled(filters.state, row.enabled)
    && (!filters.kind || row.kind === filters.kind)
    && (!filters.pricing || row.pricing === filters.pricing)
    && (!filters.coverage || Boolean(row.areaIds.length || row.excludeAreaIds.length) === (filters.coverage === 'areas')))
}

export function areaConfigured(area: DeliveryArea, origin: GeoPoint | null) {
  return Boolean(normalizeDeliveryArea(area) && (area.shape !== 'radius' || parseGeoPoint(origin)))
}

export function findAreas(rows: readonly DeliveryArea[], filters: { q: string; state: string; shape: string; setup: string; used: string },
  { origin, references }: { origin: GeoPoint | null; references: ReadonlySet<string> }) {
  const query = fold(filters.q)
  return rows.filter(row => matches(query, [row.label, row.id, ...(row.cities ?? []), ...(row.provinces ?? []), ...(row.excludeCities ?? [])])
    && enabled(filters.state, row.enabled) && (!filters.shape || row.shape === filters.shape)
    && (!filters.setup || areaConfigured(row, origin) === (filters.setup === 'ready'))
    && (!filters.used || references.has(row.id) === (filters.used === 'linked')))
}

export function freeRuleWindow(rule: FreeShippingRule, now: Date) {
  if (!rule.enabled) return 'off'
  if (ruleOpen(rule, now)) return 'current'
  if (rule.startsAt && new Date(rule.startsAt) > now && (!rule.endsAt || new Date(rule.endsAt) >= new Date(rule.startsAt))) return 'upcoming'
  return 'closed'
}

export function findFreeRules(rows: readonly FreeShippingRule[], filters: { q: string; window: string; carrier: string; coverage: string; sort: string }, now: Date) {
  const query = fold(filters.q)
  const visible = rows.filter(row => matches(query, [row.label, row.id, ...row.cities])
    && (!filters.window || freeRuleWindow(row, now) === filters.window)
    && (!filters.carrier || !row.carrierIds.length || row.carrierIds.includes(filters.carrier))
    && (!filters.coverage || Boolean(row.areaIds?.length) === (filters.coverage === 'areas')))
  if (filters.sort === 'minimum') visible.sort((a, b) => a.minRial - b.minRial)
  return visible
}

export function readDestinationPoint(lat: string, lng: string) {
  const input = (value: string) => latinDigits(value.trim()).replace(/٫/g, '.')
  const a = input(lat), b = input(lng)
  if (!a && !b) return { valid: true as const, point: null }
  const decimal = /^\d+(?:\.\d+)?$/
  const point = decimal.test(a) && decimal.test(b) ? parseGeoPoint({ lat: Number(a), lng: Number(b) }) : null
  return point ? { valid: true as const, point } : { valid: false as const, point: null }
}

export function readSimulationQuantity(value: string) {
  const digits = latinDigits(value.trim())
  if (!/^\d{1,3}$/.test(digits)) return null
  const n = Number(digits)
  return n >= 1 && n <= 100 ? n : null
}
