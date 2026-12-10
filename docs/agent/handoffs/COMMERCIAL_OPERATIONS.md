# Commercial operations — 2026-12-10

- **Analytics and Checkout.** The current browser tab remembers the last valid
  `utm_source` and `utm_campaign` for 30 minutes. Use short slug identifiers,
  for example `?utm_source=newsletter&utm_campaign=winter-sale`. The tag is
  optional user-agent-supplied attribution and never participates in pricing,
  identity or payment. The original order keeps the value captured at creation.
  The existing Analytics retention job expires it alongside the device bucket.
  Privacy signals and disabled Store or Analytics prevent collection. The report
  requires `analytics.view` and `orders.manage`, uses the payment-day cohort and
  keeps currencies separate. Full refunds zero the invoice once. Partial returns
  require a recorded wallet or register result. Independent Store adjustments
  are deducted once. Untagged orders are outside the campaign report.
- **CRM.** The opportunity board shows the current quotation or linked order
  outcome with a link and source timestamp. The paid-decision filter presents
  still-open opportunities with a paid order for an existing human disposition.
  CRM scope and Store order authority apply. Ambiguous linked orders need review.
- **Fulfillment and Support.** Order Operations shows up to 50 paid online orders
  whose delivery status last changed at least 24 hours ago, with finite stock,
  shipping and delivery-job evidence. The Support inbox filters unanswered tickets
  with overdue or upcoming first-response deadlines in the next two hours and
  applies existing department access before ordering. Both views are read-only.
- **Journal and Pages.** Existing article schedule and page draft list include
  SEO, local link and media checks on saved editorial text. The check is
  advisory. External and unsupported routes are marked for manual review.
  It reads only local database records and does not fetch link targets. Page
  builder-generated content falls outside the saved editorial body check.

## Product feed preview — 2026-12-10

The Store feed panel uses the saved feed projection, with sample coverage, filters and a separate settings draft. [Scope and local evidence](../../specs/commercial-growth/FEED_READINESS.md).

## Upgrade

The additive `20270529120000_store_checkout_campaign` migration adds a nullable
checkout analytics tag. Generate Prisma after updating the schema. Rollback
can retain the column and data. No historic source is inferred from old visits.

## Executed verification

The disposable PostgreSQL test database applied all 301 migrations as a
non-superuser. Ten connected suites passed, including original checkout replay,
disabled-attribution behavior, exact gross/refund/net in separate currencies,
return evidence, CRM scope, first-response deadlines and draft link/media checks.
TypeScript, syntax, architecture, security, migration manifest, schema parity
and money schema checks passed. React Doctor scanned the five main affected
components with no blocking errors and eight advisory warnings.

The existing `mobocom-local / mobocom-app` migrated after a verified local
PostgreSQL backup. The app retained its container, database, environment,
storage and mounts. The 33 runtime files matched the development checkout and
the health endpoint returned 200. The source mount was restored after staging
the migration. A future bare container restart requires source reconciliation
with the authoritative checkout under the existing local workflow.

Actual Edge passed six views each at 1440 px light and 390 px dark. The
browser captured the campaign from a public landing URL and exercised the
Analytics report, CRM paid filter, order evidence, response deadlines, Journal
schedule and Page draft checklist. Campaign scoped axe, page overflow and
page-error checks passed. Synthetic records were removed after the runs.
