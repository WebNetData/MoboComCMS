'use client'

import { Fragment, type ReactNode } from 'react'
import {
  dashboardLayoutDefaults, type DashboardLayout, type DashboardWidget,
} from '@/modules/account/domain/dashboard-layout'
import { collectDashboardParts } from './collect-dashboard-parts'
import DashboardLayoutEditor from './DashboardLayoutEditor'

export default function ClassicDashboardLayout({ original, layout, onLayout }: {
  original: ReactNode
  layout: DashboardLayout
  onLayout: (layout: DashboardLayout) => void
}) {
  const parts = collectDashboardParts(original)
  const part = (widget: DashboardWidget) => widget === 'panels' ? null : parts[widget]
  const defaults = dashboardLayoutDefaults.classic
  const available = {
    main: defaults.main.filter(widget => !!part(widget)),
    cards: defaults.cards.filter(widget => !!part(widget)),
  }
  const order = layout.orders.classic
  const main = order.main.filter(widget => !!part(widget))
  const cards = order.cards.filter(widget => !!part(widget))
  // Preserve the default column split for the current set of enabled cards.
  const firstColumnCount = available.cards.filter(widget => ['activity', 'community', 'orders'].includes(widget)).length
  const cardsFor = (items: DashboardWidget[]) => items.map(widget => <Fragment key={widget}>{part(widget)}</Fragment>)
  return <div className="ud" dir="rtl">
    {parts.profile}
    <DashboardLayoutEditor key={layout.memberId} layout={layout} variant="classic" visible={available} onLayout={onLayout} />
    {cardsFor(main)}
    {parts.services || <div className="ud-cols">
      <div className="ud-stack">{cardsFor(cards.slice(0, firstColumnCount))}</div>
      <div className="ud-stack">{cardsFor(cards.slice(firstColumnCount))}</div>
    </div>}
  </div>
}
