-- Англійські назви категорій
ALTER TABLE "Category" ADD COLUMN "nameEn" TEXT NOT NULL DEFAULT '';

-- Переклади для стандартних категорій (з prisma/seed.ts)
UPDATE "Category" SET "nameEn" = 'Sales revenue'            WHERE "name" = 'Виручка від продажу'    AND "type" = 'INCOME';
UPDATE "Category" SET "nameEn" = 'Services'                 WHERE "name" = 'Послуги'                AND "type" = 'INCOME';
UPDATE "Category" SET "nameEn" = 'Subscriptions'            WHERE "name" = 'Підписки'               AND "type" = 'INCOME';
UPDATE "Category" SET "nameEn" = 'Other income'             WHERE "name" = 'Інші доходи'            AND "type" = 'INCOME';
UPDATE "Category" SET "nameEn" = 'Salaries'                 WHERE "name" = 'Заробітна плата'        AND "type" = 'EXPENSE';
UPDATE "Category" SET "nameEn" = 'Rent'                     WHERE "name" = 'Оренда'                 AND "type" = 'EXPENSE';
UPDATE "Category" SET "nameEn" = 'Marketing'                WHERE "name" = 'Маркетинг'              AND "type" = 'EXPENSE';
UPDATE "Category" SET "nameEn" = 'Raw materials & supplies' WHERE "name" = 'Сировина та матеріали'  AND "type" = 'EXPENSE';
UPDATE "Category" SET "nameEn" = 'Utilities'                WHERE "name" = 'Комунальні послуги'     AND "type" = 'EXPENSE';
UPDATE "Category" SET "nameEn" = 'Taxes'                    WHERE "name" = 'Податки'                AND "type" = 'EXPENSE';
UPDATE "Category" SET "nameEn" = 'Other expenses'           WHERE "name" = 'Інші витрати'           AND "type" = 'EXPENSE';
UPDATE "Category" SET "nameEn" = 'Equipment'                WHERE "name" = 'Обладнання'             AND "type" = 'INVESTMENT';
UPDATE "Category" SET "nameEn" = 'Premises renovation'      WHERE "name" = 'Ремонт приміщення'      AND "type" = 'INVESTMENT';
UPDATE "Category" SET "nameEn" = 'Software'                 WHERE "name" = 'Програмне забезпечення' AND "type" = 'INVESTMENT';
