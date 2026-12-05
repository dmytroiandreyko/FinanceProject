-- CreateEnum
CREATE TYPE "FinancingKind" AS ENUM ('OWN_FUNDS', 'LOAN', 'GRANT', 'INVESTOR', 'LEASING', 'EQUIPMENT', 'RENT', 'OTHER');

-- CreateEnum
CREATE TYPE "LoanMethod" AS ENUM ('ANNUITY', 'EQUAL_PRINCIPAL', 'BULLET');

-- AlterTable
ALTER TABLE "Operation" ADD COLUMN     "itemId" TEXT;

-- CreateTable
CREATE TABLE "FinancingItem" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" "FinancingKind" NOT NULL,
    "name" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "date" DATE NOT NULL,
    "rate" DECIMAL(7,3),
    "months" INTEGER,
    "graceMonths" INTEGER NOT NULL DEFAULT 0,
    "method" "LoanMethod",
    "upfront" DECIMAL(18,2),
    "share" DECIMAL(5,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancingItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FinancingItem_projectId_idx" ON "FinancingItem"("projectId");

-- CreateIndex
CREATE INDEX "Operation_itemId_idx" ON "Operation"("itemId");

-- AddForeignKey
ALTER TABLE "Operation" ADD CONSTRAINT "Operation_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "FinancingItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancingItem" ADD CONSTRAINT "FinancingItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

