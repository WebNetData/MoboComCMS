import type { ThemeServerModule } from '@/themes/types'
import { MobocomHome } from '../mobocom/home'
import UnifiedHero from './hero'

const Home: NonNullable<ThemeServerModule['Home']> = props => (
  <div data-code-theme="mobocom" className="mcu-home">
    <MobocomHome {...props} Hero={UnifiedHero} />
  </div>
)

export const theme: ThemeServerModule = { Home }
