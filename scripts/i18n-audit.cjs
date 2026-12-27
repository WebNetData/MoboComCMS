/**
 * i18n audit — finds translation keys used in the code that are missing from
 * one of the dictionaries, and keys present in `en` but not in `fa`.
 *
 *   node scripts/i18n-audit.cjs
 */
const fs = require('fs')
const path = require('path')

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p, acc)
    // only components/pages use the t() helper (API routes have local `t` vars)
    else if (/\.tsx$/.test(entry.name)) acc.push(p)
  }
  return acc
}

// Use local binding resolution only when the file can shadow the dictionary.
// Unknown bindings stay in the audit. Only a section's imported *Copy factory opts out.
function translationKeys(src) {
  const pattern = /\bt\.([A-Za-z_][A-Za-z0-9_]*)/g
  if (!/\b(?:const|let)\s+t\s*=\s*\w+Copy\s*\(/.test(src)) {
    return [...src.matchAll(pattern)].map(match => match[1])
  }
  const ts = require('typescript-api')
  const name = 'component.tsx'
  const options = { noResolve: true, noLib: true }
  const host = ts.createCompilerHost(options)
  const file = ts.createSourceFile(name, src, ts.ScriptTarget.Latest, true)
  host.getSourceFile = path => path === name ? file : undefined
  const checker = ts.createProgram([name], options, host).getTypeChecker()
  const keys = []
  function localCopy(node) {
    const binding = checker.getSymbolAtLocation(node)?.valueDeclaration
    if (!binding || !ts.isVariableDeclaration(binding) || !ts.isVariableDeclarationList(binding.parent)
      || !(binding.parent.flags & ts.NodeFlags.Const)) return false
    const init = binding.initializer
    if (!init || !ts.isCallExpression(init) || !ts.isIdentifier(init.expression) || !init.expression.text.endsWith('Copy')) return false
    const decl = checker.getSymbolAtLocation(init.expression)?.declarations?.[0]
    return decl && ts.isImportSpecifier(decl) && (decl.propertyName ?? decl.name).text.endsWith('Copy')
  }
  function visit(node) {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)
      && node.expression.text === 't' && !localCopy(node.expression)) keys.push(node.name.text)
    ts.forEachChild(node, visit)
  }
  visit(file)
  return keys
}

module.exports = { translationKeys }
if (require.main !== module) return

const used = new Set()
for (const file of walk('src')) {
  for (const key of translationKeys(fs.readFileSync(file, 'utf8'))) used.add(key)
}

const dict = fs.readFileSync('src/i18n/dictionaries.ts', 'utf8')
const [enPart, faPart] = dict.split(/^\s{2}fa: \{/m)
const keyRe = /^\s{4}([A-Za-z_][A-Za-z0-9_]*):\s/gm
const enKeys = new Set([...enPart.matchAll(keyRe)].map((m) => m[1]))
const faKeys = new Set([...(faPart || '').matchAll(keyRe)].map((m) => m[1]))

// keys built dynamically at runtime (status badges, expense categories, ...)
const dynamic = /^(st|exp|pay|crm|expense)/
// known false positives: `t.me` inside a telegram URL / local `t` variables
const ignore = new Set(['me'])

const missingEn = [...used].filter((k) => !enKeys.has(k) && !dynamic.test(k) && !ignore.has(k)).sort()
const missingFa = [...enKeys].filter((k) => !faKeys.has(k)).sort()

console.log(`used: ${used.size} · en: ${enKeys.size} · fa: ${faKeys.size}`)
console.log('missing in en:', missingEn.length ? missingEn.join(', ') : '—')
console.log('missing in fa:', missingFa.length ? missingFa.join(', ') : '—')
process.exit(missingEn.length || missingFa.length ? 1 : 0)
