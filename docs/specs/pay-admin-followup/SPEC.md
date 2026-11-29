# Pay payment follow-up and settings impact

- Existing Pay Admin finder and payment details own the case. Keep its invoice,
  transaction and last-four lookup. Exact full-phone search requires full Admin,
  a same-origin POST and strict limits. Do not log the phone or include it in a URL.
- Follow-up reads the canonical receipt, explicitly linked bank/SMS evidence and
  selected decisions from the audit log. A similar amount is not attribution.
- Preview is read-only. Bank accounts, terminal destination and SMS source
  configuration retain their existing authorizers and save commands.
  Terminal cards affect new requests. SMS bindings freeze the source version.
- Preview shows direct terminal assignments, configured pool use and outstanding
  payment/receipt/quote counts where relevant, with links to affected Pay payment records. Report blocked settings and give
  an actionable next step. Writes continue to validate current data.
- Acceptance covers real PostgreSQL with a scoped operator, exact matching with
  a shared last-four suffix, explicit evidence linkage and nonmutation, plus
  Edge in Persian RTL on desktop and mobile.
