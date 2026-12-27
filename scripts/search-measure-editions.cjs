const { Prisma } = require('@prisma/client')
const { randomUUID } = require('node:crypto')
const assert = require('node:assert/strict')
const loadSource = require('./connected-source-loader.cjs')

function summarizePlan(root) {
  const nodes = []
  function visit(node, depth) {
    nodes.push({
      depth,
      node: node['Node Type'],
      relation: node['Relation Name'],
      index: node['Index Name'],
      estimatedRowsPerLoop: node['Plan Rows'],
      actualRowsPerLoop: node['Actual Rows'],
      loops: node['Actual Loops'],
      removedByFilterPerLoop: node['Rows Removed by Filter'] || 0,
      removedByJoinFilterPerLoop: node['Rows Removed by Join Filter'] || 0,
    })
    for (const child of node.Plans || []) visit(child, depth + 1)
  }
  visit(root, 0)
  return nodes
}

function percentile(samples, p) {
  const times = samples.map(sample => sample.ms).sort((a, b) => a - b)
  return times[Math.ceil(times.length * p) - 1]
}

// Exercise the actual publication query, including the path, visibility and language predicates.
// All synthetic rows are rolled back, even on assertion or EXPLAIN failure.
module.exports = async function measureEditions(db, docs, runs, output) {
  const url = new URL(process.env.DATABASE_URL)
  assert.ok(['postgres', 'localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  assert.match(url.pathname, /^\/mobocom_\w*test_\w+$/)
  assert.ok(Number.isSafeInteger(runs) && runs >= 1, 'Expected one or more samples')
  const term = 'pruebasdatos' + randomUUID().replace(/\d/g, n => 'ghijklmnop'[Number(n)]).replaceAll('-', '').slice(0, 6)
  const rollback = new Error('end of measurement')
  const prefix = 'perf' + randomUUID().replaceAll('-', '')
  await assert.rejects(db.$transaction(async tx => {
    const now = new Date()
    for (let offset = 0; offset < docs; offset += 500) {
      const slugs = Array.from({ length: Math.min(500, docs - offset) }, (_, i) => prefix + '-' + (offset + i))
      const pages = await tx.page.createManyAndReturn({
        data: slugs.map(slug => ({ slug, title: slug, status: slug === prefix + '-1' ? 'DRAFT' : 'PUBLISHED' })), select: { id: true, slug: true },
      })
      const translations = await tx.contentTranslation.createManyAndReturn({
        data: pages.map(({ id, slug }) => ({
          pageId: id, slug, kind: 'pages', locale: 'es', title: prefix, liveTitle: slug === prefix + '-0' ? prefix + ' ' + term + ' آزمایشی' + term : prefix,
          liveSummary: 'edición de prueba', liveSlug: slug,
          liveSearchText: slug === prefix + '-0' ? prefix + 'rare' : slug === prefix + '-1' ? prefix + 'draft' : slug === prefix + '-2' ? null : 'texto',
          publishedAt: now, publicationUpdated: now, reviewedSource: 'fixture',
          liveDocument: slug === prefix + '-2'
            ? JSON.stringify({ version: 1, blocks: [{ type: 'paragraph', text: prefix + 'pending' }] })
            : '{"version":1,"blocks":[]}',
        })), select: { id: true, slug: true },
      })
      await tx.contentTranslationPath.createMany({ data: translations.map(({ id, slug }) => ({
        kind: 'pages', locale: 'es', slug, translationId: id,
      })) })
    }
    // Autovacuum cannot see the uncommitted fixture. Without fresh estimates
    // the planner can assume one row and rescan the entire path table per page.
    await tx.$executeRaw`ANALYZE "Page", "ContentTranslation", "ContentTranslationPath"`
    const load = loadSource({
      '@/platform/database/prisma': { db: {
        $queryRaw: (strings, ...args) => tx.$queryRaw(Prisma.sql`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${Prisma.sql(strings, ...args)}`),
      } },
    })
    const { editionCandidates } = load('src/modules/search/server/edition-candidates.ts')
    const { normalizePersian } = load('src/shared/text/persian.ts')
    const typo = term.slice(0, 4) + term[5] + term[4] + term.slice(6)
    for (const [label, token, expected, match] of [
      ['common', prefix, Math.min(60, docs - 1)], ['rare', prefix + 'rare', 1], ['absent', prefix + 'absent', 0],
      ['pending-search-text', prefix + 'pending', 1],
      ['persian', 'آزمایشی' + term, 1], ['draft', prefix + 'draft', 0], ['typo', typo, 1, 'title-typo'],
    ]) {
      const samples = []
      let planNodes
      for (let n = 0; n < runs; n++) {
        const [row] = await editionCandidates({ locale: 'es', match, tokens: [normalizePersian(token)], includePages: true, includePosts: true,
          includeForms: false, catalogTypes: [], now, since: null, limit: 60 })
        const plan = row['QUERY PLAN'][0]
        assert.equal(plan.Plan['Actual Rows'], expected, label)
        samples.push({
          ms: plan['Execution Time'],
          planningMs: plan['Planning Time'],
          hits: plan.Plan['Shared Hit Blocks'] || 0,
          reads: plan.Plan['Shared Read Blocks'] || 0,
          localHits: plan.Plan['Local Hit Blocks'] || 0,
          localReads: plan.Plan['Local Read Blocks'] || 0,
          tempReads: plan.Plan['Temp Read Blocks'] || 0,
          tempWrites: plan.Plan['Temp Written Blocks'] || 0,
        })
        if (n === 0) planNodes = summarizePlan(plan.Plan)
      }
      const result = { label, docs, returnedRows: expected, medianMs: percentile(samples, 0.5), p95Ms: percentile(samples, 0.95), samples, firstSamplePlan: planNodes }
      output.push(result)
      console.log(JSON.stringify(result))
    }
    throw rollback
  }, { timeout: 180000 }), error => error === rollback)
}
