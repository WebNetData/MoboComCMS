'use client'

import dynamic from 'next/dynamic'

// Keep server rendering for configured sections. Empty slots need no form, checkout or map code.
export const PublicForm = dynamic(() => import('./PublicForm'))
export const PlanCards = dynamic(() => import('../PlanCards'))
export const WorldMap = dynamic(() => import('../WorldMap'))
