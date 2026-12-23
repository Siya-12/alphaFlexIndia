-- Additive migration only: no existing tables or data are deleted.
ALTER TABLE `product`
  ADD COLUMN `brand` ENUM('MEESHO', 'VALMO', 'PLAIN_POLY') NULL,
  ADD COLUMN `deletedAt` DATETIME(3) NULL;

ALTER TABLE `productvariant`
  ADD COLUMN `isOutOfStock` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `deletedAt` DATETIME(3) NULL;

CREATE INDEX `Product_brand_idx` ON `product`(`brand`);
CREATE INDEX `Product_deletedAt_idx` ON `product`(`deletedAt`);
CREATE INDEX `ProductVariant_deletedAt_idx` ON `productvariant`(`deletedAt`);

-- Backfill existing seeded products into their brands (Meesho & Valmo first so 'poly' in Meesho slug doesn't misclassify)
UPDATE `product`
SET `brand` = 'MEESHO'
WHERE `brand` IS NULL AND (`slug` LIKE '%meesho%' OR LOWER(`name`) LIKE '%meesho%');

UPDATE `product`
SET `brand` = 'VALMO'
WHERE `brand` IS NULL AND (`slug` LIKE '%valmo%' OR LOWER(`name`) LIKE '%valmo%');

UPDATE `product`
SET `brand` = 'PLAIN_POLY'
WHERE `brand` IS NULL AND (`slug` LIKE '%plain%' OR `slug` LIKE '%poly%' OR LOWER(`name`) LIKE '%plain poly%');
