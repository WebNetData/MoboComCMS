# Store marketing desks

| Desk | Operator improvements |
| --- | --- |
| Stock demand | Find a product by name, variant, slug or exact product ID. Filter current stock, product or variant demand, and the start of the wait. Prioritize longest waits or demand count. |
| Abandoned carts | Find loaded carts by customer, displayed product name or exact cart ID. Filter reminder status, recency and currency. Sort by last change or item quantity. |
| Gift cards | Find an exact card ID. Filter by source, upcoming or absent expiry and issuance window. Sort newest or oldest on stable 30-row pages. |
| Loyalty ledger | Find an exact member ID. Filter entry kind, direction and time window. Sort newest or oldest on stable 30-row pages. |

Stock and cart filtering applies to the current lists of up to 100 groups and 60 carts. The carts table shows estimates at current base prices grouped by currency. Gift card and ledger filtering works across the stored rows. Program-wide gift and loyalty totals retain their existing scope. Gift list responses keep the masked suffix and explicit card ID. Existing commands own messaging, redemption, wallet and points changes.

## Local verification

The connected tests ran against a freshly migrated PostgreSQL database as an unprivileged user. The new suite verified stock grouping, two separate currency estimates for one cart, exact localized IDs, identical gift totals across filters, 31-row pagination with timestamp ties, and preserved gift states and loyalty balances. The existing cart recovery, gift card integrity, and loyalty awards suites passed. Six Store marketing unit tests, TypeScript, repository source, architecture and security invariants passed.

Chromium used the existing `mobocom-local / mobocom-app` at 1440 px light and 390 px dark. The four desks used real local HTTP and PostgreSQL fixtures. Eight scoped axe checks passed, with no page overflow or captured page errors. The test intercepted non-read requests and removed the synthetic rows. React Doctor reported zero errors and 27 warnings. The local Docker engine failed during initial verification, and the final runs followed recovery and file synchronization.

Reverting this application change restores the prior desks. There is no migration or backfill.
