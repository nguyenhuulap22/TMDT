ALTER TABLE `reviews`
    MODIFY `product_id` BIGINT NULL,
    ADD COLUMN `series_id` BIGINT NULL,
    ADD INDEX `reviews_series_id_idx`(`series_id`);

ALTER TABLE `reviews`
    ADD CONSTRAINT `reviews_series_id_fkey`
    FOREIGN KEY (`series_id`) REFERENCES `blindbox_series`(`series_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;
