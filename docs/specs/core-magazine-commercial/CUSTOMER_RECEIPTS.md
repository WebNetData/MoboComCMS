Executed bounded acceptance: [sanitized receipt](customer-receipts-validation-2026-12-09.json).
[Handoff and limits](../../agent/handoffs/COMMERCIAL_MODULARITY.md#customer-subscription-history--2026-12-09).
Actual-site sales remainOFF; this is not public launch approval.

# Customer subscription receipt history — 2026-12-09

Continue merged PR576/main35d72a63 on
`feat/platform-customer-receipts-2026-12-09` in
`.mobocom/commercial-platform-customer-20261209`. The owner requested the next
commercial step. Extend the existing Repository receipts and account dashboard;
preserve Core/Identity/Wallet ownership and all previous uncommitted changes.

## Scope and contract

Add durable read-only history below the subscription offer in `/dashboard/licenses`.
Only the currently authenticated active account sees its own purchase/renewal rows,
including staff. No caller-supplied owner or admin bypass. Receipt history remains
visible when sale/vendor switches are off; Repository module-off remains404.
Historical amounts/terms/cutoffs remain distinct from current license state.

New same-process `GET /api/repo/platform/purchases` accepts only an optional single
`page` parameter: canonical decimal1..10000, default1. Reject unknown/duplicate
fields422. A single Serializable read transaction freshly verifies canonical
Identity/module authority and selects/counts rows with `userId=currentUser.id`,
descending IDs,25 per page. Authentication precedes query validation. Return a
typed `{rows,total,page,pageSize:25}`; each row is the existing public
`PlatformReceipt`, serialized through the same owner. No wallet ID, key/hash,
email, owner ID, raw metadata or mutable current-price/state inference. Apply
private/no-store, `Vary: Cookie` and the existing strict read-rate mechanism.
Preserve the original offer/nonce/payment HTTP contracts.

No schema/dependency, charge, refund, compensation, reissue, replay, download,
automatic renewal, public-sale activation or redistribution change. Actual-site
sales remainOFF with approved monthly8m/yearly80m **toman** defaults.

## Presentation and acceptance

Reuse the dashboard's Persian RTL typography, semantic tokens, full-width layout,
`dash-card`, buttons and existing receipt amount/date formatters. Show receipt
number, purchase/renewal, term, exact amount/unit, recorded date and explicitly
historical period end; disclose the request nonce in optional details. A compact
responsive receipt list has no financial action. Preserve existing license key
cards and unknown-outcome recovery. Refresh after confirmed purchase, explicit
refresh and numbered previous/next navigation; clear stale results on page/account
changes, cancel old fetches, and validate success DTOs before formatting.
Provide truthful loading/empty/error/denied/invalid-response states and keyboard
controls, matching light/dark at1440/390. Figma frames unavailable; existing
MoboCom/SDS evidence governs. No new palette, font or protected-page redesign.

Use real disposable nonroot PostgreSQL/no.env:26 own receipts plus foreign rows,
exact paging/count/ownership (including staff), current account revocation,
invalid queries, module-off, sale/vendor-off, historical renewal/revocation,
minimal DTOs and unchanged financial hashes for reads. Deliberately remove the
owner predicate in a private copy and require the regression to fail, then restore.
Run relevant existing units/receipt/checkout regressions and full types.

Extend the already maintained real same-container lifecycle: actual HTTP own lists
monthly2/yearly1/empty0 after its3 canonical money commands, foreign filters422,
anonymous/suspended401/module404, no business response fixtures. Exercise real UI
refresh/details/history, scoped axe/RTL/keyboard, screenshots in8 theme/width views,
and independent review. Preserve original container/env/storage/financial hashes;
remove only owned fixtures after verified restoration. Sol applies Qwen artifacts
and independently executes checks through the existing split workflow. No native
OpenAI agents, provider/key/configuration changes, merge, production or hosted CI.

Rollback removes compatible read/UI source while retaining all immutable receipts,
Wallet history, licenses/keys and migration299. This slice is not launch approval.
