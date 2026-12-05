-- AlterTable
ALTER TABLE `User` ADD COLUMN `deepcallAgentId` INTEGER NULL;

-- AlterTable
ALTER TABLE `Call` ADD COLUMN `callerId` VARCHAR(191) NULL,
    MODIFY `provider` ENUM('MOCK', 'SARV', 'DEEPCALL') NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `User_deepcallAgentId_key` ON `User`(`deepcallAgentId`);
