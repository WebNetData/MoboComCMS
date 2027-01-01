'use client'

import { useState } from 'react'
import { DEVICE_TIMES, DEVICES, LOOP_MS, motionDisabled, timeFields, type MotionTiming, type TimeField } from '@/modules/site/domain/builder-motion'
import type { AdvancedStyle } from '@/modules/site/domain/builder-style'
import TimingNumber from './TimingNumber'

type Device = typeof DEVICES[number]
type Props = {
  style: AdvancedStyle
  timing: MotionTiming
  change: (patch: Partial<MotionTiming>, history?: boolean) => void
  L: (en: string, fa: string) => string
}

const labels: Record<TimeField, [string, string]> = {
  duration: ['Entrance duration', 'مدت ورود'],
  delay: ['Entrance delay', 'تأخیر ورود'],
  loopDuration: ['Time per cycle', 'مدت هر دور'],
  hoverDuration: ['Hover transition', 'زمان تغییر با عبور نشانگر'],
}

export default function DeviceTiming({ style, timing, change, L }: Props) {
  const [device, select] = useState<Device>('mobile')
  const fields = timeFields(style, timing)
  if (!fields.length) return null
  const names = { desktop: L('Desktop', 'دسکتاپ'), tablet: L('Tablet', 'تبلت'), mobile: L('Mobile', 'موبایل') }
  const inherited = {
    duration: timing.duration ?? 600, delay: timing.delay ?? 0,
    loopDuration: timing.loopDuration ?? (style.loop && LOOP_MS[style.loop]), hoverDuration: timing.hoverDuration ?? 250,
  }
  const current = timing.byDevice?.[device]
  const set = (field: TimeField, value?: number) => {
    change({ byDevice: { ...timing.byDevice, [device]: { ...current, [field]: value } } }, value === undefined)
  }
  const reset = () => {
    const byDevice = { ...timing.byDevice }
    delete byDevice[device]
    change({ byDevice }, true)
  }
  return <details className="bld-motion-breakpoints bld-width-limits" data-device-timing="">
    <summary>{L('Timing by device', 'زمان‌بندی جدا برای هر دستگاه')}</summary>
    <div className="bld-motion-stack">
      <label className="bld-field">
        <span>{L('Device', 'دستگاه')}</span>
        <select className="select" data-motion-field="device" value={device}
          onChange={event => select(DEVICES.find(d => d === event.currentTarget.value) ?? 'mobile')}>
          {DEVICES.map(d => <option key={d} value={d}>{names[d]}{timing.byDevice?.[d] && L(' · custom', ' · اختصاصی')}</option>)}
        </select>
      </label>
      <small>{L('Leave a field empty to follow the general time shown in it.',
        'برای پیروی از زمان عمومی که در کادر نمایش داده می‌شود، مقدار را خالی بگذارید.')}</small>
      <div className="bld-motion-pair" key={device}>
        {fields.map(field => {
          const { min, max, effect } = DEVICE_TIMES[field]
          const off = motionDisabled(timing, effect, device)
          return <TimingNumber key={field} field={'device-' + field} label={L(...labels[field]) + (off ? L(' · off', ' · خاموش') : '')}
            min={min} max={max} unit="ms" value={current?.[field]} inherit={inherited[field]}
            onChange={value => set(field, value)} onClear={() => set(field)} />
        })}
      </div>
      <button className="btn btn-ghost btn-sm" data-motion-field="device-reset" type="button" disabled={!current} onClick={reset}>
        {L('Reset this device', 'بازنشانی همین دستگاه')}
      </button>
    </div>
  </details>
}
