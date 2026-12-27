const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')
const load = require('./connected-source-loader.cjs')()

const { extensionCatalog } = load('src/extensions/generated/catalog.ts')
const { dictionaries } = load('src/i18n/dictionaries.ts')
const output = 'src/i18n/extension-dictionary-usage.generated.json'
const owners = new Set(extensionCatalog.map(({ id }) => id))
const routeOwners = extensionCatalog.flatMap(({ id, publicPaths = [], adminPaths = [], adminMenu, adminNavigation = [] }) =>
  [...publicPaths, ...adminPaths, ...(adminMenu?.items ?? []).map(item => item.href), ...adminNavigation.map(item => item.href)]
    .map(href => [href.split(/[?#]/, 1)[0].replace(/\/$/, ''), id]),
).filter(([href]) => href && href !== '/admin' && !href.includes('*')).sort(([a], [b]) => b.length - a.length)

const buckets = new Map()
const literals = new Map()
const surfaces = ['public', 'admin', 'interface']
const aliases = { prompts: 'prompt-master', ads: 'ads', ai: 'ai-assistant', catalog: 'store', checkout: 'store' }

function ownerAndSurface(file) {
  const [, area, ...tail] = file.split('/')
  if (area === 'app') {
    const segments = tail.slice(0, -1).filter(part => !part.startsWith('(') && part !== '[locale]')
    if (segments[0] === 'api') return null
    const route = '/' + segments.join('/')
    const surface = segments[0] === 'admin' ? 'admin' : ['dashboard', 'reseller', 'miniapp'].includes(segments[0]) ? 'interface' : 'public'
    const match = routeOwners.find(([href]) => href === route || route.startsWith(href + '/'))
    return [match?.[1] ?? 'core', surface]
  }
  const module = tail[0] === 'admin' ? tail[1] : tail[0]
  const owner = module && owners.has(module) ? module : aliases[module] ?? 'core'
  const surface = tail.includes('admin') ? 'admin' : tail.includes('pages') && !tail.at(-1).startsWith('my-') ? 'public' : 'interface'
  return [owner, surface]
}

function collect(file) {
  const text = fs.readFileSync(file, 'utf8')
  if (!file.endsWith('.tsx') && !/\b(useI18n|dict)\b/.test(text)) return
  const owner = ownerAndSurface(file)
  if (!owner) return
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const dictionaries = new Set()
  const reads = []
  // Count actual static UI slots, never an arbitrary Persian string in server code or user data.
  const slots = literals.get(owner.join(':')) ?? { total: 0, en: 0 }
  literals.set(owner.join(':'), slots)
  function slot(fa, en) {
    if (!/\p{Script=Arabic}/u.test(fa)) return
    slots.total++
    if (en?.trim() && en.trim() !== fa.trim() && /[a-z]/i.test(en)) slots.en++
  }
  const textAttribute = node => ts.isJsxAttribute(node) && ['aria-label', 'title', 'placeholder', 'alt'].includes(node.name.getText(tree))
  function visit(node) {
    if (ts.isJsxText(node)) slot(node.text)
    if (textAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) slot(node.initializer.text)
    if (ts.isJsxExpression(node) && node.expression && (!ts.isJsxAttribute(node.parent) || textAttribute(node.parent))) {
      const value = node.expression
      if (ts.isStringLiteralLike(value)) slot(value.text)
      if (ts.isConditionalExpression(value) && ts.isStringLiteralLike(value.whenTrue) && ts.isStringLiteralLike(value.whenFalse)) {
        const condition = value.condition.getText(tree).replace(/\s/g, '')
        if (/^(?:fa|isFa|locale===['"]fa['"])$/.test(condition)) slot(value.whenTrue.text, value.whenFalse.text)
        else if (/^(?:!fa|!isFa|locale===['"]en['"])$/.test(condition)) slot(value.whenFalse.text, value.whenTrue.text)
        else { slot(value.whenTrue.text); slot(value.whenFalse.text) }
      }
    }
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer)) {
      const { name, initializer: { expression } } = node
      if (ts.isIdentifier(expression)) {
        if (expression.text === 'useI18n' && ts.isObjectBindingPattern(name)) {
          for (const binding of name.elements) {
            if (ts.isIdentifier(binding.name) && (binding.propertyName ?? binding.name).getText(tree) === 't') dictionaries.add(binding.name.text)
          }
        }
        if (expression.text === 'dict' && ts.isIdentifier(name)) dictionaries.add(name.text)
      }
    }
    if ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && ts.isIdentifier(node.expression)) {
      const key = ts.isPropertyAccessExpression(node) ? node.name.text : ts.isStringLiteral(node.argumentExpression) ? node.argumentExpression.text : null
      if (key) reads.push([node.expression.text, key])
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  for (const [variable, key] of reads) {
    if (!dictionaries.has(variable) || !Object.hasOwn(sourceCatalog, key)) continue
    const bucket = owner.join(':')
    if (!buckets.has(bucket)) buckets.set(bucket, new Set())
    buckets.get(bucket).add(key)
  }
}

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = `${directory}/${entry.name}`
    if (entry.isDirectory()) walk(file)
    else if (/\.(ts|tsx)$/.test(entry.name)) collect(file)
  }
}

const sourceCatalog = dictionaries.fa
for (const area of ['app', 'components', 'modules', 'plugins']) walk(`src/${area}`)
const sorted = Object.fromEntries(['core', ...owners].sort().flatMap(id => surfaces.map(surface => {
  const bucket = id + ':' + surface
  return [bucket, { keys: [...(buckets.get(bucket) ?? [])].sort(), ...(literals.get(bucket) ?? { total: 0, en: 0 }) }]
})))
const value = JSON.stringify(sorted, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (fs.readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== value) throw new Error('Extension dictionary usage needs regeneration')
} else fs.writeFileSync(output, value)
console.log(`Checked ${Object.keys(sorted).length} module and surface dictionary groups in ${path.basename(output)}.`)
