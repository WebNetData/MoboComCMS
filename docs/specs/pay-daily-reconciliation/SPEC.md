# Daily bank reconciliation and operational alerts

- Pay Admin managers compare one Tehran business day in the existing financial report. Provider attestations and explicitly linked SMS are distinct evidence. The report identifies unmatched incoming items, confirmed card payments without linked evidence and differing amounts. Payer-supplied receipt references remain report context only.
- Compare booked payments using confirmation day and incoming bank rows using occurrence day (SMS uses recorded receipt day). Only recorded evidence is covered. The comparison changes no payments and never judges an unlinked deposit by amount alone.
- Reuse versioned financial-period review, closing and correction. A single-day version includes bank comparison totals, bounded examples and a deterministic fingerprint from all compared rows. Earlier saved versions without these fields remain readable.
- Pay Admin overview alerts show SMS-bound receipts waiting at least 15 minutes and paid orders with blocked or unknown bot delivery. Refresh the in-panel data, and link directly to the existing payment case. Settlements-only staff see neither report nor alerts.
- Use connected fixtures for exact amount, absent evidence, mismatches, unmatched deposits, cross-midnight boundaries, scoped access and alert removal. Check rendered Persian RTL in Edge with keyboard and mobile.
