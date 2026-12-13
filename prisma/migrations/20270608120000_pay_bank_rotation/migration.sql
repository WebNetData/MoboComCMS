-- Non-financial cursor. A removed bank can remain the previous sort position.
CREATE TABLE "PayBankRotation" (
    "gatewayId" INTEGER PRIMARY KEY REFERENCES "Gateway"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "lastSortOrder" INTEGER NOT NULL,
    "lastBankAccountId" INTEGER NOT NULL
);
