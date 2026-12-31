'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { DashboardPart } from '@/modules/site/domain/builder-surfaces'
import { collectDashboardParts, type Parts } from './collect-dashboard-parts'

const Context = createContext<Parts | null>(null)

export function DashboardDesignProvider({ original, children }: { original: ReactNode; children: ReactNode }) {
  return <Context.Provider value={collectDashboardParts(original)}>{children}</Context.Provider>
}
export function DashboardOutlet({ part }: { part: DashboardPart | 'all' }) {
  const parts = useContext(Context)
  return parts?.[part] || null
}

/** Only the signed-in overview knows which optional panels exist for this member. */
export function DashboardGuard({ choices, children }: { choices: (DashboardPart | 'all')[][]; children: ReactNode }) {
  const parts = useContext(Context)
  if (!parts) return null
  return choices.every(device => device.some(part => parts[part])) ? children : parts.all
}
