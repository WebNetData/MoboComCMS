'use client'

import { useId } from 'react'
import { DEVICES, type MotionEffect, type MotionTiming } from '@/modules/site/domain/builder-motion'
import './motion-devices.css'

type Props = {
  effects: MotionEffect[]
  timing: MotionTiming
  change: (change: Partial<MotionTiming>, history: boolean) => void
  L: (en: string, fa: string) => string
}

type Device = (typeof DEVICES)[number]

const effectLabels: Record<MotionEffect, [string, string]> = {
  motion: ['Entrance', 'حرکت ورود'],
  motionPath: ['Path', 'مسیر حرکت'],
  parallax: ['Parallax', 'پارالاکس'],
  scrollFx: ['Exit', 'حرکت خروج'],
  loop: ['Loop', 'حرکت پیوسته'],
  hover: ['Hover', 'عبور نشانگر'],
  pointer: ['Pointer', 'دنبال‌کردن نشانگر'],
  surface: ['Surface', 'جلوهٔ سطح'],
  textFx: ['Text', 'جلوهٔ متن'],
}

const deviceLabels: Record<Device, [string, string]> = {
  desktop: ['Desktop', 'دسکتاپ'],
  tablet: ['Tablet', 'تبلت'],
  mobile: ['Mobile', 'موبایل'],
}

export default function MotionDevices({ effects, timing, change, L }: Props) {
  const id = useId()
  const globalOff = new Set(timing.disabled)
  const individual = timing.disabledByEffect
  const toggle = (effect: MotionEffect, device: Device, enabled: boolean) => {
    if (globalOff.has(device)) return
    const saved = new Set(individual?.[effect])
    const off = DEVICES.filter(value => value === device ? !enabled : saved.has(value))
    const next = { ...individual }
    if (off.length) next[effect] = off
    else delete next[effect]
    change({ disabledByEffect: Object.keys(next).length ? next : undefined }, true)
  }
  if (!effects.length) return null
  return <details className="bld-motion-devices">
    <summary data-motion-devices="toggle">{timing.breakpoints
      ? L('Widths by effect', 'بازه‌های عرض هر جلوه') : L('Devices by effect', 'دستگاه‌های هر جلوه')}</summary>
    <div className="bld-motion-device-body">
      <small id={`${id}-priority`}>{timing.breakpoints ? L(
        'Turning off a width range above pauses all effects in that range and keeps these choices.',
        'خاموش‌کردن یک بازهٔ عرض در بالا، همهٔ جلوه‌های آن بازه را متوقف می‌کند و انتخاب‌های این جدول را نگه می‌دارد.',
      ) : L(
        'Turning off a device above pauses all its effects and keeps these choices.',
        'خاموش‌کردن دستگاه در بالا، همهٔ جلوه‌های آن را متوقف می‌کند و انتخاب‌های این جدول را نگه می‌دارد.',
      )}</small>
      <table className="bld-motion-device-matrix" aria-label={timing.breakpoints
        ? L('Effects by width', 'جلوه‌ها بر اساس عرض') : L('Effects by device', 'جلوه‌ها بر اساس دستگاه')} aria-describedby={`${id}-priority`}>
        <colgroup><col />{DEVICES.map(device => <col className="bld-motion-device-column" key={device} />)}</colgroup>
        <thead>
          <tr>
            <th scope="col">{L('Effect', 'جلوه')}</th>
            {DEVICES.map(device => <th key={device} id={`${id}-${device}`} scope="col" data-device-off={globalOff.has(device) || undefined}>
              {L(...deviceLabels[device])}
              {globalOff.has(device) && <small>{L('Off', 'خاموش')}</small>}
            </th>)}
          </tr>
        </thead>
        <tbody>
          {effects.map(effect => <tr key={effect}>
            <th id={`${id}-${effect}`} scope="row">{L(...effectLabels[effect])}</th>
            {DEVICES.map(device => {
              const blocked = globalOff.has(device)
              return <td key={device} data-device-off={blocked || undefined}>
                <label className="bld-motion-device-check">
                  <input type="checkbox" data-motion-device={`${effect}-${device}`}
                    aria-labelledby={`${id}-${effect} ${id}-${device}`}
                    checked={!blocked && !individual?.[effect]?.includes(device)} disabled={blocked}
                    onChange={event => toggle(effect, device, event.currentTarget.checked)} />
                </label>
              </td>
            })}
          </tr>)}
        </tbody>
      </table>
      <button type="button" className="btn btn-ghost btn-sm" data-motion-devices="reset"
        disabled={!individual || !Object.keys(individual).length}
        onClick={() => change({ disabledByEffect: undefined }, true)}>
        {L('Reset per-effect choices', 'بازنشانی انتخاب‌های هر جلوه')}
      </button>
    </div>
  </details>
}
