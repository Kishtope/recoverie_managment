-- AlterTable
ALTER TABLE `customer` ADD COLUMN `email` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `disposition` ADD COLUMN `voiceNote` VARCHAR(500) NULL,
    ADD COLUMN `voiceSource` ENUM('CUSTOMER', 'RETAILER') NULL;

-- AlterTable
ALTER TABLE `loan` ADD COLUMN `lastVoiceAt` DATETIME(3) NULL,
    ADD COLUMN `lastVoiceNote` VARCHAR(500) NULL,
    ADD COLUMN `lastVoiceSource` ENUM('CUSTOMER', 'RETAILER') NULL;

-- AlterTable
ALTER TABLE `notification` MODIFY `type` ENUM('FOLLOW_UP_DUE', 'PTP_DUE', 'ESCALATION', 'REASSIGNED', 'SETTLEMENT_APPROVED', 'SETTLEMENT_REJECTED', 'SETTLEMENT_EXPIRING', 'SETTLEMENT_COMPLETED') NOT NULL;

-- CreateTable
CREATE TABLE `PtpInstalment` (
    `id` VARCHAR(191) NOT NULL,
    `dispositionId` VARCHAR(191) NOT NULL,
    `dueOn` DATE NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `PtpInstalment_dispositionId_idx`(`dispositionId`),
    INDEX `PtpInstalment_dueOn_idx`(`dueOn`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MessageTemplate` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `body` VARCHAR(1000) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MessageTemplate_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MessageLog` (
    `id` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NOT NULL,
    `templateId` VARCHAR(191) NULL,
    `agentId` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(191) NOT NULL DEFAULT 'WHATSAPP',
    `text` VARCHAR(1500) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MessageLog_loanId_createdAt_idx`(`loanId`, `createdAt`),
    INDEX `MessageLog_agentId_createdAt_idx`(`agentId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Settlement` (
    `id` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NOT NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `requestedAmount` DECIMAL(12, 2) NOT NULL,
    `waiverAmount` DECIMAL(12, 2) NOT NULL,
    `remarks` TEXT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'COMPLETED') NOT NULL DEFAULT 'PENDING',
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decisionNote` TEXT NULL,
    `recoveredAmount` DECIMAL(12, 2) NULL,
    `completedAt` DATE NULL,
    `validTill` DATE NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Settlement_loanId_status_idx`(`loanId`, `status`),
    INDEX `Settlement_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `Settlement_status_validTill_idx`(`status`, `validTill`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Loan_status_lastVoiceSource_lastVoiceAt_idx` ON `Loan`(`status`, `lastVoiceSource`, `lastVoiceAt`);

-- AddForeignKey
ALTER TABLE `PtpInstalment` ADD CONSTRAINT `PtpInstalment_dispositionId_fkey` FOREIGN KEY (`dispositionId`) REFERENCES `Disposition`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MessageLog` ADD CONSTRAINT `MessageLog_loanId_fkey` FOREIGN KEY (`loanId`) REFERENCES `Loan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MessageLog` ADD CONSTRAINT `MessageLog_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `MessageTemplate`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Settlement` ADD CONSTRAINT `Settlement_loanId_fkey` FOREIGN KEY (`loanId`) REFERENCES `Loan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
