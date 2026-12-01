# Pay operations diagnostics

## Receiving readiness, diagnostic steps and actionable alerts — 2026-12-01

Owner authorized all three continuations after merged PR552/main8bd45650.
Extend the existing Billing Pay Admin owners; no second payment matcher,
notification system, bank registry or source of checkout eligibility.

- **Readiness:** authenticated, human `mobocom-pay.manage` staff can inspect saved
  gateway → destination → optional merchant terminal → SMS source configuration.
  A bounded selector exposes only permitted Admin metadata. The assessment uses
  the canonical collection context and gateway-policy helpers; it distinguishes
  checkout availability, automatic SMS capability and manual fallback. Explain
  policy/account/display/source/owner/terminal blockers with existing settings
  links. Configuration readiness is not proof of phone connectivity or settlement;
  amount-, payer-, time- and payment-specific checks remain checkout's authority.
  The new same-process GET `receiving-readiness` returns typed redacted facts and
  explicit truncation. Invalid selections fail; no silent substitute scope.
- **Diagnostic:** extend the existing POST `sms-forwarder-test` result additively.
  Preserve stage/code/amountRial/message and original first-receipt lookup. Show
  payload, source, amount/template, account, exact quote, time and authority steps
  as passed/failed/not run. No inferred success for checks that did not execute.
  Distinguish saved observation time from hypothetical first arrival now. A link
  to the existing Pay case is allowed only after an exact account-bound quote;
  malformed/unmatched input cannot invent a payment association. Test execution
  creates no notice, job, payment, financial credit or source-health event.
- **Alerts:** extend existing `action-alerts`, polling and in-panel cards with
  bounded examples and accurate counts of recent SMS rejection patterns, parsed
  incoming notices with no exact quote/link, and overdue payment review. Existing
  receipt SMS_WAIT and blocked/unknown bot alerts remain. A source problem links
  to source monitoring/setup; a known payment links to its existing case. Never
  guess a payment for unlinked evidence or automatically retry/credit it. States
  resolved in the canonical records stop producing alerts.

All three preserve module-off and permission denials, source ownership, canonical
Identity, CAS writes, financial history, exact units, tenant/payment scope and
idempotency. Inputs and returned identifiers are bounded/validated; never return
tokens, raw bank SMS, full bank numbers or unneeded customer data. No schema,
migration, provider/network send, production data change or deployment.

UI stays in current Admin/Pay addresses with approved SDS/MoboCom tokens, Persian
RTL, explicit LTR identifiers, semantic steps, keyboard access and truthful
loading/empty/error/success states. Readiness is available from current settings
and diagnostics/alerts link to the current owners, not new competing desks.

Acceptance: maintained connected PostgreSQL coverage for readiness parity and
permission/module-off/invalid scope, read-only diagnostic steps and timestamp
replay, alert boundaries/resolution/counts/links; all existing Pay regressions;
TypeScript/source/architecture/security; scoped React Doctor and real Edge
1440 light/dark plus390 mobile, persisted fixtures, keyboard and scoped axe.
An independent review and actual cleanup evidence are recorded in the existing
Pay handoff. No full release/build or live-bank readiness claim. Rollback reverts
the read models/UI and additive diagnostic fields while retaining financial data.

Billing extends the existing Pay Admin screens and keeps the current scheduler,
receipt, transfer review, audit and payment owners.

- SMS source operators may replay a test body through the real credential and
  parsing checks. The result is a diagnostic hint and creates no notice or job.
- The review desk shows exact matches and up to eight nearby pending cases
  within 5,000 rial of the message on the same account, accepted before the
  message and with expiry within two hours of it or later. Existing confirmation
  checks own all financial writes. Paid suggestions open the existing result.
- Full-access staff may read and audit up to 25 prior payments in the same
  merchant scope. Verified mobile matches are exact and checked against the
  encrypted phone. Bot identifiers are labelled as bot-reported. The phone
  search examines up to 500 recent last-four candidates and reports truncation.
- Transfer monitoring links 24-hour merchant settlement totals, current review
  reasons and undelivered paid bot orders to the corresponding filtered queues.
- Receipt retention shows the temporal backlog and the last worker outcome to
  full-access staff. Preview does not remove images. Worker failure is recorded.

The slice adds no migration or public API. Verify the Pay PostgreSQL suite,
architecture and type checks, then preview RTL settings, monitoring, payment
filters and reconciliation in Chromium on the existing local container.
