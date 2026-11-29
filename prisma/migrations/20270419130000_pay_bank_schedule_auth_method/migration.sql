ALTER TABLE "PayBankReplacementSchedule" ADD COLUMN "authMethod" TEXT
  CHECK ("authMethod" IN ('password','sms','email','telegram','google'));
