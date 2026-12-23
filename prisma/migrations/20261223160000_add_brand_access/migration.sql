-- Additive migration only: no existing tables or data are modified.
CREATE TABLE `brandaccess` (
    `id` VARCHAR(191) NOT NULL,
    `brand` ENUM('MEESHO', 'VALMO', 'PLAIN_POLY') NOT NULL,
    `externalUserId` VARCHAR(191) NULL,
    `email` VARCHAR(191) NOT NULL,
    `contact` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BrandAccess_brand_email_key`(`brand`, `email`),
    INDEX `BrandAccess_brand_idx`(`brand`),
    INDEX `BrandAccess_email_idx`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
