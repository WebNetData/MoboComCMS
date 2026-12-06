const path = require('node:path')
const createSourceLoader = require('../connected-source-loader.cjs')

// The build operator supplies these pins independently of the transferred input.
const [repo, branch, target, ...rest] = process.argv.slice(2)
const MAX_BUNDLE_BYTES = 6 * 1024 * 1024

async function main() {
  if (!repo || !branch || !/^[a-f0-9]{64}$/.test(target ?? '') || rest.length) {
    throw new Error('Provide the pinned Git repository, branch and target digest as arguments')
  }
  const chunks = []
  let bytes = 0
  for await (const chunk of process.stdin) {
    bytes += chunk.length
    if (bytes > MAX_BUNDLE_BYTES) throw new Error('Package input exceeds the transfer limit')
    chunks.push(chunk)
  }
  process.chdir(path.resolve(__dirname, '../..'))
  const { readBuildInputBundle } = createSourceLoader()('src/modules/packages/domain/build-input.ts')
  const bundle = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  const input = readBuildInputBundle(bundle, { repo, branch, target })
  process.stdout.write(JSON.stringify({
    packageId: input.manifest.id, directory: input.directory, files: input.files.size,
    fingerprint: input.fingerprint, reviewed: input.reviewed,
  }) + '\n')
}

main().catch(() => {
  console.error('Package build input refused. Check the bundle and trusted destination pins.')
  process.exitCode = 1
})
