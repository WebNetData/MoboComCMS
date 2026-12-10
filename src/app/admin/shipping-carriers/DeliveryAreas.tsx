'use client'

import { useEffect, useState } from 'react'
import LocationPicker, { type Pin } from '@/components/site/LocationPicker'
import { DeskSelect } from '@/components/admin/DeskFilters'
import { ENABLED_FILTER, ShippingFilters, useShippingFilters } from './ShippingFilters'
import DeliveryAreaMap from './DeliveryAreaMap'
import { MAX_DELIVERY_AREAS, MAX_POLYGON_POINTS, type DeliveryArea, type GeoPoint } from '@/modules/shipping/domain/delivery-areas'
import { findAreas, readDestinationPoint } from '@/modules/shipping/domain/admin-discovery'
import s from './DeliveryAreas.module.css'

const idOf = () => `area-${crypto.randomUUID().slice(0, 12)}`
const pointText = (point: GeoPoint) => `${point.lat}, ${point.lng}`
const defaults = { q: '', state: '', shape: '', setup: '', used: '' }
const shapes = [['radius', 'شعاعی'], ['polygon', 'چندضلعی'], ['places', 'شهر و استان']] as const

export default function DeliveryAreas({ originPin, originProvince, originCity, areas, references, onOrigin, onAreas }: { originPin: GeoPoint | null; originProvince: string; originCity: string; areas: DeliveryArea[]; references: ReadonlySet<string>; onOrigin: (pin: GeoPoint | null) => void; onAreas: (areas: DeliveryArea[]) => void }) {
  const [vertexFor, setVertexFor] = useState('')
  const [originLat, setOriginLat] = useState(originPin ? String(originPin.lat) : '')
  const [originLng, setOriginLng] = useState(originPin ? String(originPin.lng) : '')
  const [originError, setOriginError] = useState('')
  const filters = useShippingFilters(defaults)
  useEffect(() => { setOriginLat(originPin ? String(originPin.lat) : ''); setOriginLng(originPin ? String(originPin.lng) : '') }, [originPin?.lat, originPin?.lng])
  const patch = (id: string, value: Partial<DeliveryArea>) => {
    filters.keepVisible(id)
    onAreas(areas.map(area => area.id === id ? { ...area, ...value } : area))
  }
  const matched = new Set(findAreas(areas, filters.values, { origin: originPin, references }).map(area => area.id))
  function add(shape: DeliveryArea['shape']) {
    if (areas.length >= MAX_DELIVERY_AREAS) return
    filters.reset()
    const label = shape === 'radius' ? 'پیک نزدیک فروشگاه' : shape === 'polygon' ? 'محدودهٔ نقشه' : 'شهرهای منتخب'
    onAreas([...areas, { id: idOf(), label, enabled: false, priority: 10, shape, ...(shape === 'radius' ? { radiusKm: 5 } : shape === 'polygon' ? { polygon: [] } : { cities: [], provinces: [], excludeCities: [] }) }])
  }
  function setShape(area: DeliveryArea, shape: DeliveryArea['shape']) {
    patch(area.id, { shape, ...(shape === 'radius' ? { radiusKm: 5, polygon: undefined, cities: undefined, provinces: undefined, excludeCities: undefined } : shape === 'polygon' ? { polygon: [], radiusKm: undefined, cities: undefined, provinces: undefined, excludeCities: undefined } : { cities: [], provinces: [], excludeCities: [], radiusKm: undefined, polygon: undefined }) })
  }
  return <section className="sa-card sa-form" aria-labelledby="cr-areas-title">
    <header className="sa-card-head"><div><h2 id="cr-areas-title">مبدأ فروشگاه و محدوده‌های ارسال</h2><small>پیک شعاعی از همین مبدأ سنجیده می‌شود؛ بدون نقطهٔ واقعی، روش جغرافیایی فعال نمی‌شود.</small></div></header>
    <div className={s.originGrid}>
      <label className="sa-field"><span>عرض جغرافیایی مبدأ</span><input className="input num" dir="ltr" inputMode="decimal" min="25" max="40" step="0.00001" value={originLat} onChange={event => setOriginLat(event.target.value)} placeholder="۲۵ تا ۴۰" /></label>
      <label className="sa-field"><span>طول جغرافیایی مبدأ</span><input className="input num" dir="ltr" inputMode="decimal" min="44" max="64" step="0.00001" value={originLng} onChange={event => setOriginLng(event.target.value)} placeholder="۴۴ تا ۶۴" /></label>
      <button className="btn btn-ghost" type="button" onClick={() => { const { point } = readDestinationPoint(originLat, originLng); if (point) { onOrigin(point); setOriginError('') } else setOriginError('عرض باید بین ۲۵ تا ۴۰ و طول بین ۴۴ تا ۶۴ باشد.') }}>ثبت مختصات مبدأ</button>
      {originError && <p className="sa-notice is-error" role="alert">{originError}</p>}
      {originPin && <button className="sa-link is-danger" type="button" onClick={() => onOrigin(null)}>پاک‌کردن مبدأ</button>}
    </div>
    <fieldset className={s.map}><legend>انتخاب مبدأ روی نقشه</legend><LocationPicker value={originPin} onChange={onOrigin} city={originCity} province={originProvince} /><p className="sa-hint">نقطهٔ فروشگاه را دقیقاً روی نقشه بزنید یا مختصات را با صفحه‌کلید وارد کنید. نقشه فقط برای انتخاب نقطه است و شهر یا موقعیت فرضی ذخیره نمی‌کند.</p></fieldset>
    {!!areas.length && <ShippingFilters label="فیلترهای محدودهٔ تحویل" search="نام محدوده، شهر یا استان" value={filters.values.q} onSearch={filters.change('q')} count={matched.size}>
      <DeskSelect label="وضعیت محدوده" value={filters.values.state} onChange={filters.change('state')} options={ENABLED_FILTER} />
      <DeskSelect label="نوع پوشش" value={filters.values.shape} onChange={filters.change('shape')} options={[['', 'همه'], ...shapes]} />
      <DeskSelect label="آمادگی پوشش" value={filters.values.setup} onChange={filters.change('setup')} options={[['', 'همه'], ['ready', 'پوشش کامل'], ['missing', 'نیازمند تکمیل']]} />
      <DeskSelect label="استفاده از محدوده" value={filters.values.used} onChange={filters.change('used')} options={[['', 'همه'], ['linked', 'متصل به روش یا قاعده'], ['unused', 'بدون اتصال']]} />
    </ShippingFilters>}
    {!areas.length && <p className="sa-empty">هنوز محدوده‌ای تعریف نشده است. ارسال جغرافیایی تنها پس از ثبت محدوده و ذخیرهٔ تنظیمات قابل استفاده خواهد بود.</p>}
    {!!areas.length && !matched.size && !areas.some(area => area.id === filters.editing) && <p className="sa-empty">محدوده‌ای با این فیلترها پیدا نشد.</p>}
    <ol className={s.areaList}>{areas.map((area, index) => (matched.has(area.id) || area.id === filters.editing) && <li className={s.area} key={area.id}>
      <header className={s.areaHead}><label className="sa-check"><input type="checkbox" checked={area.enabled} onChange={event => patch(area.id, { enabled: event.target.checked })} /><b>{area.label || 'محدودهٔ بدون نام'}</b></label><button className="sa-link is-danger" type="button" aria-label={`حذف ${area.label}`} onClick={() => onAreas(areas.filter(item => item.id !== area.id))}>حذف محدوده</button></header>
      {!matched.has(area.id) && <small className="sa-sub">در حال ویرایش، خارج از فیلتر</small>}
      <div className="sa-grid">
        <label className="sa-field"><span>نام محدوده</span><input className="input" value={area.label} maxLength={80} onChange={event => patch(area.id, { label: event.target.value })} /></label>
        <label className="sa-field"><span>اولویت (عدد بالاتر زودتر بررسی می‌شود)</span><input className="input num" type="number" min={-1000} max={1000} value={area.priority} onChange={event => patch(area.id, { priority: Number(event.target.value) || 0 })} /></label>
        <label className="sa-field"><span>شکل پوشش</span><select className="select" value={area.shape} onChange={event => setShape(area, event.target.value as DeliveryArea['shape'])}><option value="radius">شعاع از مبدأ فروشگاه</option><option value="polygon">چندضلعی روی نقشه</option><option value="places">شهر و استان</option></select></label>
      {area.shape === 'radius' && <><label className="sa-field"><span>شعاع (کیلومتر)</span><input className="input num" type="number" min="0.1" max="300" step="0.1" value={area.radiusKm || ''} onChange={event => patch(area.id, { radiusKm: Number(event.target.value) || 0 })} /></label><DeliveryAreaMap mode="radius" center={originPin} radiusKm={area.radiusKm || 0} /></>}
        {area.shape === 'places' && <>
          <label className="sa-field"><span>شهرها (با ویرگول)</span><input className="input" value={(area.cities || []).join('، ')} onChange={event => patch(area.id, { cities: event.target.value.split(/[،,]/).map(value => value.trim()).filter(Boolean) })} /></label>
          <label className="sa-field"><span>استان‌ها (با ویرگول)</span><input className="input" value={(area.provinces || []).join('، ')} onChange={event => patch(area.id, { provinces: event.target.value.split(/[،,]/).map(value => value.trim()).filter(Boolean) })} /></label>
          <label className="sa-field"><span>مستثنا کردن شهرها</span><input className="input" value={(area.excludeCities || []).join('، ')} onChange={event => patch(area.id, { excludeCities: event.target.value.split(/[،,]/).map(value => value.trim()).filter(Boolean) })} /></label>
        </>}
      </div>
      {area.shape === 'polygon' && <fieldset className={s.polygon}><legend>رئوس محدوده · {area.polygon?.length || 0} نقطه</legend>
        <p className="sa-hint">روی نقشه نقطه‌ها را یکی‌یکی انتخاب و اضافه کنید؛ اگر نقشه در دسترس نبود مختصات هر رأس را با صفحه‌کلید وارد کنید. حداقل سه نقطه لازم است.</p>
        <DeliveryAreaMap mode="polygon" center={originPin} points={area.polygon || []} onPoints={polygon => patch(area.id, { polygon })} />
        <div className={s.polygonAdd}><button className="btn btn-ghost" type="button" disabled={!area.polygon?.length} onClick={() => patch(area.id, { polygon: (area.polygon || []).slice(0, -1) })}>بازگردانی آخرین رأس</button><button className="btn btn-ghost" type="button" disabled={!area.polygon?.length} onClick={() => patch(area.id, { polygon: [] })}>پاک‌کردن چندضلعی</button><button className="sa-link" type="button" onClick={() => setVertexFor(value => value ? '' : area.id)}>ورود عددی رأس</button></div>
        {vertexFor === area.id && <ManualVertex area={area} onAdd={point => patch(area.id, { polygon: [...(area.polygon || []), point] })} />}
        {!!area.polygon?.length && <ol className={s.vertices}>{area.polygon.map((point, pointIndex) => <li key={`${point.lat}:${point.lng}:${pointIndex}`}><span>رأس {pointIndex + 1}</span><bdi dir="ltr">{pointText(point)}</bdi><button type="button" className="sa-link is-danger" aria-label={`حذف رأس ${pointIndex + 1}`} onClick={() => patch(area.id, { polygon: area.polygon?.filter((_, at) => at !== pointIndex) })}>حذف</button></li>)}</ol>}
      </fieldset>}
      <small className="sa-hint">ردیف {index + 1} در تنظیمات · محدودهٔ فعال‌نشده در قیمت‌گذاری استفاده نمی‌شود.</small>
    </li>)}</ol>
    <div className={s.areaAdd}><button className="btn btn-ghost" type="button" disabled={areas.length >= MAX_DELIVERY_AREAS} onClick={() => add('radius')}>+ محدودهٔ شعاعی</button><button className="btn btn-ghost" type="button" disabled={areas.length >= MAX_DELIVERY_AREAS} onClick={() => add('polygon')}>+ محدودهٔ نقشه</button><button className="btn btn-ghost" type="button" disabled={areas.length >= MAX_DELIVERY_AREAS} onClick={() => add('places')}>+ شهر و استان</button><small>{areas.length.toLocaleString('fa-IR')} از {MAX_DELIVERY_AREAS.toLocaleString('fa-IR')} محدوده</small></div>
  </section>
}

function ManualVertex({ area, onAdd }: { area: DeliveryArea; onAdd: (point: GeoPoint) => void }) {
  const [lat, setLat] = useState(''), [lng, setLng] = useState(''), [error, setError] = useState('')
  return <form className={s.manualPoint} onSubmit={event => { event.preventDefault(); const { point } = readDestinationPoint(lat, lng); if (!point || (area.polygon?.length || 0) >= MAX_POLYGON_POINTS) { setError('مختصات باید در محدودهٔ ایران و تعداد رأس‌ها حداکثر ۱۰۰ باشد.'); return } onAdd(point); setLat(''); setLng(''); setError('') }}>
    <label className="sa-field"><span>عرض جغرافیایی</span><input className="input num" dir="ltr" inputMode="decimal" value={lat} onChange={event => setLat(event.target.value)} placeholder="۲۵ تا ۴۰" required /></label><label className="sa-field"><span>طول جغرافیایی</span><input className="input num" dir="ltr" inputMode="decimal" value={lng} onChange={event => setLng(event.target.value)} placeholder="۴۴ تا ۶۴" required /></label><button className="btn btn-ghost" type="submit">افزودن رأس</button>{error && <p className="sa-notice is-error" role="alert">{error}</p>}
  </form>
}
