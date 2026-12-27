'use client'

import dynamic from 'next/dynamic'
import type { PluginClientModule } from '../types'

const LiveChat = dynamic(() => import('./LiveChat'))

export const plugin: PluginClientModule = { ui: [{ slot: 'site.after-footer', Component: LiveChat, order: 5 }] }
