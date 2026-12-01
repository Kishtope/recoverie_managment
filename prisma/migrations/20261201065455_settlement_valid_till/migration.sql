-- AlterTable
ALTER TABLE `settlement` ADD COLUMN `validTill` DATE NULL,
    MODIFY `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'COMPLETED') NOT NULL DEFAULT 'PENDING';

-- CreateIndex
CREATE INDEX `Settlement_status_validTill_idx` ON `Settlement`(`status`, `validTill`);
