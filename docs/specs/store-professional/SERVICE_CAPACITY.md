# Show service capacity before purchase (#9)

An order manager enables a capacity indicator for a configured first-party
manual service in the existing expert workflow editor. At product view time,
use the first step's required skill, the product scope, the active staff role,
the expert's presence lease and current paid workload. Show whether an
eligible expert has space, all available experts are full, or no live status
can be reported. Do not send staff identities, exact workload or queue
position to the buyer. An unavailable or missing result leaves purchase
available under the normal Store policy.

The indicator describes the moment checked. It does not book an expert,
guarantee a start time or override checkout admission. Existing workflows
start with the indicator off. Verify scope, presence expiry, workload changes,
and manager configuration with PostgreSQL and actual product/manager views.
