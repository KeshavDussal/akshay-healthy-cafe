-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('INGREDIENTS', 'PACKAGING', 'PREPARATION', 'DELIVERY', 'MARKETING', 'UTILITIES_RENT', 'OTHER');

-- CreateTable
CREATE TABLE "BusinessExpense" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "amount" INTEGER NOT NULL,
    "expenseDate" TEXT NOT NULL,
    "description" TEXT,
    "vendorName" TEXT,
    "paymentMethod" TEXT,
    "receiptUrl" TEXT,
    "receiptReference" TEXT,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductCostProfile" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "ingredientCost" INTEGER NOT NULL DEFAULT 0,
    "packagingCost" INTEGER NOT NULL DEFAULT 0,
    "preparationCost" INTEGER NOT NULL DEFAULT 0,
    "deliveryAllocation" INTEGER NOT NULL DEFAULT 0,
    "otherCost" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductCostProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BusinessExpense_expenseDate_idx" ON "BusinessExpense"("expenseDate");

-- CreateIndex
CREATE INDEX "BusinessExpense_category_expenseDate_idx" ON "BusinessExpense"("category", "expenseDate");

-- CreateIndex
CREATE UNIQUE INDEX "ProductCostProfile_productId_key" ON "ProductCostProfile"("productId");

-- AddForeignKey
ALTER TABLE "ProductCostProfile" ADD CONSTRAINT "ProductCostProfile_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
