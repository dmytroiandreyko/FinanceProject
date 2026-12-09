-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "indexOps" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "inflationRate" DECIMAL(6,3);
