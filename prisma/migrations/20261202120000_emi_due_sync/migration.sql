-- AlterTable
ALTER TABLE `loan` ADD COLUMN `financeId` INTEGER NULL,
    ADD COLUMN `lastSyncedAt` DATETIME(3) NULL,
    ADD COLUMN `vasDue` DECIMAL(12, 2) NULL,
    MODIFY `company` ENUM('AF', 'BLD', 'MF', 'MMPL') NULL,
    MODIFY `branch` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `LoanInstallment` (
    `id` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NOT NULL,
    `installmentNo` INTEGER NOT NULL,
    `dueDate` DATE NOT NULL,
    `emiAmount` DECIMAL(12, 2) NOT NULL,
    `paymentStatus` VARCHAR(191) NOT NULL,
    `paidAmount` DECIMAL(12, 2) NOT NULL,
    `pendingAmount` DECIMAL(12, 2) NOT NULL,
    `paymentDate` DATE NULL,

    INDEX `LoanInstallment_loanId_dueDate_idx`(`loanId`, `dueDate`),
    UNIQUE INDEX `LoanInstallment_loanId_installmentNo_key`(`loanId`, `installmentNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmiSyncRun` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` INTEGER NULL,
    `reportDate` DATE NOT NULL,
    `status` ENUM('RUNNING', 'DONE', 'FAILED') NOT NULL DEFAULT 'RUNNING',
    `triggeredBy` VARCHAR(191) NOT NULL,
    `total` INTEGER NOT NULL DEFAULT 0,
    `created` INTEGER NOT NULL DEFAULT 0,
    `updated` INTEGER NOT NULL DEFAULT 0,
    `failed` INTEGER NOT NULL DEFAULT 0,
    `error` TEXT NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finishedAt` DATETIME(3) NULL,

    INDEX `EmiSyncRun_status_startedAt_idx`(`status`, `startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `Loan_financeId_key` ON `Loan`(`financeId`);

-- AddForeignKey
ALTER TABLE `LoanInstallment` ADD CONSTRAINT `LoanInstallment_loanId_fkey` FOREIGN KEY (`loanId`) REFERENCES `Loan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

