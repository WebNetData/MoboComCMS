# Short-lived buyer readiness for protected input (#31)

The buyer can signal from the existing order conversation that they are free
to respond for the next five minutes. The signal appears in the secure-request
panel of the current expert and sends an in-app notice to that expert. The
buyer can withdraw it. The panel expires the indicator using the server
deadline and refreshes it with the existing secure-request poll.

An eligible order belongs to the current buyer, is paid with a paid invoice,
and still has active work eligible for secure requests. Require an assigned
expert. Bind the window to the current assignment event and expert identity.
Record only who holds the order and when the window opens and expires.
Do not request input or expose delivery details through the readiness action.

A repeated open during the same window returns that window with no new
notice. Withdrawal and expiry never approve a delivery or block the current
secure-request flow. Reassignment invalidates the signal, including when
the same expert later retakes the order.

Verify ownership, current expert, expiry, cancellation, repeat and concurrent
open, unassigned/closed orders, and assignment changes on connected PostgreSQL.
Check the buyer and assigned expert surfaces in a real browser.
