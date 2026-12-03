-- The legacy delivery editor wrote starts to AuditLog rather than OrderEvent.
-- Preserve that evidence even if the current delivery was reset to PENDING.
DO $$
DECLARE item RECORD; recorded_status TEXT;
BEGIN
 FOR item IN
  SELECT d."orderId", a."metadata", a."createdAt"
  FROM "AuditLog" a JOIN "ProductDelivery" d ON d."id"::text=a."targetId"
  JOIN "Order" o ON o."id"=d."orderId"
  WHERE a."action"='product_delivery.update' AND a."targetType"='ProductDelivery'
    AND o."storeWorkStartedAt" IS NULL
  ORDER BY a."createdAt" ASC
 LOOP
  BEGIN
   recorded_status := item."metadata"::jsonb->>'status';
  EXCEPTION WHEN invalid_text_representation THEN
   recorded_status := 'UNKNOWN';
  END;
  -- Unknown/truncated legacy audit does not establish that work never started.
  IF recorded_status IS NULL OR recorded_status NOT IN ('PENDING') THEN
   UPDATE "Order" SET "storeWorkStartedAt"=item."createdAt"
   WHERE "id"=item."orderId" AND "storeWorkStartedAt" IS NULL;
  END IF;
 END LOOP;
END $$;
