-- CreateTable
CREATE TABLE `PartPayment` (
    `id` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `agreedAmount` DECIMAL(12, 2) NOT NULL,
    `startedOn` DATE NOT NULL,
    `nextPaymentOn` DATE NOT NULL,
    `remarks` VARCHAR(500) NULL,
    `status` ENUM('ACTIVE', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `closedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PartPayment_loanId_status_idx`(`loanId`, `status`),
    INDEX `PartPayment_status_nextPaymentOn_idx`(`status`, `nextPaymentOn`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `PartPayment` ADD CONSTRAINT `PartPayment_loanId_fkey` FOREIGN KEY (`loanId`) REFERENCES `Loan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PartPayment` ADD CONSTRAINT `PartPayment_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
