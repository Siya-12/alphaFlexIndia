-- CreateTable (additive only; no existing tables or data are modified)
CREATE TABLE `emailotp` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `otpHash` VARCHAR(191) NOT NULL,
    `purpose` ENUM('SIGNUP', 'SET_PASSWORD') NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `maxAttempts` INTEGER NOT NULL DEFAULT 5,
    `expiresAt` DATETIME(3) NOT NULL,
    `lastSentAt` DATETIME(3) NOT NULL,
    `verifiedAt` DATETIME(3) NULL,
    `verificationTokenHash` VARCHAR(128) NULL,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `EmailOtp_email_idx`(`email`),
    INDEX `EmailOtp_expiresAt_idx`(`expiresAt`),
    INDEX `EmailOtp_verificationTokenHash_idx`(`verificationTokenHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
