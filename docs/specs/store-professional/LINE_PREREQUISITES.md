# Exact line and stage prerequisites (#48)

The Store order manager may configure a prerequisite on a pending, manually
fulfilled virtual line from the existing line delivery panel. The manager
selects a step from the order's frozen procedure, an earlier manually fulfilled
line in that order, or both. An earlier position prevents cycles and excludes
unrelated accounts and orders. A prerequisite line must have a successful,
unrefunded delivery. A prerequisite step must have completed while the expert
procedure is active or ready for delivery. A hold continues to stop delivery.

The same order lock protects editing and completing the line. An expected
configuration revision prevents one manager from overwriting another's edit.
Current holder authority, paid order and invoice, open amendments, and settled
charges still govern delivery. No customer confirmation is needed.

Lines without configured prerequisites follow the existing whole-procedure
completion rule. A configured line can be delivered earlier while a different
line still remains. Completing the last virtual line waits for the full
procedure, preserving the existing parent completion transaction.

The staff panel shows the current prerequisites and a pending reason so the
holder can act in the correct order. The buyer's existing per-line receipt
appears when that line is delivered. Staff-only setup stays in the Admin panel.
