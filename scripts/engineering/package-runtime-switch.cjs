const { check } = require('./protocol.cjs')

/** Host switch receipt. Adapters keep the existing lock, backup, runtime and proxy owners. */
async function settlePackageSwitch(host, journal) {
    const { candidate, action, from, to } = journal;
    const current = host.active();
    check(current.id === from.id || journal.phase === 'routed' && current.id === to.id, 'Active runtime changed during Package reconciliation');
    check([from.port, to.port].includes(host.proxyPort()), 'Proxy is outside the recorded Package switch');

    if (journal.phase === 'switching') {
        await host.verify(from);
        await host.ready(from);
        host.switchProxy(from.port);
        await host.publicReady(from);
        host.mark(from);
        host.clear();
        return { state: 'restored', active: from.id };
    }

    check(journal.phase === 'routed' && host.proxyPort() === to.port, 'Verified Package route changed before observation');
    await host.verify(to);
    await host.ready(to);
    await host.publicReady(to);
    host.mark(to);
    host.updatePhases(from, to);
    const outcome = await host.observe(candidate, action);
    host.clear();
    return { ...outcome, active: to.id };
}

async function switchPackageRuntime(host, candidate, action, prepare) {
    check(!host.pending(), 'A Package routing receipt needs reconciliation');
    const from = host.active();
    check(host.proxyPort() === from.port, 'Proxy is not using the pinned active runtime');
    if (action === 'promote') check(from.id !== candidate.id, 'Package runtime is already active');
    else check(action === 'rollback' && from.id === candidate.id && from.previous, 'Only the current Package runtime can roll back');

    await host.authorize(candidate, action);
    if (action === 'promote') await host.verify(from);
    const to = await prepare(from);
    check(to.id && to.id !== from.id && to.port !== from.port, 'Package runtime requires a distinct slot');
    await host.verify(to);
    await host.ready(to);
    await host.authorize(candidate, action);
    check(host.active().id === from.id && host.proxyPort() === from.port, 'Runtime changed before Package cutover');

    const journal = { phase: 'switching', candidate, action, from, to };
    host.save(journal);
    try {
        host.switchProxy(to.port);
        await host.publicReady(to);
        host.save({ ...journal, phase: 'routed' });
    } catch (error) {
        await settlePackageSwitch(host, journal);
        throw error;
    }
    return settlePackageSwitch(host, { ...journal, phase: 'routed' });
}

module.exports = { settlePackageSwitch, switchPackageRuntime };
