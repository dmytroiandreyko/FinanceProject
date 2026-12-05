ALTER TABLE "Operation" ADD COLUMN "seriesId" TEXT;

CREATE INDEX "Operation_seriesId_idx" ON "Operation"("seriesId");
