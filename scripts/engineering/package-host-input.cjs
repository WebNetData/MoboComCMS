const fs = require('node:fs/promises')
const { constants } = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const gitEnv = {
  ...Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'WINDIR', 'USERPROFILE', 'HOME']
    .filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]])),
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
  GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0',
  GIT_LITERAL_PATHSPECS: '1',
}

function pinnedGit(config, args, input) {
  return execFileSync('git', ['-C', config.repositoryPath, ...args], {
    env: gitEnv, input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    windowsHide: true, timeout: 20_000, maxBuffer: 8 * 1024 * 1024,
  })
}

function validDestination(config) {
  return !!config && typeof config.repo === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(config.repo) &&
    typeof config.branch === 'string' && /^[A-Za-z0-9_][A-Za-z0-9._/-]{0,99}$/.test(config.branch) &&
    !config.branch.includes('..') && typeof config.target === 'string' && /^[a-f0-9]{64}$/.test(config.target) &&
    typeof config.repositoryPath === 'string' && path.isAbsolute(config.repositoryPath)
}

async function privateFile(file, limit) {
  const identity = await fs.lstat(file)
  if (!identity.isFile()) throw new Error('Use an owner-only regular config or private key file')
  const descriptor = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))
  try {
    const stat = await descriptor.stat()
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit || stat.dev !== identity.dev || stat.ino !== identity.ino ||
        (process.getuid && (stat.uid !== process.getuid() || (stat.mode & 0o077)))) {
      throw new Error('Use an owner-only regular config or private key file')
    }
    return descriptor.readFile()
  } finally { await descriptor.close() }
}

async function readStdinJson(limit = 6 * 1024 * 1024) {
  let bytes = 0
  const chunks = []
  for await (const chunk of process.stdin) {
    bytes += chunk.length
    if (bytes > limit) throw new Error('Package input exceeds the transfer limit')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

module.exports = { pinnedGit, validDestination, privateFile, readStdinJson, gitEnv }
