import type { ThemeHomeProps, ThemeServerModule } from '@/themes/types'
import Collection from './demo-sections'
import Horizon from './world-hero'

function Home(props: ThemeHomeProps) {
  const sections = props.site.sections.filter(item => item.enabled)
  const hero = sections.find(item => item.kind === 'hero')
  const singletons = new Set(['hero', 'services', 'posts', 'products', 'showcase', 'faq'])
  return <main className="nv-home" id="main-content" data-testid="nova-home">
    {hero ? <Horizon {...props} section={hero} /> : <h1 className="nv-width">{props.site.brand}</h1>}
    {sections.map((section, index) => {
      if (section.kind === 'hero' || singletons.has(section.kind) && sections.findIndex(item => item.kind === section.kind) !== index) return null
      return <Collection key={section.id} {...props} section={section} />
    })}
  </main>
}

export const theme: ThemeServerModule = { Home, homeSectionBar: false }
