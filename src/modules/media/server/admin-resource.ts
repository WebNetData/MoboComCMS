import type { db } from '@/platform/database/prisma'
import type { Taxonomy } from '@/modules/taxonomy/domain/taxonomy'

export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0]
export type Input = Record<string, unknown>
export type Resource = {
  module: string
  perms: string[]
  delegate: (tx: Tx | typeof db) => any
  orderBy: Record<string, 'asc' | 'desc'>[] | Record<string, 'asc' | 'desc'>
  include?: Record<string, unknown>
  parse: (body: Input, existing: Record<string, any> | null) => Promise<Input> | Input
  /** Nested data saved in the same transaction (links, seasons…). */
  afterSave?: (tx: Tx, id: number, body: Input) => Promise<void>
  /** Extra fields for the admin form (links, seasons…). */
  expand?: (rows: any[]) => Promise<any[]>
  onDelete?: (tx: Tx, id: number) => Promise<void>
  label: (row: Record<string, any>) => string
  /** Section taxonomy the items are filed under (`terms` in the form). */
  taxonomy?: Taxonomy
  /** Other taxonomies a save of this resource can change the counts of (an album files its songs' language). */
  alsoCounts?: Taxonomy[]
}
