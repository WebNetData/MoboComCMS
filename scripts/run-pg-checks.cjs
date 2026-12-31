// npm run test:pg — the self-contained checks that need a real PostgreSQL database (DATABASE_URL).
// Each script creates namespaced fixtures, replaces outside services with test doubles and removes what it created.
// Not part of `npm run check`: that gate must run without a database.
const { spawnSync } = require('node:child_process'), path = require('node:path')

const CHECKS = [
  'store-search-intent',
  'store-service-destinations',
  'store-delivery-revisions',
  'store-input-amendments',
  'store-reply-drafts',
  'store-customer-queue',
  'store-message-receipts',
  'store-price-schedules',
  'store-price-schedules-queue',
  'store-pause-requests',
  'store-followup-links',
  'store-escalations',
'store-consultations',
  'store-sms-coalescing',
  'store-checkout-review',
  'store-account-lines',
  'store-sale-pauses',
  'store-fulfillment-quality',
  'store-file-integrity',
  'store-input-readiness',
  'store-redelivery',
  'store-customer-workspace',
  'store-mixed-secure',
  'store-line-delivery',
  'store-code-batches',
  'store-digital-gifts',
  'store-mixed-conversation-scope',
  'store-expert-operations',
  'store-express-capacity',
  'store-purchase-options',
  'store-order-services',
  'store-order-alternatives',
  'store-expert-delivery',
  'store-secure-requests',
  'store-expert-sms',
  'wallet-iranian-units',
  'solution-packs-v2',
  'solution-packs',
  'package-apply',
  'content-publication',
  'content-canonical-alias',
  'support-page-problems',
  'support-ticket-claim',
  'ticket-workspaces',
  'site-demand-sharing-health',
  'store-quotations',
  'store-delivery-changes',
  'store-shipping-zones',
  'store-shipping-checkout',
  'personal-promotion',
  'commercial-shipping-readiness',
  'store-shipment-consolidation',
  'store-ready-first-packing',
  'store-ready-first-checkout',
  'store-packing',
  'store-reorder',
  'store-return-inspection',
  'store-opening-controls',
  'store-device-support',
  'store-launch-basics',
  'store-purchase-guides',
  'operations-health',
  'platform-workdesk',
  'admin-dashboard-layout',
  'journal-reading-mark',
  'platform-editorial',
  'platform-connections',
  'search-correction',
  'search-editions',
  'search-demand',
  'store-catalog-experiences',
  'store-gift',
  'store-desk',
  'store-order-overhead',
  'stock-locations',
  'stock-purchases',
  'store-omnichannel',
  'store-counter',
  'forms-counter',
  'form-picker',
  'forms-webhook-delivery',
  'repair-invoice',
  'ai-page-assistant',
  'ai-telemetry',
  'ai-grounded-support',
  'livechat-continuity',
  'crm-engagement',
  'crm-customer-desk',
  'crm-follow-ups',
  'crm-follow-up-queue',
  'crm-opportunities',
  'crm-opportunity-quotations',
  'commercial-operations',
  'commercial-growth',
  'commercial-service-quality',
  'commercial-service-delivery',
  'commercial-feed-readiness',
  'commercial-marketing-desks',
  'club-missions',
  'club-leaderboard',
  'club-medals',
  'commercial-catalog-operations',
  'commercial-campaign-workflows',
  'commercial-content-operations',
  'commercial-customer-operations',
  'commercial-admin-operations',
  'commercial-editorial-operations',
  'commercial-discovery-operations',
  'automation-event-recovery',
  'ai-connection',
  'ai-engineering',
  'ai-operations',
  'ai-management',
  'ai-management-reviews',
  'ai-management-actions',
  'ai-admin-operations',
  'ai-routing',
  'ai-resilience',
  'chat-web',
  'ai-production',
  'ai-production-slug',
  'ai-production-api',
 'ai-economy',
  'chatgpt-admin',
  'content-pdf',
  'automatic-forwarder',
  'human-check',
  'redis-fallback-signal',
  'permalink-routing',
  'miniapp-feed',
  'import-field-inputs',
  'import-profiles',
  'prompt-master',
  'page-lifecycle',
  'editor-media',
  'editor-groups-experts',
  'visual-studio',
  'builder-reviews',
  'editorial-schedule',
  'editor-patterns',
  'editor-synced-patterns',
  'editor-role-templates',
  'configuration-history',
  'authoring-migrations',
  'media-library',
  'music-files',
  'social-images',
  'journal-pagination',
  'games-editorial',
  'invoice-logo',
  'identity-otp',
  'google-login',
  'admin-2fa-policy',
  'admin-users',
  'sms-settings',
  'sms-delivery',
  'sms-workflows',
  'sms-panel',
  'repair-tracking',
  'repair-approval',
  'modular-capabilities',
  'mobile-account-entry',
  'vpn-group-access',
  'digital-content-pricing',
  'digital-content-pricing-migration',
  'cloud-workspace',
  'cloud-incidents',
  'hosting-catalog',
  'hosting-operations',
  'hosting-resource-monitor',
  'hosting-service-costs',
  'hosting-services',
  'hosting-renewal',
  'hosting-hourly',
  'hosting-addons',
  'hosting-domains',
  'hosting-nameservers',
  'business-trust',
  'business-trust-migration',
  'livechat-placement',
  'business-experiences',
  'business-authority',
  'business-requests-migration',
  'fulfillment-recovery-window', 'seo-entities', 'content-revisions',
  'money-state-rules', 'order-closure', 'site-popups', 'user-groups', 'vip-memberships', 'product-bundles', 'product-relationships', 'editor-page-documents', 'section-maintenance', 'invoice-void-settle', 'mellat-callback', 'invoice-viewer-access', 'import-provenance', 'admin-saved-views', 'item-timeline',
  'return-refund-integrity',
  'journal-admin-filters',
  'journal-review',
  'journal-proposals',
  'gift-card-integrity',
  'digital-codes',
  'database-insert-compat', 'analytics-integrity', 'store-funnel-report', 'notification-dedup-integrity', 'seed-role-preservation',
  'global-authentication',
  'current-account-consumers',
  'unified-avatar',
  'member-avatar-surfaces',
  'import-edit-protection',
  'profile-merges',
  'content-management',
  'content-restore-atomic',
  'moderation-rounds',
  'copyright-decision',
  'moderation-rounds-migration',
  'settings-history',
  'section-settings-history',
  'owner-settings-history',
  'editor-module-blocks',
  'search-advanced-scale',
  'search-scan-cap',
  'repository-license-owner',
  'masked-file-authority',
  'global-restriction-admin',
  'telegram-authority',
  'telegram-merge-safety',
  'extension-state',
  'extension-state-integrity',
  'extension-jobs',
  'module-availability',
  'package-integrity',
  'package-command',
  'package-authority',
  'package-crud',
  'roadmap-preferences',
  'catalog-editions',
  'content-translation',
  'form-localization',
  'translation-refresh',
  'package-editor-drafts',
  'section-package',
  'package-source',
  'repository-install',
  'repository-entitlement',
  'repository-section-palette',
  'repository-license-map',
  'repository-vendor-licenses', 'repository-platform-plan',
  'repository-purchase',
  'repository-purchase-recovery',
  'repository-purchase-diagnostics',
  'repository-vendor-admin',
  'repository-vendor-files',
  'repository-archive-diagnostics',
  'repository-upload-reservations',
  'repository-upload-crash',
  'repository-upload-recovery',
  'repository-upload-recovery-live',
  'repository-upload-migration',
  'repository-owner-integrity',
  'queue-lease',
  'queue-authority',
  'import-execution-authority',
  'import-execution-authority-migration',
  'forum-flag-queue', 'forum-category-moderators', 'forum-staff-sanctions', 'scoped-restrictions', 'scoped-restrictions-migration', 'scoped-restrictions-single-connection',
  'forum-board-index', 'forum-clubs',
  'forum-activity-stream', 'forum-leaderboard', 'forum-reputation',
  'moderation-queue', 'moderation-cases', 'posts-permission-migration',
  'marketplace-seller-money', 'staff-teams',
  'integrity-report', 'forum-member-profile', 'editorial-collections',
  'recommendations-listening', 'recommendation-providers', 'community-block-coverage', 'music-language',
  'home-recommendations',
  'gift-membership-recovery', 'forum-members-groups', 'member-lists',
  'cart-writes', 'guest-cart-ownership', 'cart-checkout-snapshot', 'cart-merge-cap', 'cart-recovery', 'loyalty-awards',
  'inventory-hold-expiry', 'frenzyex-reconciliation', 'newsletter-send', 'queue-jobs', 'social-queue', 'scrub-recent', 'account-reviews', 'review-dimensions', 'compare-dimensions', 'review-badge-backfill',
  'reseller-recovery-provision', 'search-facets',
  'community-moderation', 'journal-comment-notifications',
  'referral-reward-recovery', 'loyalty-redemption-recovery',
  'renewal-resume', 'notification-policy', 'notification-translation-coverage',
  'cinema-calendar', 'media-tracks', 'player-subtitles', 'library-cinema-progress',
  'library-music-progress',
  'member-dashboard-layout',
  'member-following',
  'inbox-categories',
  'member-activity',
  'store-recommendations',
  'episode-air-alerts', 'cinema-people', 'cinema-people-admin', 'music-artist-profiles', 'celebrity-profile', 'cinema-discovery', 'cinema-formats', 'vocabulary', 'builder-history', 'site-identity-homepages', 'dashboard-service-ordering',
  'taxonomy-recount',
  'cinema-people-names',
  'cinema-queue-lifecycle',
  'cinema-notification-delivery',
  'player-breaks',
  'ai-usage',
  'ai-route-evidence',
]

// These invoke optional tools/protocol servers, queue workers or canonical-setting fixtures.
// Media checks require owned mobocom_media_*; reliability checks require mobocom_reliability_*.
// Journal review reliability requires its own mobocom_review_reliability_* database.
// Run explicitly on those isolated databases, never the site's database.
// Web operations needs an empty first-owner database; import compatibility also requires an explicitly disposable DB.
const OPTIONAL_CHECKS = ['cloud-navigation', 'navigation-control', 'menu-translation', 'updater-github', 'web-operations', 'installer-host-setup', 'import-content-compat', 'media-archive', 'media-storage', 'content-authoring', 'journal-notification-intents', 'compatible-audio', 'admin-policy-history', 'journal-review-reliability', 'journal-block-proposals', 'search-editions-scale']
// These Pay fixtures require a migrated, disposable database owned by a non-superuser.
const PAY_CHECKS = [
  'mobocom-pay',
  'pay-account-lifecycle',
  'pay-receiving-readiness',
  'pay-wallet-resolution',
  'pay-action-alerts',
  'pay-bank-replacement',
  'pay-shared-checkout',
  'pay-bot',
  'pay-routing-operations',
  'pay-bale-collection',
  'pay-usdt-equivalent',
  'pay-fx-automation',
  'pay-private-merchants',
  'pay-assets',
  'pay-webhooks',
  'pay-settlement-center',
  'pay-merchant-account',
  'pay-gateway-access',
  'pay-terminal-keys',
  'pay-private-api-access',
  'pay-financial-period',
  'pay-public-account',
]
OPTIONAL_CHECKS.push(...PAY_CHECKS, 'pay-center-upgrade', 'pay-wallet-upgrade', 'crm-scope-currency', 'playlist-audience', 'expert-order-ticket')
// Immutable commercial receipts are retained; this fixture requires an owned disposable mobocom_checkout_db_* database.
OPTIONAL_CHECKS.push('repository-platform-commerce', 'repository-platform-purchases', 'repository-platform-history')
OPTIONAL_CHECKS.push('repository-platform-renewal-notices')
OPTIONAL_CHECKS.push('section-hosts')
OPTIONAL_CHECKS.push('repository-platform-refund')
OPTIONAL_CHECKS.push('account-control')
OPTIONAL_CHECKS.push('account-erasure-files')
// Real ffprobe/ffmpeg with libx264 (as in the Dockerfile) on MKV/MP4 files the check makes; run on a database copy.
OPTIONAL_CHECKS.push('found-subtitles')
// The signed callback fixture writes through real Billing into its own disposable database.
OPTIONAL_CHECKS.push('billing-callback-admission', 'billing-browser-callback-admission')
OPTIONAL_CHECKS.push('newsletter-unsubscribe', 'profile-upload-admission', 'pwa-logo')
// These two scripts enforce a dedicated, disposable database name themselves.
OPTIONAL_CHECKS.push('store-customer-journey', 'store-development-pack')
const REGISTERED = [...CHECKS, ...OPTIONAL_CHECKS]
if (process.argv.length === 3 && process.argv[2] === '--inventory') {
  const inventory = require('./pg-check-inventory.cjs')(CHECKS, OPTIONAL_CHECKS)
  console.log(JSON.stringify(inventory, null, 2))
  process.exit(inventory.errors.length ? 1 : 0)
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Example: node --env-file=.env scripts/run-pg-checks.cjs')
  process.exit(2)
}
const requested = process.argv.slice(2)
const payOnly = requested.length === 1 && requested[0] === '--pay'
if (payOnly) {
  const url = process.env.DATABASE_URL
  const database = URL.canParse(url) ? new URL(url) : null
  if (!database || !['postgres:', 'postgresql:'].includes(database.protocol) ||
      !/^\/mobocom_pay_test_[a-z0-9_]+$/.test(database.pathname)) {
    console.error('The Pay suite requires a disposable mobocom_pay_test_* PostgreSQL database.')
    process.exit(2)
  }
}
const only = payOnly ? PAY_CHECKS : requested
const unknown = only.filter((name) => !REGISTERED.includes(name))
if (unknown.length) {
  console.error(`Unknown check: ${unknown.join(', ')}. Available: ${REGISTERED.join(', ')}`)
  process.exit(2)
}
let failed = 0
for (const name of only.length ? only : CHECKS) {
  const started = Date.now()
  const run = spawnSync(process.execPath, [path.join(__dirname, `${name}.connected.cjs`)], { encoding: 'utf8', env: process.env })
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  if (run.status === 0) { console.log(`ok   ${name} (${seconds}s)`); if (name === 'search-advanced-scale') console.log(run.stdout.trim()) }
  else {
    failed++
    console.log(`FAIL ${name} (${seconds}s)`)
    // Keep diagnostic output on failure so the caller can save the actual assertion in its log.
    if (run.error) console.error(run.error.message)
    if (run.stdout) console.log(run.stdout.trimEnd())
    if (run.stderr) console.error(run.stderr.trimEnd())
  }
}
console.log(failed ? `${failed} PostgreSQL check(s) failed` : 'Requested PostgreSQL checks passed')
if (!only.length) console.log(`Optional isolated checks not run: ${OPTIONAL_CHECKS.join(', ')}`)
process.exit(failed ? 1 : 0)
