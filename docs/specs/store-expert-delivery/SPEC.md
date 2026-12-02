# Store expert conversation and delivery

Owner request 2026-12-02: customer/expert communication throughout a paid virtual
order; SMS when the customer must act; delivery can combine notes, private files,
arbitrary labelled account fields, gift-card/license codes and a payment receipt.
An explanation alone completes a foreign-site payment service. No customer
confirmation is required. Ordinary chat never completes delivery.

Continue Store Order/ProductDelivery/OrderDeliveryFile/DigitalCode, Support's
expertRequestKey thread, canonical Identity/held-work guards and Notifications/SMS.
Product order-field and delivery templates remain the configuration owners.
Never duplicate payment, identity, messaging, storage or code inventory.

The assigned specialist may request information, exchange messages/attachments,
and explicitly complete the order. The exact buyer can reply and view their
delivery. Other specialists and unrelated buyers cannot inspect the work.
Manager reassignment retains conversation history and invalidates outstanding
secure requests. Conversation can continue after delivery without changing money
or fulfillment. Fields and files are combined through the existing encrypted
delivery and private storage. Delivery result is projected inside the conversation,
not stored as plaintext credentials in TicketMessage.

External-service login codes/text use a distinct authenticated, encrypted,
short-lived OrderSecureRequest, scoped to the current holder and exact buyer.
Replies are consumed once; expiration, reassignment, cancellation or completion
clear retained ciphertext. Platform login/OTP contracts remain unchanged.

Explicit completion locks the source Order and claims ProductDelivery's current
state; keyed retries return the same result and changed payloads conflict.
Status/event/delivery reference/audit/notification intents commit together.
One of text, fields or files is required. Financial states and amounts do not
change. Legacy free-text deliveries and automatic inventory-code fulfillment
remain readable and retain their existing allocation owner.

Same-process additive API contracts: buyer GET/POST /api/store/orders/:id/conversation;
staff GET/POST existing expert-ticket; POST /api/admin/store/orders/:id/complete;
buyer/staff secure-requests GET/POST. Writes require Origin, current auth/permissions,
strict limits and no-store responses. Browser composers preserve drafts on errors.
Request/result notifications contain safe fixed text + authenticated order links,
never credentials or conversation bodies. Existing SMS settings, preferences,
verified mobile, dedupe and uncertain-delivery rules apply. One configurable
reminder (0 disables) only while the matching question remains unanswered.

Additive migration: completion retry key/hash and secure-request rows; preserve
old orders/data. Rollback retains new fields/rows and stops new commands; never
roll back financial history. Module-off blocks private APIs and queued SMS.

Acceptance: isolated PostgreSQL/no .env/non-root fixtures cover owner isolation,
completion/reply/take races, duplicate/rejected retries, atomic audit failure,
text/file/combined/code delivery, unchanged finance, secure expiry/consume and
no stale SMS after reply/completion. Maintained browser checks exercise actual
staff/customer requests, uploads/downloads, failure recovery and desktop/mobile
RTL/light/dark with scoped axe. Commands and actually executed evidence belong
in docs/agent/handoffs/STORE_EXPERT_DELIVERY.md.
