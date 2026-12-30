import type { RenderContext } from './theme-templates'

export type EntryDesignChoice = {
  source: 'direct' | 'manual' | 'rule' | 'default' | 'hidden'
  id?: string
}

/** No builder documents, raw settings or private item fields cross the probe boundary. */
export type EntryProbe = {
  ctx: RenderContext
  layout: EntryDesignChoice
  header: EntryDesignChoice
  footer: EntryDesignChoice
}
