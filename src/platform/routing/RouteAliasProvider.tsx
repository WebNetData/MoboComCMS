'use client'

import { setPermalinks, type PermalinkConfig } from '@/shared/routing/permalinks'
import type { ReactNode } from 'react'
import { setRouteAliases, type RouteAliases } from '@/platform/routing/aliases'
import { EntryLinks, noEntryLinks } from './entry-links'

/** Publishes the section alias table to the browser before any link below it renders. */
export default function RouteAliasProvider({ map, permalinks, entries, children }: { entries?: Record<string, string>; map: RouteAliases; permalinks?: PermalinkConfig; children: ReactNode }) {
  setRouteAliases(map)
  if (permalinks) setPermalinks(permalinks)
  return <EntryLinks.Provider value={entries ?? noEntryLinks}>{children}</EntryLinks.Provider>
}
