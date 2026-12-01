-- AlterTable
ALTER TABLE `agency` ADD COLUMN `agreementEnd` DATE NULL,
    ADD COLUMN `agreementStart` DATE NULL,
    ADD COLUMN `maxActiveCases` INTEGER NULL;

-- CreateTable
CREATE TABLE `AgencyAccess` (
    `id` VARCHAR(191) NOT NULL,
    `agencyId` VARCHAR(191) NOT NULL,
    `company` ENUM('AF', 'BLD', 'MF', 'MMPL') NOT NULL,
    `branch` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `AgencyAccess_agencyId_company_branch_key`(`agencyId`, `company`, `branch`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AgencyCommissionRule` (
    `id` VARCHAR(191) NOT NULL,
    `agencyId` VARCHAR(191) NOT NULL,
    `dpdBucket` VARCHAR(191) NOT NULL,
    `percentage` DECIMAL(5, 2) NOT NULL,
    `effectiveFrom` DATE NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AgencyCommissionRule_agencyId_effectiveFrom_idx`(`agencyId`, `effectiveFrom`),
    UNIQUE INDEX `AgencyCommissionRule_agencyId_dpdBucket_effectiveFrom_key`(`agencyId`, `dpdBucket`, `effectiveFrom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AgencyPayout` (
    `id` VARCHAR(191) NOT NULL,
    `agencyId` VARCHAR(191) NOT NULL,
    `month` VARCHAR(191) NOT NULL,
    `grossCollected` DECIMAL(12, 2) NOT NULL,
    `commission` DECIMAL(12, 2) NOT NULL,
    `adjustments` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `adjustmentNote` TEXT NULL,
    `status` ENUM('DRAFT', 'APPROVED', 'PAID') NOT NULL DEFAULT 'DRAFT',
    `approvedById` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `AgencyPayout_status_month_idx`(`status`, `month`),
    UNIQUE INDEX `AgencyPayout_agencyId_month_key`(`agencyId`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AgencyComplaint` (
    `id` VARCHAR(191) NOT NULL,
    `agencyId` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NULL,
    `description` TEXT NOT NULL,
    `status` ENUM('OPEN', 'RESOLVED') NOT NULL DEFAULT 'OPEN',
    `raisedById` VARCHAR(191) NOT NULL,
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `resolutionNote` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AgencyComplaint_agencyId_status_idx`(`agencyId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AgencyAccess` ADD CONSTRAINT `AgencyAccess_agencyId_fkey` FOREIGN KEY (`agencyId`) REFERENCES `Agency`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AgencyCommissionRule` ADD CONSTRAINT `AgencyCommissionRule_agencyId_fkey` FOREIGN KEY (`agencyId`) REFERENCES `Agency`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AgencyPayout` ADD CONSTRAINT `AgencyPayout_agencyId_fkey` FOREIGN KEY (`agencyId`) REFERENCES `Agency`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AgencyComplaint` ADD CONSTRAINT `AgencyComplaint_agencyId_fkey` FOREIGN KEY (`agencyId`) REFERENCES `Agency`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
