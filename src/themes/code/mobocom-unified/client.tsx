'use client'

import type { ThemeClientModule } from '@/themes/types'
import { MobocomHeader, theme as mobocom } from '../mobocom/client'

const Header: NonNullable<ThemeClientModule['Header']> = props => (
  <div data-code-theme="mobocom" className="mb-shell mcu-public-chrome"><MobocomHeader {...props} unified /></div>
)

const Footer: NonNullable<ThemeClientModule['Footer']> = props => {
  const SiteFooter = mobocom.Footer
  return <div className="mcu-public-footer">{SiteFooter && <SiteFooter {...props} />}</div>
}

export const theme: ThemeClientModule = { Header, Footer }
