import { theme as t0 } from '@/themes/code/clean/home'
import { theme as t1 } from '@/themes/code/minimal/home'
import { theme as t2 } from '@/themes/code/mobocom/home'
import { theme as t3 } from '@/themes/code/mobocom-nova/home'
import { theme as t4 } from '@/themes/code/mobocom-unified/home'
import { theme as t5 } from '@/themes/code/orbital/home'
import type { ThemeServerModule } from '@/themes/types'
export const codeThemeServers: Readonly<Record<string, ThemeServerModule>> = {
  'clean': t0,
  'minimal': t1,
  'mobocom': t2,
  'mobocom-nova': t3,
  'mobocom-unified': t4,
  'orbital': t5
}
