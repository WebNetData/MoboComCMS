-- Prisma stores UTC in bank payment timestamps without a zone.
ALTER FUNCTION mobocom_dedicated_bank_guard() SET timezone TO 'UTC';
