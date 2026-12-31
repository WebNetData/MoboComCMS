'use client'

import { createContext, useContext, type ReactNode } from 'react'

// A preview includes shared chrome and nested content whose own editing controls may be off.
const Preview = createContext(false)

export function FormPreviewScope({ children }: { children: ReactNode }) {
  return <Preview.Provider value={true}>{children}</Preview.Provider>
}

export const useFormPreview = () => useContext(Preview)
