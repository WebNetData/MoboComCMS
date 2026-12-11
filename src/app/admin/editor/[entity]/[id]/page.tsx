'use client'

import dynamic from 'next/dynamic'
import { useParams, useSearchParams } from 'next/navigation'
import { isTranslationLocale } from '@/i18n/publication-languages'

// The editing engine is browser-only and large: it is loaded on this page alone, after the page itself.
const BlockEditorApp = dynamic(() => import('@/components/editor/gutenberg/BlockEditorApp'), { ssr: false, loading: () => <div className="mc-editor-message" aria-busy="true">در حال بارگذاری ویرایشگر…</div> })

export default function BlockEditorPage() {
  const params = useParams<{ entity: string; id: string }>()
  const requestedLocale = useSearchParams().get('locale')
  const locale = isTranslationLocale(requestedLocale) ? requestedLocale : undefined
  const id = Number(params.id)
  if ((params.entity !== 'pages' && params.entity !== 'posts') || !Number.isInteger(id) || id < 1) return <div className="mc-editor-message" role="alert">پیدا نشد.</div>
  return <BlockEditorApp key={`${params.entity}:${id}:${locale || 'default'}`} entity={params.entity} itemId={id} locale={locale} />
}
