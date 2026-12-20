-- AlterTable
ALTER TABLE `review_reports` ADD COLUMN `processed_at` DATETIME(0) NULL,
    ADD COLUMN `processed_by` BIGINT NULL,
    ADD COLUMN `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING';

-- CreateIndex
CREATE INDEX `review_reports_status_created_at_idx` ON `review_reports`(`status`, `created_at`);

-- AddForeignKey
ALTER TABLE `review_reports` ADD CONSTRAINT `review_reports_processed_by_fkey` FOREIGN KEY (`processed_by`) REFERENCES `users`(`user_id`) ON DELETE SET NULL ON UPDATE CASCADE;
