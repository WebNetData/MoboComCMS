import TranslationBatch from '@/components/admin/TranslationBatch'

export default async function AdminTranslations({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams
  return <TranslationBatch initialKind={kind === 'posts' ? 'posts' : 'pages'} />
}
