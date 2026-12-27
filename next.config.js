const { HTML_LIMITED_BOT_UA_RE } = require('next/dist/shared/lib/router/utils/html-bots')

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep the installed Next crawler policy and require complete HTML-head metadata for Googlebot as well.
  htmlLimitedBots: new RegExp(`${HTML_LIMITED_BOT_UA_RE.source}|Googlebot`, HTML_LIMITED_BOT_UA_RE.flags),
  // Reduce Webpack's peak heap on small update hosts without skipping build/type checks.
  experimental: {
    webpackMemoryOptimizations: true,
    // Reviewed releases are immutable; ISR uses Next's bounded memory cache.
    isrFlushToDisk: !process.env.ENGINEERING_RUN_ID,
  },
  // Runtime uploads, private paid files and credentials are mounted data, never release assets.
  outputFileTracingExcludes: { '/*': ['./storage/**/*'] },
  outputFileTracingIncludes: { '/*': ['./scripts/backup-worker.cjs', './scripts/backup-core.cjs'] },
  // SFTP/FTP clients load native optional modules at runtime; never bundle them.
  serverExternalPackages: ['ssh2', 'ssh2-sftp-client', 'basic-ftp', 'cpu-features', 'ioredis', 'pdfkit'],
  // CDN: CDN_URL (e.g. https://cdn.example.com) serves /_next/static from a CDN pull zone.
  assetPrefix: process.env.CDN_URL || undefined,
  async headers() {
    const year = 'public, max-age=31536000, immutable'
    const week = 'public, max-age=604800, stale-while-revalidate=86400'
    return [
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: year }] },
      { source: '/images/:path*', headers: [{ key: 'Cache-Control', value: week }] },
      { source: '/icons/:path*', headers: [{ key: 'Cache-Control', value: week }] },
      // Let CDNs and browsers reuse cross-origin fonts and static files.
      { source: '/_next/static/:path*', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }] },
    ]
  },
}

// Development and production output must not overwrite each other during preview.
module.exports = (phase) => ({
  ...nextConfig,
  // A local preview traverses many unrelated sections. Keep hot routes, but let
  // Webpack retire inactive entries and use Node's module cache for server-only SDKs.
  ...(phase === 'phase-development-server' ? {
    onDemandEntries: { maxInactiveAge: 65_000, pagesBufferLength: 3 },
    // Next already caches development modules in memory with generation-based
    // eviction. Persisting the server graph as well builds multi-GB packs while
    // routes are being compiled. Keep the smaller compressed browser cache.
    ...(!process.env.TURBOPACK ? {
      webpack(config, { isServer }) {
        if (config.cache?.type === 'filesystem') {
          if (isServer) config.cache = false
          else config.cache.allowCollectingMemory = true
        }
        config.parallelism = Math.min(config.parallelism ?? 100, 24)
        return config
      },
    } : {}),
    serverExternalPackages: [
      ...nextConfig.serverExternalPackages,
      '@anthropic-ai/sdk', 'imapflow', 'mailparser', 'nodemailer', 'web-push', 'sanitize-html', 'qrcode', 'hls.js', 'bcryptjs',
    ],
  } : {}),
  distDir: phase === 'phase-development-server' ? '.next-dev' : '.next',
})
