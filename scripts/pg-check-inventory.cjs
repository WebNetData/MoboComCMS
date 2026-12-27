// Read-only discovery. A connected filename alone does not make a script safe to run.
const fs = require('node:fs')
const path = require('node:path')
const special = {
  'translation-worker-recovery': 'Helper loaded by content-translation. Run the parent scenario.',
  'pay-bot-wallet-receiver': 'Isolated PHP/MySQL receiver fixture with its own process setup.',
  'repository-platform-commerce-upgrade': 'Migration rehearsal on mobocom_checkout_db_<hex> only.',
  'core-magazine-install': 'Installation rehearsal on mobocom_core_magazine_test_<id> only.',
  'journal-item-links-api': 'Local app on port 3000 with Playwright and the admin storage state.',
  'updater-packages': 'Owned test database and isolated filesystem for signed package exercises.',
}

module.exports = function inventory(defaults, optional) {
  const registered = [...defaults, ...optional]
  const files = fs.readdirSync(__dirname).filter(file => file.endsWith('.connected.cjs')).sort()
  const names = new Set(files.map(file => file.slice(0, -'.connected.cjs'.length)))
  const errors = []
  for (const [i, name] of registered.entries()) {
    if (!names.has(name)) errors.push('Missing script: ' + name)
    if (registered.indexOf(name) !== i) errors.push('Duplicate registration: ' + name)
  }
  const separate = []
  for (const name of names) {
    if (registered.includes(name)) continue
    const script = 'scripts/' + name + '.connected.cjs'
    const source = fs.readFileSync(path.join(__dirname, path.basename(script)), 'utf8')
    const environment = special[name] ?? (/\bfetch\s*\(/.test(source) && /(?:localhost|127\.0\.0\.1):3000/.test(source)
      ? 'HTTP integration. Requires an isolated app on port 3000 using the same fixture database.'
      : 'Standalone. Review setup and cleanup before running on isolated PostgreSQL.')
    separate.push({ script, environment })
  }
  return { counts: { files: files.length, defaults: defaults.length, optional: optional.length, separate: separate.length },
    defaults, optional, separate, errors }
}
