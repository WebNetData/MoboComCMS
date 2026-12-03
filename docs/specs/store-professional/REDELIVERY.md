# Failed delivery attempts and rescheduling (#35)

An order manager records a failed attempt against the exact parcel already
out for delivery. Select a reason from a fixed list. The manager can then
choose an estimated retry day and revise the day if the carrier changes it.
Both steps append to the existing shipment history. The buyer's order
shows the reason and most recent retry day, and the Inbox carries a notice.
Public tracking shares generic progress only.

Use the existing Order dispatch lock and parcel version claim. A repeated
command returns the original result. A stale version, foreign parcel,
closed order or invalid date fails. Parcel tracking, invoice, payment and
shipping price continue through their existing paths. A retry day is an
estimate from the operator. It does not reserve a carrier time slot or
collect a second delivery fee.
