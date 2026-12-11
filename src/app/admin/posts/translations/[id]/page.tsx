import { notFound } from 'next/navigation'
import TranslationManager from '@/components/admin/TranslationManager'

export default async function PostTranslationAdmin({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) notFound()
  return <TranslationManager kind="posts" id={id} />
}
