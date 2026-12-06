const p = require('./protocol.cjs')

const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const commit = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)

function assertCandidate(candidate, operation) {
    p.runId(candidate?.id)
    p.check(typeof candidate.packageId === 'string' && /^[a-z][a-z0-9-]{1,49}$/.test(candidate.packageId) &&
        [candidate.target, candidate.artifact, candidate.dependencies, candidate.reviewed].every(digest) &&
        commit(candidate.base) && commit(candidate.headSha) && (operation === 'promote' || operation === 'rollback'),
    'Invalid package activation identity')
}

function assertPackageApproval(candidate, operation, approval, now = Date.now()) {
    assertCandidate(candidate, operation)
    const pinnedFields = ['id', 'packageId', 'target', 'artifact', 'dependencies', 'reviewed', 'base', 'headSha']
    p.check(approval?.operation === operation && pinnedFields.every(field => approval[field] === candidate[field]) &&
        Number.isSafeInteger(approval.expiresAt) && approval.expiresAt > now, 'Fresh owner approval for the exact Package candidate is required')
    return approval
}

function worker(c, args, input) {
    const workerFile = p.path.join(p.TOOLS, 'worker.cjs')
    p.owned(workerFile)
    const source = p.environment(c.envFile)
    const keys = ['DATABASE_URL', 'NEXTAUTH_SECRET', 'PACKAGE_APPLY_MODE', 'PACKAGE_GIT_TOKEN', 'PACKAGE_GIT_REPO',
        'PACKAGE_GIT_BRANCH', 'PACKAGE_GIT_API', 'PACKAGE_DEPLOY_WEBHOOK']
    const env = Object.fromEntries(keys.filter(key => source[key] !== undefined).map(key => [key, source[key]]))
    const result = p.command('/usr/bin/node', [workerFile, ...args], { input, env: { ...env, NODE_ENV: 'production' }, timeout: 20000, cwd: p.TOOLS })
    return JSON.parse(result)
}

function assertPackageRuntimeSchema(c, directory) {
    const migrations = p.path.join(directory, 'prisma', 'migrations')
    const names = p.fs.readdirSync(migrations, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
    const result = worker(c, ['--package-schema'], JSON.stringify(names))
    p.check(result?.compatible === true, 'Host database migration inventory differs from the sealed Package build')
}

function readPackageApproval(c, candidate, operation) {
    assertCandidate(candidate, operation)
    const approval = worker(c, ['--package-approval', operation, candidate.packageId, candidate.id])
    return assertPackageApproval(candidate, operation, approval)
}

function recordPackageOutcome(c, candidate, operation) {
    assertCandidate(candidate, operation)
    const result = worker(c, ['--package-observed', operation, candidate.packageId, candidate.id, candidate.headSha, candidate.artifact])
    p.check(result?.state === (operation === 'promote' ? 'active' : 'rolled-back'), 'Package runtime observation was not recorded')
    return result
}

module.exports = { assertPackageApproval, assertPackageRuntimeSchema, readPackageApproval, recordPackageOutcome }
