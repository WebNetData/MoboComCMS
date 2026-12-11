import { theme as t0 } from '@/themes/code/clean/client'
import { theme as t1 } from '@/themes/code/minimal/client'
import { theme as t2 } from '@/themes/code/mobocom/client'
import { theme as t3 } from '@/themes/code/mobocom-nova/client'
import { theme as t4 } from '@/themes/code/mobocom-unified/client'
import { theme as t5 } from '@/themes/code/orbital/client'
import type { ThemeClientModule } from '@/themes/types'
export const codeThemeClients: Readonly<Record<string, ThemeClientModule>> = {
  'clean': t0,
  'minimal': t1,
  'mobocom': t2,
  'mobocom-nova': t3,
  'mobocom-unified': t4,
  'orbital': t5
}
