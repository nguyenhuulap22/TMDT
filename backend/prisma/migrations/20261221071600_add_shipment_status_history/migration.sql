CREATE TABLE `shipment_status_history` (
    `history_id` BIGINT NOT NULL AUTO_INCREMENT,
    `shipment_id` BIGINT NOT NULL,
    `old_status` VARCHAR(30) NULL,
    `new_status` VARCHAR(30) NOT NULL,
    `note` TEXT NULL,
    `changed_by` BIGINT NULL,
    `created_at` DATETIME(0) NOT NULL,

    INDEX `shipment_status_history_shipment_id_created_at_idx`(`shipment_id`, `created_at`),
    PRIMARY KEY (`history_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `shipment_status_history`
    ADD CONSTRAINT `shipment_status_history_shipment_id_fkey`
    FOREIGN KEY (`shipment_id`) REFERENCES `shipments`(`shipment_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `shipment_status_history`
    ADD CONSTRAINT `shipment_status_history_changed_by_fkey`
    FOREIGN KEY (`changed_by`) REFERENCES `users`(`user_id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
