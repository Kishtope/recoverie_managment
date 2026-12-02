-- Remove settlement notifications first so the enum can shrink.
DELETE FROM `notification` WHERE `type` IN ('SETTLEMENT_APPROVED', 'SETTLEMENT_REJECTED', 'SETTLEMENT_EXPIRING', 'SETTLEMENT_COMPLETED');

-- AlterTable
ALTER TABLE `notification` MODIFY `type` ENUM('FOLLOW_UP_DUE', 'PTP_DUE', 'ESCALATION', 'REASSIGNED') NOT NULL;

-- DropForeignKey
ALTER TABLE `Settlement` DROP FOREIGN KEY `Settlement_loanId_fkey`;

-- DropTable
DROP TABLE `Settlement`;

-- The Admin's settlement settings are no longer used.
DELETE FROM `AppSetting` WHERE `key` LIKE 'settlement.%';
