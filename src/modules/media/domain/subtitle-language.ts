import { TRACK_LANGUAGES } from './media'

/** Words for each language as they appear in stream tags (ISO 639-1/2) and in release file names. */
const LANGUAGE_WORDS: Record<string, string[]> = {
  fa: ['fa', 'fas', 'per', 'pes', 'farsi', 'persian', 'parsi'],
  en: ['en', 'eng', 'english'],
  ar: ['ar', 'ara', 'arabic'],
  tr: ['tr', 'tur', 'turkish'],
  ku: ['ku', 'kur', 'ckb', 'kmr', 'kurdish', 'sorani', 'kurmanji'],
  fr: ['fr', 'fre', 'fra', 'french'],
  de: ['de', 'ger', 'deu', 'german'],
  es: ['es', 'spa', 'spanish'],
  it: ['it', 'ita', 'italian'],
  ru: ['ru', 'rus', 'russian'],
  hi: ['hin', 'hindi'],
  ko: ['ko', 'kor', 'korean'],
  ja: ['ja', 'jpn', 'japanese'],
  zh: ['zh', 'chi', 'zho', 'chinese', 'chs', 'cht'],
}
const WORD_LANGUAGE = new Map(Object.entries(LANGUAGE_WORDS).flatMap(([code, words]) => words.map(word => [word, code] as const)))

/** A language tag or word as one of the site's track languages; '' when it is none of them ("und", unknown). */
export function subtitleLanguage(tag: string): string {
  const word = tag.trim().toLowerCase().split(/[-_]/)[0]
  const code = WORD_LANGUAGE.get(word) || ''
  return code && TRACK_LANGUAGES[code] ? code : ''
}
