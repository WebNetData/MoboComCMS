# Pay operations diagnostics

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
