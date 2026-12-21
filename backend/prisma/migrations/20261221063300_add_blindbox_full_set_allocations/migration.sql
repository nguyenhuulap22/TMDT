CREATE TABLE `order_item_full_sets` (
    `order_item_full_set_id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_item_id` BIGINT NOT NULL,
    `set_number` INTEGER NOT NULL,
    `secret_rate_snapshot` DECIMAL(5, 2) NOT NULL,
    `contains_secret` BOOLEAN NOT NULL,
    `created_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `order_item_full_sets_order_item_id_set_number_key`(`order_item_id`, `set_number`),
    PRIMARY KEY (`order_item_full_set_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_item_full_set_figures` (
    `order_item_full_set_figure_id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_item_full_set_id` BIGINT NOT NULL,
    `figure_id` BIGINT NOT NULL,
    `position` INTEGER NOT NULL,
    `figure_name_snapshot` VARCHAR(150) NOT NULL,
    `image_url_snapshot` VARCHAR(500) NULL,
    `is_secret_snapshot` BOOLEAN NOT NULL,
    `created_at` DATETIME(0) NOT NULL,

    INDEX `order_item_full_set_figures_figure_id_idx`(`figure_id`),
    UNIQUE INDEX `order_item_full_set_figures_set_id_position_key`(`order_item_full_set_id`, `position`),
    UNIQUE INDEX `order_item_full_set_figures_set_id_figure_id_key`(`order_item_full_set_id`, `figure_id`),
    PRIMARY KEY (`order_item_full_set_figure_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `order_item_full_sets`
    ADD CONSTRAINT `order_item_full_sets_order_item_id_fkey`
    FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`order_item_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `order_item_full_set_figures`
    ADD CONSTRAINT `order_item_full_set_figures_full_set_id_fkey`
    FOREIGN KEY (`order_item_full_set_id`) REFERENCES `order_item_full_sets`(`order_item_full_set_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `order_item_full_set_figures`
    ADD CONSTRAINT `order_item_full_set_figures_figure_id_fkey`
    FOREIGN KEY (`figure_id`) REFERENCES `blindbox_figures`(`figure_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `order_item_full_sets`
    ADD CONSTRAINT `chk_order_item_full_sets_set_number_positive`
    CHECK (`set_number` >= 1);

ALTER TABLE `order_item_full_sets`
    ADD CONSTRAINT `chk_order_item_full_sets_secret_rate_valid`
    CHECK (`secret_rate_snapshot` >= 0 AND `secret_rate_snapshot` <= 100);

ALTER TABLE `order_item_full_set_figures`
    ADD CONSTRAINT `chk_order_item_full_set_figures_position_valid`
    CHECK (`position` BETWEEN 1 AND 6);
