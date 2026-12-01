/*
  Warnings:

  - `updatedAt` gets a temporary default so existing agency rows are backfilled; Prisma sets it on every write.

*/
-- AlterTable
ALTER TABLE `agency` ADD COLUMN `address` TEXT NULL,
    ADD COLUMN `city` VARCHAR(191) NULL,
    ADD COLUMN `contactPerson` VARCHAR(191) NULL,
    ADD COLUMN `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `createdById` VARCHAR(191) NULL,
    ADD COLUMN `email` VARCHAR(191) NULL,
    ADD COLUMN `mobile` VARCHAR(191) NULL,
    ADD COLUMN `state` VARCHAR(191) NULL,
    ADD COLUMN `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

-- CreateIndex
CREATE INDEX `Agency_status_idx` ON `Agency`(`status`);

-- Prisma manages updatedAt itself, so drop the default used only for the backfill.
ALTER TABLE `agency` ALTER COLUMN `updatedAt` DROP DEFAULT;
