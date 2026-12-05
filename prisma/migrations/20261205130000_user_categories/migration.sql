-- Власні категорії користувачів
DROP INDEX "Category_name_type_key";

ALTER TABLE "Category" ADD COLUMN "ownerId" TEXT;

CREATE UNIQUE INDEX "Category_name_type_ownerId_key" ON "Category"("name", "type", "ownerId");

CREATE INDEX "Category_ownerId_idx" ON "Category"("ownerId");

ALTER TABLE "Category" ADD CONSTRAINT "Category_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
