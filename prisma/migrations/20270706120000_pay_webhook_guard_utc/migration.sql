-- Prisma writes UTC to the zone-free PayPayment.paidAt column. Interpret it
-- consistently when comparing it with the ISO timestamp in the saved webhook.
ALTER FUNCTION mobocom_pay_webhook_guard() SET timezone TO 'UTC';
