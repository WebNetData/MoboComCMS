import { DomUtils, type parseDocument } from 'htmlparser2'

type Nodes = ReturnType<typeof parseDocument>['children']

export function renderedSeoLinks(nodes: Nodes, body: Nodes, includeNavigation: boolean) {
  const hrefs = new Set<string>()
  const collect = (roots: Nodes) => {
    for (const anchor of DomUtils.getElementsByTagName('a', roots, true)) {
      if (anchor.attribs.href) hrefs.add(anchor.attribs.href)
    }
  }
  collect(body)
  if (includeNavigation) {
    const navigation = DomUtils.getElementsByTagName(name => name === 'header' || name === 'nav' || name === 'footer', nodes, true)
    collect(navigation)
  }
  return { renderedLinks: [...hrefs].slice(0, 256), bounded: hrefs.size > 256 }
}
