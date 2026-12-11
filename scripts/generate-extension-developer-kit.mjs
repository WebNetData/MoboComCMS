import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const destination = join(root, 'src/modules/packages/domain/developer-kit.generated.json')
const guides = {
  authoring: 'docs/DEVELOPERS-FA.md',
  packages: 'docs/PACKAGES.md',
  plugins: 'docs/EXTENSIONS.md',
  themes: 'docs/THEMES.md',
  'code-packages': 'docs/CODE-PACKAGES.md',
  languages: 'docs/specs/multilingual-publication/SPEC.md',
}
const sampleSources = {
  'promo-banner': 'docs/packages/examples/promo-banner',
  ocean: 'docs/packages/examples/ocean-theme',
  'journal-indigo': 'docs/packages/examples/journal-indigo',
  'journal-indigo-child': 'docs/packages/examples/journal-indigo-child',
  'hello-code': 'docs/packages/examples/hello-code',
  'sample-editorial': 'examples/themes/sample-editorial',
}

const text = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
function files(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => !entry.name.startsWith('.'))
    .flatMap(entry => {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) return files(path)
      if (!entry.isFile()) throw new Error(`Unsupported sample entry: ${relative(root, path)}`)
      return [path]
    }).sort()
}

const kit = {
  guides: Object.fromEntries(Object.entries(guides).map(([id, path]) => [id, Buffer.from(text(join(root, path))).toString('base64')])),
  samples: Object.fromEntries(Object.entries(sampleSources).map(([id, path]) => {
    const folder = join(root, path)
    const manifest = JSON.parse(text(join(folder, 'manifest.json')))
    if (manifest.id !== id) throw new Error(`Sample id does not match: ${path}`)
    const archive = Object.fromEntries(files(folder).map(file => {
      const name = relative(folder, file).split('\\').join('/')
      const data = /^(?:\.json|\.html?|\.css|\.md|\.txt|\.svg|\.tsx?)$/.test(extname(file))
        ? Buffer.from(text(file)) : readFileSync(file)
      return [name, data.toString('base64')]
    }))
    return [id, { filename: `${manifest.id}-${manifest.version}.zip`, files: archive }]
  })),
}
const output = JSON.stringify(kit, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (text(destination) !== output) throw new Error('Extension developer kit is stale. Run npm run extensions:generate.')
} else writeFileSync(destination, output)
