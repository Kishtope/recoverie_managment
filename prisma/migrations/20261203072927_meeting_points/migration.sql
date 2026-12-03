-- AlterTable
ALTER TABLE `loan` ADD COLUMN `productId` VARCHAR(191) NULL,
    ADD COLUMN `rateCorrectedAt` DATETIME(3) NULL,
    ADD COLUMN `secondaryAgentId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `messagetemplate` ADD COLUMN `adminOnly` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `description` VARCHAR(300) NULL,
    ADD COLUMN `tags` JSON NULL;

-- AlterTable
ALTER TABLE `user` ADD COLUMN `dpdBuckets` JSON NULL;

-- CreateTable
CREATE TABLE `Product` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(10) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `value` DECIMAL(12, 2) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Product_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LoanCorrection` (
    `id` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NOT NULL,
    `field` VARCHAR(20) NOT NULL,
    `fromValue` DECIMAL(12, 2) NULL,
    `toValue` DECIMAL(12, 2) NOT NULL,
    `reason` VARCHAR(300) NOT NULL,
    `byId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LoanCorrection_loanId_createdAt_idx`(`loanId`, `createdAt`),
    INDEX `LoanCorrection_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LoanDocument` (
    `id` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NOT NULL,
    `fileName` VARCHAR(200) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `storageKey` VARCHAR(200) NOT NULL,
    `uploadedById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LoanDocument_loanId_createdAt_idx`(`loanId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Broadcast` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `templateId` VARCHAR(191) NULL,
    `body` VARCHAR(1000) NOT NULL,
    `channel` VARCHAR(10) NOT NULL DEFAULT 'WHATSAPP',
    `status` ENUM('DRAFT', 'SENDING', 'DONE', 'FAILED') NOT NULL DEFAULT 'DRAFT',
    `filters` JSON NULL,
    `total` INTEGER NOT NULL DEFAULT 0,
    `sent` INTEGER NOT NULL DEFAULT 0,
    `failed` INTEGER NOT NULL DEFAULT 0,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `sentAt` DATETIME(3) NULL,

    INDEX `Broadcast_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BroadcastRecipient` (
    `id` VARCHAR(191) NOT NULL,
    `broadcastId` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NULL,
    `customerName` VARCHAR(120) NULL,
    `mobile` VARCHAR(15) NOT NULL,
    `text` VARCHAR(1500) NOT NULL,
    `status` ENUM('PENDING', 'SENT', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
    `error` VARCHAR(200) NULL,
    `sentAt` DATETIME(3) NULL,

    INDEX `BroadcastRecipient_broadcastId_status_idx`(`broadcastId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Loan_productId_idx` ON `Loan`(`productId`);

-- CreateIndex
CREATE INDEX `Loan_secondaryAgentId_idx` ON `Loan`(`secondaryAgentId`);

-- AddForeignKey
ALTER TABLE `Loan` ADD CONSTRAINT `Loan_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Loan` ADD CONSTRAINT `Loan_secondaryAgentId_fkey` FOREIGN KEY (`secondaryAgentId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LoanCorrection` ADD CONSTRAINT `LoanCorrection_loanId_fkey` FOREIGN KEY (`loanId`) REFERENCES `Loan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LoanDocument` ADD CONSTRAINT `LoanDocument_loanId_fkey` FOREIGN KEY (`loanId`) REFERENCES `Loan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Broadcast` ADD CONSTRAINT `Broadcast_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `MessageTemplate`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BroadcastRecipient` ADD CONSTRAINT `BroadcastRecipient_broadcastId_fkey` FOREIGN KEY (`broadcastId`) REFERENCES `Broadcast`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
