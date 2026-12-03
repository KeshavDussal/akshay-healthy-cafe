-- AlterEnum (safely map OWNER_ADMIN -> ADMIN and DELIVERY_EXEC -> DELIVERY_EXECUTIVE)
BEGIN;
CREATE TYPE "RoleCode_new" AS ENUM ('CUSTOMER', 'ADMIN', 'KITCHEN_STAFF', 'DELIVERY_EXECUTIVE', 'BUSINESS_MANAGER', 'MARKETING_MANAGER');
ALTER TABLE "Role" ALTER COLUMN "code" TYPE "RoleCode_new" USING (
  CASE "code"::text
    WHEN 'OWNER_ADMIN' THEN 'ADMIN'
    WHEN 'DELIVERY_EXEC' THEN 'DELIVERY_EXECUTIVE'
    ELSE "code"::text
  END::"RoleCode_new"
);
ALTER TYPE "RoleCode" RENAME TO "RoleCode_old";
ALTER TYPE "RoleCode_new" RENAME TO "RoleCode";
DROP TYPE "public"."RoleCode_old";
COMMIT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "RevokedToken" (
    "jti" TEXT NOT NULL,
    "userId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RevokedToken_pkey" PRIMARY KEY ("jti")
);

-- CreateIndex
CREATE INDEX "RevokedToken_expiresAt_idx" ON "RevokedToken"("expiresAt");
