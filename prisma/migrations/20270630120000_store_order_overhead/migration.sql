CREATE TABLE "StoreOrderOverhead" (
    "orderId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "packagingMinor" BIGINT NOT NULL,
    "handlingMinor" BIGINT NOT NULL,
    "otherMinor" BIGINT NOT NULL,
    "note" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoreOrderOverhead_pkey" PRIMARY KEY ("orderId", "version"),
    CONSTRAINT "StoreOrderOverhead_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StoreOrderOverhead_values_check" CHECK (
        "version" > 0 AND "currency" ~ '^[A-Z0-9]{3,12}$'
        AND "packagingMinor" BETWEEN 0 AND 999999999999999
        AND "handlingMinor" BETWEEN 0 AND 999999999999999
        AND "otherMinor" BETWEEN 0 AND 999999999999999
        AND char_length(btrim("note")) BETWEEN 1 AND 240
    )
);
