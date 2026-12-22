ALTER TABLE `blindbox_series`
    ADD COLUMN `random_secret_remainder` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `full_set_enabled` BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN `full_set_requires_secret` BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE `blindbox_figures`
    ADD COLUMN `physical_stock` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `random_stock` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `full_set_stock` INTEGER NOT NULL DEFAULT 0;

UPDATE `blindbox_figures`
SET `physical_stock` = `select_stock`;

ALTER TABLE `order_item_full_sets`
    ADD COLUMN `full_set_requires_secret_snapshot` BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE `order_item_full_set_figures`
    ADD COLUMN `quantity` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `inventory_pool` VARCHAR(20) NOT NULL DEFAULT 'SELECT';

CREATE TABLE `blindbox_series_full_set_figures` (
    `series_id` BIGINT NOT NULL,
    `figure_id` BIGINT NOT NULL,
    `required_quantity` INTEGER NOT NULL,

    PRIMARY KEY (`series_id`, `figure_id`),
    INDEX `blindbox_series_full_set_figures_figure_id_idx`(`figure_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_item_random_figures` (
    `random_figure_allocation_id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_item_id` BIGINT NOT NULL,
    `figure_id` BIGINT NOT NULL,
    `position` INTEGER NOT NULL,
    `figure_name_snapshot` VARCHAR(150) NOT NULL,
    `image_url_snapshot` VARCHAR(500) NULL,
    `is_secret_snapshot` BOOLEAN NOT NULL,
    `inventory_pool` VARCHAR(20) NOT NULL DEFAULT 'RANDOM',
    `created_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `order_item_random_figures_order_item_id_position_key`(`order_item_id`, `position`),
    INDEX `order_item_random_figures_figure_id_idx`(`figure_id`),
    PRIMARY KEY (`random_figure_allocation_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `blindbox_series_full_set_figures`
    ADD CONSTRAINT `blindbox_series_full_set_figures_series_id_fkey`
    FOREIGN KEY (`series_id`) REFERENCES `blindbox_series`(`series_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `blindbox_series_full_set_figures`
    ADD CONSTRAINT `blindbox_series_full_set_figures_figure_id_fkey`
    FOREIGN KEY (`figure_id`) REFERENCES `blindbox_figures`(`figure_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `order_item_random_figures`
    ADD CONSTRAINT `order_item_random_figures_order_item_id_fkey`
    FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`order_item_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `order_item_random_figures`
    ADD CONSTRAINT `order_item_random_figures_figure_id_fkey`
    FOREIGN KEY (`figure_id`) REFERENCES `blindbox_figures`(`figure_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `blindbox_series`
    ADD CONSTRAINT `chk_blindbox_series_random_secret_remainder`
    CHECK (`random_secret_remainder` >= 0 AND `random_secret_remainder` < 10000);

ALTER TABLE `blindbox_figures`
    ADD CONSTRAINT `chk_blindbox_figures_inventory_pools`
    CHECK (
        `physical_stock` >= 0
        AND `select_stock` >= 0
        AND `random_stock` >= 0
        AND `full_set_stock` >= 0
        AND `physical_stock` >= `select_stock` + `random_stock` + `full_set_stock`
    );

ALTER TABLE `blindbox_series_full_set_figures`
    ADD CONSTRAINT `chk_blindbox_series_full_set_figures_required_quantity`
    CHECK (`required_quantity` > 0);

ALTER TABLE `order_item_full_set_figures`
    ADD CONSTRAINT `chk_order_item_full_set_figures_quantity`
    CHECK (`quantity` > 0);
ALTER TABLE `order_item_full_set_figures`
    ADD CONSTRAINT `chk_order_item_full_set_figures_inventory_pool`
    CHECK (`inventory_pool` IN ('SELECT', 'FULL_SET'));

ALTER TABLE `order_item_random_figures`
    ADD CONSTRAINT `chk_order_item_random_figures_position`
    CHECK (`position` > 0),
    ADD CONSTRAINT `chk_order_item_random_figures_inventory_pool`
    CHECK (`inventory_pool` = 'RANDOM');
