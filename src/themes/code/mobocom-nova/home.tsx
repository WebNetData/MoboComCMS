import type { ThemeHomeProps, ThemeServerModule } from '@/themes/types'
import DemoSection from './demo-sections'
import WorldHero from './world-hero'

function Home(props: ThemeHomeProps) {
  const sections = props.site.sections.filter(section => section.enabled)
  const hero = sections.find(section => section.kind === 'hero')
  const seen = new Set<string>()
  return <main className="nova-demo nova-demo-home nova-world-home" id="main-content" data-testid="nova-home">
    {hero ? <WorldHero section={hero} {...props} /> : <h1 className="container demo-home-title">{props.site.brand}</h1>}
    {sections.map(section => {
      if (section.kind === 'hero') return null
      if (['services', 'products', 'showcase', 'posts', 'faq'].includes(section.kind)) {
        if (seen.has(section.kind)) return null
        seen.add(section.kind)
      }
      return <DemoSection key={section.id} section={section} {...props} />
    })}
  </main>
}

export const theme: ThemeServerModule = { Home, homeSectionBar: false }
