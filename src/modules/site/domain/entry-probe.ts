import type { RenderContext } from './theme-templates'

/** Compact desktop column proportions for the starter selector, without any document content. */
export type EntryStarter = {
  id: string
  title: string
  description: string
  rows: number[][]
}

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

export type ItemDesign = {
  id: string
  name: string
  status: 'draft' | 'published'
}

export type ItemDesigns = {
  source: EntryDesignChoice['source']
  active?: ItemDesign
  copyRevision?: string
  specific: ItemDesign[]
}
