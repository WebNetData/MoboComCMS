// Run at the source revision under audit with the repository's npm dependencies.
// The output is static evidence. An absent signal never proves an absent control.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const ts = require(process.env.MOBOCOM_AUDIT_TYPESCRIPT || 'typescript-api')

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
const files = git('ls-files', '-z', 'src', 'prisma', 'package-lock.json').split('\0').filter(Boolean)
const sources = files.filter(file => /\.[cm]?[jt]sx?$/.test(file) && !file.endsWith('.d.ts'))
const sourceSet = new Set(sources)
const read = file => fs.readFileSync(file, 'utf8')
const moduleOf = file => /^src\/modules\/([^/]+)\//.exec(file)?.[1]
const uniq = items => [...new Set(items)].sort()
const relative = path.posix
const edges = new Map()
const ignored = new Set()
const raw = new Map()

function resolve(from, specifier) {
  const base = specifier.startsWith('@/') ? 'src/' + specifier.slice(2)
    : specifier.startsWith('.') ? relative.normalize(relative.join(relative.dirname(from), specifier)) : ''
  if (!base.startsWith('src/')) return
  const stem = base.replace(/\.m?js$/, '')
  const candidates = [base, stem + '.ts', stem + '.tsx', stem + '.js', stem + '.jsx',
    stem + '.mts', stem + '.mjs', ...['ts', 'tsx', 'js', 'mjs'].map(ext => base + '/index.' + ext)]
  const target = candidates.find(file => sourceSet.has(file))
  if (!target && !/\.(css|json|svg|png|woff2?|md)$/.test(base)) ignored.add(base)
  return target
}

for (const file of sources) {
  const content = read(file)
  raw.set(file, content)
  const statements = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, false).statements
  const dependencies = []
  for (const statement of statements) {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue
    const bindings = statement.importClause?.namedBindings || statement.exportClause
    const typeOnly = statement.isTypeOnly || statement.importClause?.isTypeOnly ||
      (bindings && ts.isNamedImports(bindings) && !statement.importClause?.name &&
        bindings.elements.length > 0 && bindings.elements.every(element => element.isTypeOnly)) ||
      (bindings && ts.isNamedExports(bindings) && bindings.elements.length > 0 &&
        bindings.elements.every(element => element.isTypeOnly))
    if (typeOnly || !statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier)) continue
    const target = resolve(file, statement.moduleSpecifier.text)
    if (target) dependencies.push(target)
  }
  edges.set(file, uniq(dependencies))
}

function cycles(graph) {
  const visited = new Map()
  const low = new Map()
  const stack = []
  const inStack = new Set()
  const result = []
  function visit(node) {
    visited.set(node, visited.size)
    low.set(node, visited.get(node))
    stack.push(node)
    inStack.add(node)
    for (const child of graph.get(node) || []) {
      if (!visited.has(child)) {
        visit(child)
        low.set(node, Math.min(low.get(node), low.get(child)))
      } else if (inStack.has(child)) {
        low.set(node, Math.min(low.get(node), visited.get(child)))
      }
    }
    if (low.get(node) !== visited.get(node)) return
    const group = []
    let child
    do {
      child = stack.pop()
      inStack.delete(child)
      group.push(child)
    } while (child !== node)
    if (group.length > 1 || graph.get(node)?.includes(node)) result.push(group.sort())
  }
  for (const node of graph.keys()) if (!visited.has(node)) visit(node)
  return result.sort((a, b) => b.length - a.length || a[0].localeCompare(b[0]))
}

const ownerFiles = [...edges].filter(([file]) => moduleOf(file))
const modules = uniq(ownerFiles.map(([file]) => moduleOf(file)))
const ownerGraph = new Map(modules.map(owner => [owner, []]))
const edgeProof = new Map()
for (const [file, deps] of ownerFiles) {
  const owner = moduleOf(file)
  for (const target of deps) {
    const next = moduleOf(target)
    if (!next || next === owner) continue
    ownerGraph.get(owner).push(next)
    const key = owner + ' > ' + next
    if (!edgeProof.has(key)) edgeProof.set(key, [file, target])
  }
}
for (const [owner, dependencies] of ownerGraph) ownerGraph.set(owner, uniq(dependencies))

const dashboards = {
  admin: ['/admin', 'ADMIN'],
  cloud: ['/cloud/dashboard', 'CLOUD'],
  pay: ['/pay/merchant', 'PAY'],
  account: ['/dashboard', 'ACCOUNT'],
}
const matchesPath = (route, prefix) => route === prefix || route.startsWith(prefix + '/')
const controlSymbols = /\b(getSetting(?:s)?(?:Cached)?|readSetting|usePublicSettings|readSiteConfig|getSiteConfig|useSiteConfig|siteConfig|getPublicSiteConfig|ModuleBlockOutlet|PluginOutlet|ManageBar|(?:render|resolve|pick)\w*Theme\w*|Builder\w*|getNavigation|requirePerm\w*|requireAccess\w*|requireAdmin\w*|requireStaff\w*|requireContentScope|requireModule|moduleGuard|currentAccount|isModuleEnabled|notFound|redirect)\b/g
const literals = />\s*[\u0600-\u06ff][^<>{}\n]{3,}|\b(?:label|title|placeholder|aria-label)\s*[:=]\s*['"`][\u0600-\u06ff][^'"`\n]{3,}/g
const pages = []
const api = []
for (const file of sources) {
  if (!/^src\/app\/(?:.*\/)?(?:page|route)\.[jt]sx?$/.test(file)) continue
  const parts = file.split('/').slice(2, -1)
  const route = '/' + parts.filter(part => !/^\(.+\)$/.test(part) && !part.startsWith('@')).join('/')
  const surface = Object.values(dashboards).find(([prefix]) => matchesPath(route, prefix))?.[1] ||
    (matchesPath(route, '/miniapp') ? 'MINIAPP' : 'PUBLIC_OR_SYSTEM')
  const dependencies = edges.get(file)
  const directComponents = dependencies.filter(dep => /\.tsx$/.test(dep))
  const owners = uniq([...dependencies, ...directComponents.flatMap(component => edges.get(component))]
    .map(moduleOf).filter(Boolean))
  const layouts = ['src/app/layout.tsx', ...parts.map((_, i) => 'src/app/' + parts.slice(0, i + 1).join('/') + '/layout.tsx')]
    .filter(layout => sourceSet.has(layout))
  const direct = [file, ...directComponents]
  const controls = direct.flatMap(entry => {
    const symbols = uniq(raw.get(entry).match(controlSymbols) || [])
    return symbols.length ? [[entry, symbols]] : []
  })
  const hardcodedUiCandidates = direct.flatMap(entry => {
    const content = raw.get(entry)
    const matches = [...content.matchAll(literals)]
    return matches.length ? [[entry, matches.length, content.slice(0, matches[0].index).split('\n').length]] : []
  })
  if (/\/route\./.test(file)) {
    const handlers = uniq([...raw.get(file).matchAll(/\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map(m => m[1]))
    api.push({ route, file, owners, delegates: dependencies.filter(moduleOf), methodTokens: handlers })
  } else {
    pages.push({ route, file, surface, owners, layouts, directComponents, controls, hardcodedUiCandidates })
  }
}

const prismaFile = 'prisma/schema.postgresql.prisma'
let model
const columns = []
const sourceNames = new Set()
read(prismaFile).split('\n').forEach((line, index) => {
  const start = /^model (\w+) \{/.exec(line)
  if (start) model = start[1]
  if (line.startsWith('}')) model = undefined
  const field = /^\s+(\w+(?:En|English))\s+(?:String|Json)\??\b/.exec(line)
  if (model && field) {
    columns.push([model, field[1], index + 1])
    sourceNames.add(field[1])
  }
})
const fieldPattern = new RegExp('\\b(' + [...sourceNames].join('|') + ')\\b', 'g')
const bilingualConsumers = {}
for (const [file, content] of raw) {
  for (const name of uniq(content.match(fieldPattern) || [])) (bilingualConsumers[name] ||= []).push(file)
}

const licenses = {}
const reviewLicenses = []
for (const [entry, info] of Object.entries(JSON.parse(read('package-lock.json')).packages)) {
  if (!entry || info.dev) continue
  const license = info.license || 'unspecified'
  licenses[license] = (licenses[license] || 0) + 1
  if (/(?:GPL|SEE LICENSE|unspecified|UNLICENSED|commercial)/i.test(license)) {
    reviewLicenses.push([entry, info.version, license])
  }
}

const manifests = files.filter(file => /^src\/.+\/manifest\.json$/.test(file)).map(file => {
  const data = JSON.parse(read(file))
  return { file, id: data.id || data.key || null, type: data.kind || data.type || null,
    defaultEnabled: data.defaultEnabled ?? null, dependencies: data.requires || data.dependencies || [] }
})
const fileCycles = cycles(edges)
const evidence = {
  commit: git('rev-parse', 'HEAD').trim(),
  methodology: {
    coverage: 'Tracked Next route manifests and one-hop TSX components. Source hints only, with inherited shared controls in the human-readable matrix. Add/edit/hide/reorder/style/theme/preview/rollback/permission per route is UNVERIFIED unless referenced there.',
    graph: 'Top-level static imports and re-exports, excluding explicitly type-only declarations. Literal dynamic imports, CommonJS, service calls, data/worker/manifest relationships and runtime wiring are outside this graph.',
    literals: 'Persian markup and label/title/placeholder/aria-label candidates; authoring controls, fixed domain terms and content are not necessarily gaps.',
    route: 'Filesystem route pattern, with route groups and parallel slot names omitted. A file is not proof of effective reachability.',
    licenses: 'Non-dev npm lock entries including optional platform variants. Installed delivery bill of materials, assets and rights require separate verification.',
  },
  counts: { pages: pages.length, api: api.length, modules: modules.length, manifests: manifests.length,
    sourceFiles: sources.length, fileEdges: [...edges.values()].reduce((sum, next) => sum + next.length, 0),
    fileCycles: fileCycles.length, interModuleFileCycles: fileCycles.filter(group => uniq(group.map(moduleOf).filter(Boolean)).length > 1).length },
  ownerGraph: Object.fromEntries([...ownerGraph].map(([owner, deps]) =>
    [owner, Object.fromEntries(deps.map(target => [target, edgeProof.get(owner + ' > ' + target)]))])),
  ownerCycles: cycles(ownerGraph),
  fileCycles,
  unresolvedSourceCandidates: [...ignored].sort(),
  infrastructureEntrypoints: files.filter(file =>
    /^src\/(?:instrumentation|proxy)\./.test(file) ||
    /^(?:src\/platform\/jobs\/|src\/app\/api\/(?:internal|health|cron)\/)/.test(file) ||
    /^src\/modules\/[^/]+\/server\/.*(?:worker|scheduler|outbox)\.[jt]s$/.test(file)),
  manifests,
  pages,
  api,
  bilingualColumns: { file: prismaFile, columns, consumers: bilingualConsumers },
  licenses: { countsByDeclaredLicense: licenses, review: reviewLicenses },
}

const output = process.argv[2]
if (!output) throw new Error('Provide the JSON output file path')
const compactKeys = new Set(['pages', 'api', 'manifests', 'fileCycles'])
const content = Object.entries(evidence).map(([key, value]) => {
  const serialized = compactKeys.has(key) ? '[\n    ' + value.map(row => JSON.stringify(row)).join(',\n    ') + '\n  ]'
    : JSON.stringify(value, null, 2).replaceAll('\n', '\n  ')
  return '  ' + JSON.stringify(key) + ': ' + serialized
}).join(',\n')
fs.writeFileSync(output, '{\n' + content + '\n}\n')
console.log(JSON.stringify({ ...evidence.counts, ownerCycles: evidence.ownerCycles, bilingualColumns: columns.length }))
