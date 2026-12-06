const p = require('./protocol.cjs');
const d = require('./deployment.cjs');
const runtime = require('./native-runtime.cjs');
const { availableMemory } = require('./workspace.cjs');
const { assertPackageRuntimeSchema, readPackageApproval, recordPackageOutcome } = require('./package-activation-host.cjs');
const { settlePackageSwitch, switchPackageRuntime } = require('./package-runtime-switch.cjs');
const { assertHead, verifyPackageSource } = require('./verify-package-candidate.cjs');
const { privateFile, readStdinJson, validDestination } = require('./package-host-input.cjs');
const { resealRetainedPackageBuild } = require('./package-build-containers.cjs');

const { check, fs, path } = p;
const readyPath = '/api/health/ready';

async function reachesRuntime(url, id, attempts, signalMs) {
    for (let attempt = 0; attempt < attempts; attempt++) {
        try {
            const response = await fetch(url, { signal: AbortSignal.timeout(signalMs), redirect: 'error', cache: 'no-store' });
            const body = await response.json();
            if (response.status === 200 && body?.ok === true && body.database === 'ready' && response.headers.get('x-mobocom-runtime') === id) return;
        } catch { /* Retry only the existing readiness endpoint. */ }
        if (attempt + 1 < attempts) await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error('Readiness did not confirm the expected runtime');
}

function hostAdapter(c, git) {
    return {
        active: d.active,
        proxyPort() {
            p.owned(c.proxyInclude);
            const text = fs.readFileSync(c.proxyInclude, 'utf8');
            return [3000, 3101, 3102].find(port => d.proxyText(port) === text);
        },
        pending() {
            if (!fs.existsSync(d.PACKAGE_SWITCH)) return null;
            p.owned(d.PACKAGE_SWITCH);
            return JSON.parse(fs.readFileSync(d.PACKAGE_SWITCH, 'utf8'));
        },
        save(value) {
            p.save(d.PACKAGE_SWITCH, value);
            for (const file of [d.PACKAGE_SWITCH, p.ROOT]) {
                const descriptor = fs.openSync(file, 'r');
                try { fs.fsyncSync(descriptor); }
                finally { fs.closeSync(descriptor); }
            }
        },
        clear() { fs.unlinkSync(d.PACKAGE_SWITCH); },
        verify: runtime.verifyRetained,
        ready: value => reachesRuntime(`http://127.0.0.1:${value.port}${readyPath}`, value.id, 30, 2000),
        publicReady: value => reachesRuntime(new URL(readyPath, c.publicUrl), value.id, 5, 5000),
        mark: d.marker,
        updatePhases(from, to) { d.markRuntime(from, 'retained'); d.markRuntime(to, 'deployed'); },
        switchProxy: port => d.switchProxy(c, port),
        authorize(value, operation) {
            const approval = readPackageApproval(c, value, operation);
            if (operation === 'promote') assertHead(git, value.headSha);
            return approval;
        },
        observe: (value, operation) => recordPackageOutcome(c, value, operation),
    };
}

async function withinUpdateLock(c, work) {
    return p.asyncLock('promotion', async () => {
        const directory = path.join(c.storage, 'update');
        fs.mkdirSync(directory, { recursive: true });
        const lock = path.join(directory, 'lock');
        try { fs.mkdirSync(lock); }
        catch { throw new Error('Existing Updater/restore operation holds the update lock'); }
        try { return await work(); }
        finally { fs.rmdirSync(lock); }
    });
}

async function promote(c, id, configFile) {
    const config = JSON.parse((await privateFile(path.resolve(configFile), 8192)).toString('utf8'));
    check(validDestination(config) && config.repo === c.repository && config.dependencyImage === c.dependencyImage, 'Candidate does not match the installed host configuration');
    p.owned(config.repositoryPath);
    const request = await readStdinJson();
    const proof = verifyPackageSource(config, request);
    const { packageId, target, artifact, dependencies, reviewed, base, commit: headSha } = proof;
    const candidate = { id, packageId, target, artifact, dependencies, reviewed, base, headSha };
    const host = hostAdapter(c, config);
    return withinUpdateLock(c, async () => {
        let next;
        try {
            return await switchPackageRuntime(host, candidate, 'promote', async from => {
                const digest = resealRetainedPackageBuild(request.run, config.dependencyImage, path.join(__dirname, 'seal.cjs'));
                check(digest === artifact, 'Retained Package volume differs from the signed candidate');
                check(!p.state(id), 'Package operation conflicts with an existing engineering run');
                check(Number.isInteger(c.runtimeMemoryMb) && c.runtimeMemoryMb >= 1024 && c.runtimeMemoryMb <= 8192, 'Invalid runtime memory');
                check(availableMemory() >= c.runtimeMemoryMb + c.reserveMemoryMb, 'Insufficient runtime headroom');
                fs.mkdirSync(p.directory(id), { mode: 0o700, recursive: true });
                p.owned(p.directory(id));
                d.backup(c, id);
                host.authorize(candidate, 'promote');
                const port = from.port === 3101 ? 3102 : 3101;
                d.freeSlot(port, runtime.runtimeUnit(id));
                const prepared = await runtime.prepare(c, { id, artifact, volume: request.run + '-work' });
                assertPackageRuntimeSchema(c, prepared.directory);
                host.authorize(candidate, 'promote');
                next = { id, port, ...prepared, artifact, headSha, previous: from, packageActivation: candidate, at: Date.now() };
                runtime.start(c, next);
                return next;
            });
        } catch (error) {
            if (next && !host.pending() && host.active().id !== id && host.proxyPort() !== next.port) {
                try { runtime.stop(next); } catch { /* Diagnostics and retained bytes stay available. */ }
            }
            throw error;
        }
    });
}

async function main() {
    check(process.getuid?.() === 0, 'Root host operator required');
    p.owned(path.resolve(__dirname, '../..'));
    const [action, operationId, configFile, ...extra] = process.argv.slice(2);
    const length = { promote: 5, rollback: 4, reconcile: 3 }[action];
    check(!extra.length && process.argv.length === length, 'Invalid Package host action');
    const c = p.config();
    if (action === 'promote') return promote(c, p.runId(operationId), configFile);
    const id = action === 'rollback' ? p.runId(operationId) : null;
    const host = hostAdapter(c);
    return withinUpdateLock(c, async () => {
        if (action === 'reconcile') {
            const journal = host.pending();
            check(journal, 'No Package routing receipt needs reconciliation');
            return settlePackageSwitch(host, journal);
        }
        const from = host.active();
        check(from.id === id && from.packageActivation?.id === id && from.previous, 'Only the current Package runtime can roll back');
        return switchPackageRuntime(host, from.packageActivation, 'rollback', async current => {
            const previous = current.previous;
            await host.verify(previous);
            if (previous.unit) d.freeSlot(previous.port, previous.unit);
            runtime.start(c, previous);
            return previous;
        });
    });
}

if (require.main === module) main().then(result => process.stdout.write(JSON.stringify(result) + '\n')).catch(error => {
    console.error(p.redact(error.message));
    process.exitCode = 1;
});

module.exports = { hostAdapter };
