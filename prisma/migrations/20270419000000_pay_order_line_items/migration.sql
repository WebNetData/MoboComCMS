ALTER TABLE "PayPayment" ADD COLUMN "orderDetails" TEXT NOT NULL DEFAULT '';
ALTER TABLE "PayPayment" ADD COLUMN "payerAccountId" INTEGER;
ALTER TABLE "PayPayment" ADD CONSTRAINT "PayPayment_payerAccountId_fkey" FOREIGN KEY ("payerAccountId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "PayPayment_payerAccountId_createdAt_idx" ON "PayPayment"("payerAccountId", "createdAt");

CREATE FUNCTION pay_order_details_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."orderDetails" IS DISTINCT FROM OLD."orderDetails" THEN
    RAISE EXCEPTION 'Pay order details are immutable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "PayPayment_order_details_immutable"
BEFORE UPDATE OF "orderDetails" ON "PayPayment"
FOR EACH ROW EXECUTE FUNCTION pay_order_details_immutable();
