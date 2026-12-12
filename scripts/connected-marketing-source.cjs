const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const sourceLoader = require('./connected-source-loader.cjs')

const marketing = 'src/modules/store/server/marketing.ts'

module.exports = function marketingSource(mocks, baseline) {
  if (!baseline) return sourceLoader(mocks)
  const absolute = path.resolve(marketing)
  return sourceLoader(mocks, file => {
    if (file !== absolute) return fs.readFileSync(file, 'utf8')
    return execFileSync('git', ['show', `${baseline}:${marketing}`], { encoding: 'utf8', maxBuffer: 1 << 26 })
  })
}
