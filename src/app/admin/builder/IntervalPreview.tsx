'use client'

import { useState } from 'react'
import type { KitInterval } from '@/modules/site/domain/builder-style-ranges'
import { intervalWidths } from './preview-width'

type Props = {
  intervals?: KitInterval[]
  width: number
  onWidth: (width: number) => void
  L: (en: string, fa: string) => string
}

export default function IntervalPreview({ intervals, width, onWidth, L }: Props) {
  const [group, setGroup] = useState('')
  if (!intervals?.length) return null
  const format = (n: number) => n.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  const groups = intervals.map(({ name, min, max }) => ({
    name, min, max, widths: intervalWidths(min, max),
  }))
  const active = groups.find(item => item.name === group && item.widths.includes(width))
  return <select className="select" data-interval-preview=""
    aria-label={L('Preview saved interval boundaries in pixels', 'پیش‌نمایش مرزهای بازه‌های ذخیره‌شده به پیکسل')}
    value={active ? group + ':' + width : ''}
    onChange={event => {
      const option = event.currentTarget.selectedOptions[0]
      if (!option?.dataset.group) return
      setGroup(option.dataset.group)
      onWidth(Number(option.dataset.width))
    }}>
    <option disabled value="">{L('Saved intervals', 'بازه‌های ذخیره‌شده')}{Number.isFinite(width) && ' · ' + format(width)}</option>
    {groups.map(({ name, min, max, widths }) =>
      <optgroup key={name} label={name + ' · ' + format(min) + '–' + format(max)}>
        {widths.map(value => {
          const position = value < min ? L('Before', 'قبل از شروع') : value > max ? L('After', 'بعد از پایان')
            : min === max ? L('Only width', 'تک‌عرض') : value === min ? L('Start', 'شروع')
            : value === max ? L('End', 'پایان') : L('Inside', 'داخل بازه')
          return <option key={value} value={name + ':' + value} data-group={name} data-width={value}>
            {format(value)} · {position}
          </option>
        })}
      </optgroup>)}
  </select>
}
