-- CreateEnum
CREATE TYPE "TaxRegime" AS ENUM ('NONE', 'FOP1', 'FOP2', 'FOP3', 'FOP3_VAT', 'FOP_GENERAL', 'COMPANY');

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "payrollInOps" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "taxRegime" "TaxRegime" NOT NULL DEFAULT 'NONE';

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "salary" DECIMAL(18,2) NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Employee_projectId_idx" ON "Employee"("projectId");

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
