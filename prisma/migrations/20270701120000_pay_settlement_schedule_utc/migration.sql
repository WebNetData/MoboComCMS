-- Prisma stores UTC in settlement timestamps without a zone. The existing
-- trigger's comparison with CURRENT_TIMESTAMP must use that same clock.
ALTER FUNCTION "mobocom_pay_settlement_center_guard"() SET timezone TO 'UTC';
