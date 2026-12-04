ALTER TABLE "User" ADD COLUMN "verificationAttempts" INTEGER NOT NULL DEFAULT 0;

-- Existing verification links are replaced by the code flow. Accounts remain intact.
UPDATE "User" SET "verificationHash" = NULL, "verificationExpires" = NULL
WHERE "verified" = false;
