-- CreateEnum
CREATE TYPE "ProjectStage" AS ENUM ('PLANNING', 'ACTIVE');

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "launchedAt" TIMESTAMP(3),
ADD COLUMN     "stage" "ProjectStage" NOT NULL DEFAULT 'PLANNING';
