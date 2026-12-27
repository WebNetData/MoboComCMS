'use client'

import dynamic from 'next/dynamic'
import type { PluginClientModule } from '../types'

const RemnaControlPage = dynamic(() => import('./RemnaControlPage'))

export const plugin: PluginClientModule = { AdminPage: RemnaControlPage }
