/**
 * JSON-LD for an inline <script type="application/ld+json">. JSON.stringify
 * alone is not safe there: a title or description containing "</script>"
 * would end the script element. `<`, `>`, `&` and the JS line separators are
 * written as \u escapes, which JSON parsers read back unchanged.
 */
const LINE_SEPARATOR = new RegExp(String.fromCharCode(0x2028), 'g')
const PARAGRAPH_SEPARATOR = new RegExp(String.fromCharCode(0x2029), 'g')

export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value ?? null)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(LINE_SEPARATOR, '\\u2028')
    .replace(PARAGRAPH_SEPARATOR, '\\u2029')
}

export function translatedPageJsonLd(input: {
  base: string
  path: string
  sourcePath: string
  language: string
  title: string
  description?: string
  publishedAt: Date
  updatedAt: Date
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: input.title,
    description: input.description || undefined,
    url: new URL(input.path, input.base).href,
    inLanguage: input.language,
    datePublished: input.publishedAt.toISOString(),
    dateModified: input.updatedAt.toISOString(),
    translationOfWork: { '@type': 'WebPage', url: new URL(input.sourcePath, input.base).href },
  }
}

export function organizationProfileJsonLd(input: { name: string; description?: string; logo?: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    name: input.name,
    description: input.description || undefined,
    mainEntity: { '@type': 'Organization', name: input.name, logo: input.logo || undefined },
  }
}
