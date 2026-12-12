'use client'

import { Link, ThemeIcon, useThemeModuleEnabled } from '@/themes/sdk/client'

export default function DemoSearch({ fa }: { fa: boolean }) {
  const enabled = useThemeModuleEnabled('search')
  if (!enabled) return null
  return <Link className="search" href="/search" onClick={event => {
    const trigger = document.querySelector<HTMLButtonElement>('.nova-demo .kbd.ss-trigger')
    if (!trigger) return
    event.preventDefault()
    trigger.click()
  }}>
    <ThemeIcon name="search" size={22} />
    <span>{fa ? 'جستجو در محصولات، فیلم، بازی، نرم‌افزار...' : 'Search products, films, games and software…'}</span>
    <strong className="btn btn-primary">{fa ? 'جستجو' : 'Search'}</strong>
  </Link>
}
