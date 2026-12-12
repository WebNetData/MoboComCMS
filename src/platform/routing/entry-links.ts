'use client'

import { createContext } from 'react'

export const noEntryLinks: Record<string, string> = Object.freeze({})
export const EntryLinks = createContext(noEntryLinks)
