-- AlterTable
ALTER TABLE `notification` MODIFY `type` ENUM('FOLLOW_UP_DUE', 'PTP_DUE', 'ESCALATION', 'REASSIGNED', 'SETTLEMENT_APPROVED', 'SETTLEMENT_REJECTED', 'SETTLEMENT_EXPIRING', 'SETTLEMENT_COMPLETED', 'FIELD_VISIT_ASSIGNED') NOT NULL;

-- AlterTable
ALTER TABLE `user` MODIFY `role` ENUM('ADMIN', 'MANAGER', 'AGENCY_OWNER', 'AGENT', 'CALLER', 'FIELD_AGENT') NOT NULL DEFAULT 'AGENT';

-- CreateTable
CREATE TABLE `FieldVisit` (
    `id` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NOT NULL,
    `activeLoanId` VARCHAR(191) NULL,
    `fieldAgentId` VARCHAR(191) NULL,
    `source` ENUM('NOT_REACHABLE_3X', 'MANUAL') NOT NULL,
    `status` ENUM('OPEN', 'ASSIGNED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `dueOn` DATE NOT NULL,
    `assignedAt` DATETIME(3) NULL,
    `checkInAt` DATETIME(3) NULL,
    `lat` DECIMAL(9, 6) NULL,
    `lng` DECIMAL(9, 6) NULL,
    `outcome` ENUM('PAID', 'PART_PAID', 'PTP', 'CUSTOMER_NOT_FOUND', 'ADDRESS_WRONG', 'REFUSED_DISPUTE') NULL,
    `visitedAt` DATETIME(3) NULL,
    `ptpDate` DATE NULL,
    `ptpAmount` DECIMAL(12, 2) NULL,
    `collectedAmount` DECIMAL(12, 2) NULL,
    `paymentMode` VARCHAR(20) NULL,
    `paymentId` VARCHAR(191) NULL,
    `photoKey` VARCHAR(191) NULL,
    `remarks` TEXT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `FieldVisit_activeLoanId_key`(`activeLoanId`),
    UNIQUE INDEX `FieldVisit_paymentId_key`(`paymentId`),
    INDEX `FieldVisit_fieldAgentId_status_dueOn_idx`(`fieldAgentId`, `status`, `dueOn`),
    INDEX `FieldVisit_loanId_idx`(`loanId`),
    INDEX `FieldVisit_status_dueOn_idx`(`status`, `dueOn`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `FieldVisit` ADD CONSTRAINT `FieldVisit_loanId_fkey` FOREIGN KEY (`loanId`) REFERENCES `Loan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FieldVisit` ADD CONSTRAINT `FieldVisit_fieldAgentId_fkey` FOREIGN KEY (`fieldAgentId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FieldVisit` ADD CONSTRAINT `FieldVisit_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `Payment`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
