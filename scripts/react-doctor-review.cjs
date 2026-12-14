'use strict'

// React Doctor 0.9.17 compares JSX across the project even for an explicit path.
// Raise only its node budget, in memory, in the CLI and its worker. Do not alter
// the installation, source selection, rule severity, or incomplete-scan results.
const fs = require('node:fs')
const path = require('node:path')
const { fileURLToPath } = require('node:url')
const { spawnSync } = require('node:child_process')

function preload(root) {
  const { registerHooks } = require('node:module')
  if (!registerHooks) throw new Error('Run this check with Node 22.15+ or 24.')
  const dist = fs.realpathSync(path.join(root, 'dist'))
  registerHooks({
    load(url, context, next) {
      const result = next(url, context)
      if (!url.startsWith('file:') || result.format !== 'module') return result
      const file = fileURLToPath(url)
      if (path.dirname(file) !== dist || !/^(duplicate-jsx-worker|record-metric-[\w-]+|index)\.js$/.test(path.basename(file)))
        return result
      const src = Buffer.from(result.source).toString()
      const marker = 'maxJsxNodes: options.budget?.maxJsxNodes ?? 5e4,'
      if (src.split(marker).length !== 2) throw new Error('Unexpected React Doctor node budget in ' + file)
      return { ...result, source: src.replace(marker, marker.replace('5e4', '2e5')) }
    },
  })
}

function check(report) {
  if (report.ok !== true || !report.projects?.length) throw new Error('React Doctor did not finish a project scan')
  for (const project of report.projects) {
    if (project.complete !== true || !project.analyzedFileCount || project.skippedChecks?.length)
      throw new Error('Incomplete React Doctor scan: ' + JSON.stringify(project.skippedCheckReasons ?? {}).slice(0, 550))
  }
}

function run(files) {
  if (!files.length || files.some((file) => file.startsWith('-') || !fs.statSync(file).isFile()))
    throw new Error('Pass the source files to review')
  const root = fs.realpathSync(process.env.MOBOCOM_REACT_DOCTOR_DIR || 'node_modules/react-doctor')
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  if (pkg.name !== 'react-doctor' || pkg.version !== '0.9.17')
    throw new Error('This budget adapter targets react-doctor 0.9.17. Review native limits before upgrading.')
  const result = spawnSync(process.execPath, [
    '--require', __filename, path.join(root, 'bin/react-doctor.js'), ...files,
    '--scope', 'files', '--no-telemetry', '--no-supply-chain', '--blocking', 'error', '--json',
  ], {
    env: { ...process.env, MOBOCOM_RD_CHILD: root, NODE_DISABLE_COMPILE_CACHE: '1' },
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 32 * 1024 * 1024,
  })
  if (result.error) throw result.error
  process.stdout.write(result.stdout)
  if (result.status !== 0) process.exitCode = result.status ?? 1
  else check(JSON.parse(result.stdout))
}

if (require.main === module) run(process.argv.slice(2))
else if (process.env.MOBOCOM_RD_CHILD) preload(process.env.MOBOCOM_RD_CHILD)
module.exports = { check }
