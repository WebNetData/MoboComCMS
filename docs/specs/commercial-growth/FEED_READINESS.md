# Store feed readiness

The Store feeds page previews the saved Torob, Emalls and XML product projection. The preview examines the first 100 database candidates in updated-time and ID order. It reports the number examined and the number that passed the existing price projection. Operators can filter the sample by title, exact localized ID, category, stock, image and discount, with 12 rows per page.

Feed switches and common settings share one draft. An explicit save updates the configuration. Failed saves preserve the draft, and the preview shows the last saved configuration. Copy feedback follows the clipboard result. The protected Emalls card shows the base URL and displays the credential requirement. Blank input preserves the credential, a dash clears it, and an invalid value is refused.

The existing Store service owns eligibility, price calculation, provider addresses and serialization. This change has no migration. Revert the application change to restore the earlier Admin page.

## Verification

The connected suite used freshly migrated PostgreSQL and a non-root app role. It checked the canonical price, saved stock and category rules, exclusion of member-only and foreign-currency items, a 100-candidate cap, deterministic ties, rejection of an invalid token and preservation of its previous value, and the Admin guard. Five existing feed/newsletter unit checks, TypeScript, repository source, architecture and security invariants passed.

Chromium used the existing local `mobocom-app` at 1440 px light and 390 px dark. The actual Admin GET included the synthetic product at its expected price. Interactions covered the preview filters, failed clipboard feedback, preservation of a draft after a simulated save failure, and cancelling a draft. Two scoped axe scans passed. The browser test intercepted all writes; the connected suite exercised persistence. React Doctor reported zero errors and two warnings. Synthetic browser records were removed. Live provider fetching remains outside this evidence.
