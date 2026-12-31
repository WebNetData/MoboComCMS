import type { ReactNode } from 'react'
import { FormPreviewScope } from '@/components/forms/PreviewScope'

export default function BuilderPreviewLayout({ children }: { children: ReactNode }) {
  return <FormPreviewScope>{children}</FormPreviewScope>
}
