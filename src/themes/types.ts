import type { ComponentType, ReactNode } from 'react'
import type { SiteConfig } from '@/modules/site/config/types'
import type { LandingData } from '@/modules/site/domain/homepage'
import type { Locale } from '@/i18n/dictionaries'

export interface ThemeHeaderProps { theme: string; navPages?: { slug: string; title: string; titleEn: string }[]; breadcrumbs?: { label: string; href?: string }[] }
export interface ThemeFooterProps { navPages?: { slug: string; title: string; titleEn: string }[] }
export interface ThemeHomeProps { site: SiteConfig; locale: Locale; data: LandingData }
export interface ThemeClientModule { Header?: ComponentType<ThemeHeaderProps>; Footer?: ComponentType<ThemeFooterProps> }
export interface ThemeSectionProps {
  section: 'store' | 'journal' | 'music' | 'cinema' | 'games' | 'software' | 'forum' | 'prompts'
  fa: boolean
  artwork?: { src?: string | null; title?: string; href?: string }
  heading?: string
  description?: string
  replacesHeading?: boolean
  action?: { href: string; label: string }
  stats?: { label: string; value: string }[]
  feature?: ReactNode
  contentIntro?: ReactNode
  children?: ReactNode
}
export interface ThemeServerModule { Home?: ComponentType<ThemeHomeProps>; homeSectionBar?: false }

/** Journal projections are resolved by the host, including content visibility and admin ordering. */
export interface ThemeJournalProps {
  fa: boolean
  section: string
  title: string
  total: number
  search: ReactNode
  empty: string
  home?: import('@/components/journal/LionaHome').LionaData
  order: import('@/components/journal/LionaHome').LionaSection[]
  stories: import('@/components/journal/LionaHome').LionaStory[]
  topics: { href: string; label: string; active: boolean }[]
  pagination?: ReactNode
}
