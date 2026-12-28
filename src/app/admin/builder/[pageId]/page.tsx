'use client'

import { useParams } from 'next/navigation'
import BuilderEditor from '../editor'

export default function BuilderPage() {
  const params = useParams<{ pageId: string }>()
  return <BuilderEditor key={String(params.pageId)} pageId={String(params.pageId)} />
}
