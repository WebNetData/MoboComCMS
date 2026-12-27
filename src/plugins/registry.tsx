'use client'
import { keyedItems } from '@/shared/keyed-items'
import type { ExtensionUiSlot } from '@/platform/extensions/contracts'
import type { PluginProps } from './types'
import { clientPlugins } from '@/extensions/generated/client-registry'
import { useExtensions, usePackageSlots } from '@/extensions/client/ExtensionProvider'

export function PluginOutlet({ slot, site, locale }: Omit<PluginProps, 'settings'> & { slot: ExtensionUiSlot }) {
  const runtime = useExtensions()
  const packages = usePackageSlots()[slot] || []
  const contributions = Object.entries(clientPlugins)
    .filter(([id]) => runtime[id]?.enabled)
    .flatMap(([id, plugin]) => (plugin.ui || []).filter(item => item.slot === slot).map(item => ({ id, item })))
    .sort((a, b) => (a.item.order || 0) - (b.item.order || 0))
  return <>{keyedItems(contributions, ({ id, item }) => [id, slot, item.order]).map(({ value: { id, item }, key }) => <item.Component key={key} site={site} locale={locale} settings={runtime[id]?.settings || {}} />)}{packages.map(item => <div key={`package:${item.id}`} className="package-slot" data-package={item.id} data-slot={slot} dangerouslySetInnerHTML={{ __html: item.html }} />)}</>
}
