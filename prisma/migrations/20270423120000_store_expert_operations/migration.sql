-- Additive Store operational records. Existing orders/invoices/deliveries are preserved.
CREATE TABLE "StoreExpertProfile" (
  "userId" INTEGER PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "presence" TEXT NOT NULL DEFAULT 'OFFLINE', "capacity" INTEGER NOT NULL DEFAULT 3,
  "skills" TEXT NOT NULL DEFAULT '[]', "productIds" TEXT NOT NULL DEFAULT '[]',
  "availableUntil" TIMESTAMP(3), "lastAssignedAt" TIMESTAMP(3), "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StoreExpertProfile_shape" CHECK ("presence" IN ('AVAILABLE','BUSY','OFFLINE') AND "capacity" BETWEEN 1 AND 50 AND jsonb_typeof("skills"::jsonb)='array' AND jsonb_typeof("productIds"::jsonb)='array')
);
CREATE TABLE "StoreExpertWork" (
  "orderId" INTEGER PRIMARY KEY REFERENCES "Order"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL DEFAULT 1, "template" TEXT NOT NULL DEFAULT '[]',
  "stepIndex" INTEGER NOT NULL DEFAULT 0, "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "holdReason" TEXT NOT NULL DEFAULT '', "holdUntil" TIMESTAMP(3), "heldAt" TIMESTAMP(3), "followupNotifiedAt" TIMESTAMP(3),
  "warrantyDays" INTEGER NOT NULL DEFAULT 0, "warrantyTerms" TEXT NOT NULL DEFAULT '', "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StoreExpertWork_shape" CHECK ("version">0 AND "status" IN ('ACTIVE','HELD','READY_TO_DELIVER','COMPLETED') AND jsonb_typeof("template"::jsonb)='array' AND "stepIndex" BETWEEN 0 AND jsonb_array_length("template"::jsonb) AND "warrantyDays" BETWEEN 0 AND 3650 AND char_length("warrantyTerms")<=4000 AND ("status"<>'HELD' OR ("holdUntil" IS NOT NULL AND "heldAt" IS NOT NULL AND char_length("holdReason")>0)))
);
CREATE INDEX "StoreExpertWork_status_holdUntil_idx" ON "StoreExpertWork"("status","holdUntil");
CREATE TABLE "OrderServiceCharge" (
  "id" SERIAL PRIMARY KEY, "orderId" INTEGER NOT NULL REFERENCES "Order"("id") ON DELETE RESTRICT,
  "createdById" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "version" INTEGER NOT NULL DEFAULT 1, "title" TEXT NOT NULL, "description" TEXT NOT NULL,
  "amountMinor" BIGINT NOT NULL, "currency" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'OFFERED',
  "childOrderId" INTEGER REFERENCES "Order"("id") ON DELETE RESTRICT,
  "expiresAt" TIMESTAMP(3) NOT NULL, "decidedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OrderServiceCharge_shape" CHECK ("version">0 AND "amountMinor">0 AND "amountMinor"<=1000000000000 AND "status" IN ('OFFERED','ACCEPTED','REJECTED','CANCELLED') AND ("status"='ACCEPTED')=("childOrderId" IS NOT NULL) AND ("status"='OFFERED')=("decidedAt" IS NULL) AND "orderId" IS DISTINCT FROM "childOrderId")
);
CREATE UNIQUE INDEX "OrderServiceCharge_childOrderId_key" ON "OrderServiceCharge"("childOrderId");
CREATE INDEX "OrderServiceCharge_orderId_status_idx" ON "OrderServiceCharge"("orderId","status");
CREATE TABLE "OrderServiceCase" (
  "id" SERIAL PRIMARY KEY, "orderId" INTEGER NOT NULL REFERENCES "Order"("id") ON DELETE RESTRICT,
  "version" INTEGER NOT NULL DEFAULT 1, "requestKey" TEXT NOT NULL, "issueType" TEXT NOT NULL, "description" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN', "codeId" INTEGER REFERENCES "ProductDigitalCode"("id") ON DELETE RESTRICT,
  "replacementCodeId" INTEGER REFERENCES "ProductDigitalCode"("id") ON DELETE RESTRICT, "resolution" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "resolvedAt" TIMESTAMP(3), "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OrderServiceCase_shape" CHECK ("version">0 AND "issueType" IN ('CODE_INVALID','ACTIVATION','FILE','OTHER') AND "status" IN ('OPEN','IN_PROGRESS','RESOLVED','REJECTED') AND ("status" IN ('RESOLVED','REJECTED'))=("resolvedAt" IS NOT NULL) AND ("replacementCodeId" IS NULL OR ("status"='RESOLVED' AND "codeId" IS NOT NULL AND "replacementCodeId"<>"codeId")))
);
CREATE UNIQUE INDEX "OrderServiceCase_requestKey_key" ON "OrderServiceCase"("requestKey");
CREATE UNIQUE INDEX "OrderServiceCase_replacementCodeId_key" ON "OrderServiceCase"("replacementCodeId");
CREATE INDEX "OrderServiceCase_orderId_status_idx" ON "OrderServiceCase"("orderId","status");

CREATE FUNCTION store_service_charge_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_order "Order"%ROWTYPE; child_order "Order"%ROWTYPE;
BEGIN
  IF TG_OP='UPDATE' AND (ROW(NEW."orderId",NEW."createdById",NEW."title",NEW."description",NEW."amountMinor",NEW."currency",NEW."expiresAt",NEW."createdAt") IS DISTINCT FROM ROW(OLD."orderId",OLD."createdById",OLD."title",OLD."description",OLD."amountMinor",OLD."currency",OLD."expiresAt",OLD."createdAt") OR OLD."status"<>'OFFERED' OR NEW."status"='OFFERED' OR NEW."version"<>OLD."version"+1) THEN RAISE EXCEPTION 'immutable supplementary charge terms or invalid transition'; END IF;
  SELECT * INTO parent_order FROM "Order" WHERE id=NEW."orderId";
  IF parent_order."status"<>'PAID' OR parent_order."userId" IS NULL OR parent_order."currency"<>NEW."currency" THEN RAISE EXCEPTION 'invalid supplementary charge source'; END IF;
  IF NEW."childOrderId" IS NOT NULL THEN
    SELECT * INTO child_order FROM "Order" WHERE id=NEW."childOrderId";
    IF child_order."userId" IS DISTINCT FROM parent_order."userId" OR child_order."totalMinor"<>NEW."amountMinor" OR child_order.currency<>NEW.currency OR child_order."productId" IS NOT NULL OR child_order."planId" IS NOT NULL THEN RAISE EXCEPTION 'invalid supplementary charge child'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER store_service_charge_guard BEFORE INSERT OR UPDATE ON "OrderServiceCharge" FOR EACH ROW EXECUTE FUNCTION store_service_charge_guard();
CREATE FUNCTION store_expert_promise_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW."template",NEW."warrantyDays",NEW."warrantyTerms",NEW."orderId") IS DISTINCT FROM ROW(OLD."template",OLD."warrantyDays",OLD."warrantyTerms",OLD."orderId") THEN RAISE EXCEPTION 'frozen expert promise is immutable'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER store_expert_promise_guard BEFORE UPDATE ON "StoreExpertWork" FOR EACH ROW EXECUTE FUNCTION store_expert_promise_guard();
