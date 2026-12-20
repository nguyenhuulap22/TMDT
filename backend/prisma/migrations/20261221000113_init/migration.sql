-- CreateTable
CREATE TABLE `users` (
    `user_id` BIGINT NOT NULL AUTO_INCREMENT,
    `full_name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(150) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `phone` VARCHAR(15) NULL,
    `avatar_url` VARCHAR(500) NULL,
    `role` VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER',
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `email_verified_at` DATETIME(0) NULL,
    `last_login_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `addresses` (
    `address_id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `recipient_name` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(15) NOT NULL,
    `province` VARCHAR(100) NOT NULL,
    `district` VARCHAR(100) NULL,
    `ward` VARCHAR(100) NOT NULL,
    `street_address` VARCHAR(255) NOT NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`address_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `carts` (
    `cart_id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `carts_user_id_key`(`user_id`),
    PRIMARY KEY (`cart_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_favorites` (
    `user_id` BIGINT NOT NULL,
    `product_id` BIGINT NOT NULL,
    `created_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`user_id`, `product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categories` (
    `category_id` BIGINT NOT NULL AUTO_INCREMENT,
    `parent_category_id` BIGINT NULL,
    `category_name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `image_url` VARCHAR(500) NULL,
    `display_order` INTEGER NOT NULL DEFAULT 0,
    `is_system` BOOLEAN NOT NULL DEFAULT false,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `categories_slug_key`(`slug`),
    PRIMARY KEY (`category_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products` (
    `product_id` BIGINT NOT NULL AUTO_INCREMENT,
    `category_id` BIGINT NOT NULL,
    `product_code` VARCHAR(50) NOT NULL,
    `product_name` VARCHAR(150) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `description` TEXT NULL,
    `price` DECIMAL(12, 2) NOT NULL,
    `is_customizable` BOOLEAN NOT NULL DEFAULT false,
    `is_hidden` BOOLEAN NOT NULL DEFAULT false,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `products_product_code_key`(`product_code`),
    UNIQUE INDEX `products_slug_key`(`slug`),
    PRIMARY KEY (`product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_images` (
    `image_id` BIGINT NOT NULL AUTO_INCREMENT,
    `product_id` BIGINT NOT NULL,
    `image_url` VARCHAR(500) NOT NULL,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `display_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`image_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_variants` (
    `variant_id` BIGINT NOT NULL AUTO_INCREMENT,
    `product_id` BIGINT NOT NULL,
    `sku` VARCHAR(80) NOT NULL,
    `variant_name` VARCHAR(100) NOT NULL,
    `color_name` VARCHAR(50) NULL,
    `color_hex` VARCHAR(10) NULL,
    `price` DECIMAL(12, 2) NULL,
    `stock_quantity` INTEGER NOT NULL DEFAULT 0,
    `image_url` VARCHAR(500) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `product_variants_sku_key`(`sku`),
    UNIQUE INDEX `product_variants_product_id_variant_name_key`(`product_id`, `variant_name`),
    PRIMARY KEY (`variant_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_mascot_accessories` (
    `product_id` BIGINT NOT NULL,
    `studio_image_url` VARCHAR(500) NOT NULL,
    `default_position_x` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `default_position_y` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `default_scale` DECIMAL(8, 2) NOT NULL DEFAULT 1,
    `default_rotation` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `default_layer_order` INTEGER NOT NULL DEFAULT 100,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mascot_components` (
    `component_id` BIGINT NOT NULL AUTO_INCREMENT,
    `component_code` VARCHAR(50) NOT NULL,
    `component_type` VARCHAR(20) NOT NULL,
    `component_name` VARCHAR(100) NOT NULL,
    `description` TEXT NULL,
    `image_url` VARCHAR(500) NOT NULL,
    `thumbnail_url` VARCHAR(500) NULL,
    `recolor_mask_url` VARCHAR(500) NULL,
    `supports_recolor` BOOLEAN NOT NULL DEFAULT false,
    `default_color` VARCHAR(10) NULL,
    `additional_price` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `layer_order` INTEGER NOT NULL DEFAULT 0,
    `display_order` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `mascot_components_component_code_key`(`component_code`),
    PRIMARY KEY (`component_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mascot_templates` (
    `template_id` BIGINT NOT NULL AUTO_INCREMENT,
    `template_code` VARCHAR(50) NOT NULL,
    `template_name` VARCHAR(100) NOT NULL,
    `description` TEXT NULL,
    `preview_image_url` VARCHAR(500) NULL,
    `renderer_type` VARCHAR(20) NOT NULL DEFAULT 'SVG',
    `canvas_width` INTEGER NOT NULL DEFAULT 500,
    `canvas_height` INTEGER NOT NULL DEFAULT 500,
    `version` INTEGER NOT NULL DEFAULT 1,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `display_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `mascot_templates_template_code_key`(`template_code`),
    PRIMARY KEY (`template_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mascot_template_components` (
    `template_component_id` BIGINT NOT NULL AUTO_INCREMENT,
    `template_id` BIGINT NOT NULL,
    `component_id` BIGINT NOT NULL,
    `is_required` BOOLEAN NOT NULL DEFAULT false,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `position_x` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `position_y` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `scale` DECIMAL(8, 2) NOT NULL DEFAULT 1,
    `rotation` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `layer_order` INTEGER NOT NULL DEFAULT 0,
    `display_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `mascot_template_components_template_id_component_id_key`(`template_id`, `component_id`),
    UNIQUE INDEX `mascot_template_components_template_component_id_component_i_key`(`template_component_id`, `component_id`),
    PRIMARY KEY (`template_component_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mascot_sizes` (
    `size_id` BIGINT NOT NULL AUTO_INCREMENT,
    `size_name` VARCHAR(50) NOT NULL,
    `size_cm` INTEGER NOT NULL,
    `base_price` DECIMAL(12, 2) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `display_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `mascot_sizes_size_cm_key`(`size_cm`),
    PRIMARY KEY (`size_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mascot_designs` (
    `design_id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `template_id` BIGINT NOT NULL,
    `size_id` BIGINT NOT NULL,
    `template_name_snapshot` VARCHAR(100) NOT NULL,
    `template_version_snapshot` INTEGER NOT NULL,
    `design_name` VARCHAR(100) NOT NULL,
    `dominant_color` VARCHAR(10) NULL,
    `preview_image_url` VARCHAR(500) NULL,
    `size_cm_snapshot` INTEGER NOT NULL,
    `base_price` DECIMAL(12, 2) NOT NULL,
    `components_price` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `accessories_price` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `total_price` DECIMAL(12, 2) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`design_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mascot_design_components` (
    `design_component_id` BIGINT NOT NULL AUTO_INCREMENT,
    `design_id` BIGINT NOT NULL,
    `template_component_id` BIGINT NOT NULL,
    `component_id` BIGINT NOT NULL,
    `component_type` VARCHAR(20) NOT NULL,
    `component_name_snapshot` VARCHAR(100) NOT NULL,
    `image_url_snapshot` VARCHAR(500) NULL,
    `selected_color` VARCHAR(10) NULL,
    `position_x` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `position_y` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `scale` DECIMAL(8, 2) NOT NULL DEFAULT 1,
    `rotation` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `layer_order` INTEGER NOT NULL DEFAULT 0,
    `price_snapshot` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `mascot_design_components_design_id_component_type_key`(`design_id`, `component_type`),
    PRIMARY KEY (`design_component_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mascot_design_items` (
    `design_item_id` BIGINT NOT NULL AUTO_INCREMENT,
    `design_id` BIGINT NOT NULL,
    `variant_id` BIGINT NOT NULL,
    `item_name_snapshot` VARCHAR(150) NOT NULL,
    `image_url_snapshot` VARCHAR(500) NULL,
    `position_x` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `position_y` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `scale` DECIMAL(8, 2) NOT NULL DEFAULT 1,
    `rotation` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `layer_order` INTEGER NOT NULL DEFAULT 0,
    `selected_color` VARCHAR(10) NULL,
    `quantity` INTEGER NOT NULL DEFAULT 1,
    `unit_price` DECIMAL(12, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`design_item_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `blindbox_series` (
    `series_id` BIGINT NOT NULL AUTO_INCREMENT,
    `category_id` BIGINT NULL,
    `series_name` VARCHAR(150) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `subtitle` VARCHAR(255) NULL,
    `description` TEXT NULL,
    `box_image_url` VARCHAR(500) NULL,
    `random_price` DECIMAL(12, 2) NOT NULL,
    `full_set_price` DECIMAL(12, 2) NOT NULL,
    `random_stock` INTEGER NOT NULL DEFAULT 0,
    `full_set_stock` INTEGER NOT NULL DEFAULT 0,
    `secret_rate` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `blindbox_series_slug_key`(`slug`),
    PRIMARY KEY (`series_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `blindbox_figures` (
    `figure_id` BIGINT NOT NULL AUTO_INCREMENT,
    `series_id` BIGINT NOT NULL,
    `figure_name` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `image_url` VARCHAR(500) NULL,
    `is_secret` BOOLEAN NOT NULL DEFAULT false,
    `select_price` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `select_stock` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `display_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `blindbox_figures_series_id_figure_name_key`(`series_id`, `figure_name`),
    PRIMARY KEY (`figure_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cart_items` (
    `cart_item_id` BIGINT NOT NULL AUTO_INCREMENT,
    `cart_id` BIGINT NOT NULL,
    `variant_id` BIGINT NULL,
    `design_id` BIGINT NULL,
    `series_id` BIGINT NULL,
    `figure_id` BIGINT NULL,
    `blindbox_mode` VARCHAR(20) NULL,
    `item_name_snapshot` VARCHAR(150) NOT NULL,
    `image_url_snapshot` VARCHAR(500) NULL,
    `variant_name_snapshot` VARCHAR(100) NULL,
    `unit_price` DECIMAL(12, 2) NOT NULL,
    `quantity` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`cart_item_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `orders` (
    `order_id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `address_id` BIGINT NULL,
    `order_code` VARCHAR(30) NOT NULL,
    `recipient_name` VARCHAR(100) NOT NULL,
    `recipient_phone` VARCHAR(15) NOT NULL,
    `recipient_email` VARCHAR(150) NULL,
    `province` VARCHAR(100) NOT NULL,
    `district` VARCHAR(100) NULL,
    `ward` VARCHAR(100) NOT NULL,
    `shipping_address` VARCHAR(500) NOT NULL,
    `subtotal` DECIMAL(12, 2) NOT NULL,
    `discount_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `shipping_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `final_amount` DECIMAL(12, 2) NOT NULL,
    `shipping_method` VARCHAR(30) NULL,
    `payment_method` VARCHAR(30) NOT NULL,
    `payment_status` VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
    `order_status` VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    `customer_note` TEXT NULL,
    `cancel_reason` TEXT NULL,
    `cancelled_at` DATETIME(0) NULL,
    `idempotency_key` VARCHAR(100) NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `orders_order_code_key`(`order_code`),
    UNIQUE INDEX `orders_idempotency_key_key`(`idempotency_key`),
    PRIMARY KEY (`order_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_items` (
    `order_item_id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT NOT NULL,
    `variant_id` BIGINT NULL,
    `design_id` BIGINT NULL,
    `series_id` BIGINT NULL,
    `figure_id` BIGINT NULL,
    `blindbox_mode` VARCHAR(20) NULL,
    `item_name_snapshot` VARCHAR(150) NOT NULL,
    `item_description_snapshot` TEXT NULL,
    `image_url_snapshot` VARCHAR(500) NULL,
    `variant_name_snapshot` VARCHAR(100) NULL,
    `design_snapshot` JSON NULL,
    `unit_price` DECIMAL(12, 2) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `subtotal` DECIMAL(12, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`order_item_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_status_history` (
    `history_id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT NOT NULL,
    `old_status` VARCHAR(30) NULL,
    `new_status` VARCHAR(30) NOT NULL,
    `note` TEXT NULL,
    `changed_by` BIGINT NULL,
    `created_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`history_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reviews` (
    `review_id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `product_id` BIGINT NOT NULL,
    `order_item_id` BIGINT NOT NULL,
    `rating` TINYINT NOT NULL,
    `comment` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    INDEX `reviews_order_item_id_idx`(`order_item_id`),
    UNIQUE INDEX `reviews_user_id_order_item_id_key`(`user_id`, `order_item_id`),
    PRIMARY KEY (`review_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `review_reports` (
    `report_id` BIGINT NOT NULL AUTO_INCREMENT,
    `review_id` BIGINT NOT NULL,
    `user_id` BIGINT NOT NULL,
    `reason` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `review_reports_review_id_user_id_key`(`review_id`, `user_id`),
    PRIMARY KEY (`report_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payments` (
    `payment_id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT NOT NULL,
    `payment_method` VARCHAR(30) NOT NULL,
    `provider` VARCHAR(50) NULL,
    `transaction_code` VARCHAR(100) NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `payment_status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `paid_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `payments_transaction_code_key`(`transaction_code`),
    PRIMARY KEY (`payment_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shipments` (
    `shipment_id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT NOT NULL,
    `shipping_provider` VARCHAR(100) NULL,
    `tracking_code` VARCHAR(100) NULL,
    `shipping_method` VARCHAR(30) NULL,
    `shipping_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `shipment_status` VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    `shipped_at` DATETIME(0) NULL,
    `delivered_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `shipments_order_id_key`(`order_id`),
    UNIQUE INDEX `shipments_tracking_code_key`(`tracking_code`),
    PRIMARY KEY (`shipment_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupons` (
    `coupon_id` BIGINT NOT NULL AUTO_INCREMENT,
    `coupon_code` VARCHAR(50) NOT NULL,
    `coupon_name` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `discount_type` VARCHAR(20) NOT NULL,
    `discount_value` DECIMAL(12, 2) NOT NULL,
    `minimum_order` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `maximum_discount` DECIMAL(12, 2) NULL,
    `scope_type` VARCHAR(20) NOT NULL DEFAULT 'ALL',
    `new_customer_only` BOOLEAN NOT NULL DEFAULT false,
    `is_public` BOOLEAN NOT NULL DEFAULT true,
    `usage_limit` INTEGER NULL,
    `per_customer_limit` INTEGER NULL,
    `used_count` INTEGER NOT NULL DEFAULT 0,
    `start_date` DATETIME(0) NOT NULL,
    `end_date` DATETIME(0) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `coupons_coupon_code_key`(`coupon_code`),
    PRIMARY KEY (`coupon_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupon_categories` (
    `coupon_id` BIGINT NOT NULL,
    `category_id` BIGINT NOT NULL,

    PRIMARY KEY (`coupon_id`, `category_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupon_products` (
    `coupon_id` BIGINT NOT NULL,
    `product_id` BIGINT NOT NULL,

    PRIMARY KEY (`coupon_id`, `product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_coupons` (
    `order_coupon_id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT NOT NULL,
    `coupon_id` BIGINT NOT NULL,
    `user_id` BIGINT NOT NULL,
    `coupon_code_snapshot` VARCHAR(50) NOT NULL,
    `coupon_name_snapshot` VARCHAR(150) NOT NULL,
    `discount_type_snapshot` VARCHAR(20) NOT NULL,
    `discount_value_snapshot` DECIMAL(12, 2) NOT NULL,
    `discount_amount` DECIMAL(12, 2) NOT NULL,
    `shipping_discount_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `is_restored` BOOLEAN NOT NULL DEFAULT false,
    `restored_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NOT NULL,

    UNIQUE INDEX `order_coupons_order_id_key`(`order_id`),
    PRIMARY KEY (`order_coupon_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `notification_id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `notification_type` VARCHAR(20) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `message` TEXT NOT NULL,
    `reference_type` VARCHAR(30) NULL,
    `reference_id` BIGINT NULL,
    `is_read` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`notification_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `addresses` ADD CONSTRAINT `addresses_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `carts` ADD CONSTRAINT `carts_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_favorites` ADD CONSTRAINT `user_favorites_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_favorites` ADD CONSTRAINT `user_favorites_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`product_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `categories` ADD CONSTRAINT `categories_parent_category_id_fkey` FOREIGN KEY (`parent_category_id`) REFERENCES `categories`(`category_id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categories`(`category_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_images` ADD CONSTRAINT `product_images_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`product_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_variants` ADD CONSTRAINT `product_variants_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`product_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_mascot_accessories` ADD CONSTRAINT `product_mascot_accessories_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`product_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mascot_template_components` ADD CONSTRAINT `mascot_template_components_template_id_fkey` FOREIGN KEY (`template_id`) REFERENCES `mascot_templates`(`template_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mascot_template_components` ADD CONSTRAINT `mascot_template_components_component_id_fkey` FOREIGN KEY (`component_id`) REFERENCES `mascot_components`(`component_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mascot_designs` ADD CONSTRAINT `mascot_designs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mascot_designs` ADD CONSTRAINT `mascot_designs_template_id_fkey` FOREIGN KEY (`template_id`) REFERENCES `mascot_templates`(`template_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mascot_designs` ADD CONSTRAINT `mascot_designs_size_id_fkey` FOREIGN KEY (`size_id`) REFERENCES `mascot_sizes`(`size_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mascot_design_components` ADD CONSTRAINT `mascot_design_components_design_id_fkey` FOREIGN KEY (`design_id`) REFERENCES `mascot_designs`(`design_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mascot_design_components` ADD CONSTRAINT `mascot_design_components_template_component_id_component_id_fkey` FOREIGN KEY (`template_component_id`, `component_id`) REFERENCES `mascot_template_components`(`template_component_id`, `component_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mascot_design_items` ADD CONSTRAINT `mascot_design_items_design_id_fkey` FOREIGN KEY (`design_id`) REFERENCES `mascot_designs`(`design_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mascot_design_items` ADD CONSTRAINT `mascot_design_items_variant_id_fkey` FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`variant_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blindbox_series` ADD CONSTRAINT `blindbox_series_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categories`(`category_id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blindbox_figures` ADD CONSTRAINT `blindbox_figures_series_id_fkey` FOREIGN KEY (`series_id`) REFERENCES `blindbox_series`(`series_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_cart_id_fkey` FOREIGN KEY (`cart_id`) REFERENCES `carts`(`cart_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_variant_id_fkey` FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`variant_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_design_id_fkey` FOREIGN KEY (`design_id`) REFERENCES `mascot_designs`(`design_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_series_id_fkey` FOREIGN KEY (`series_id`) REFERENCES `blindbox_series`(`series_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_figure_id_fkey` FOREIGN KEY (`figure_id`) REFERENCES `blindbox_figures`(`figure_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_address_id_fkey` FOREIGN KEY (`address_id`) REFERENCES `addresses`(`address_id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`order_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_variant_id_fkey` FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`variant_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_design_id_fkey` FOREIGN KEY (`design_id`) REFERENCES `mascot_designs`(`design_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_series_id_fkey` FOREIGN KEY (`series_id`) REFERENCES `blindbox_series`(`series_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_figure_id_fkey` FOREIGN KEY (`figure_id`) REFERENCES `blindbox_figures`(`figure_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_status_history` ADD CONSTRAINT `order_status_history_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`order_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_status_history` ADD CONSTRAINT `order_status_history_changed_by_fkey` FOREIGN KEY (`changed_by`) REFERENCES `users`(`user_id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`product_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_order_item_id_fkey` FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`order_item_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_reports` ADD CONSTRAINT `review_reports_review_id_fkey` FOREIGN KEY (`review_id`) REFERENCES `reviews`(`review_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_reports` ADD CONSTRAINT `review_reports_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`order_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shipments` ADD CONSTRAINT `shipments_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`order_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `coupon_categories` ADD CONSTRAINT `coupon_categories_coupon_id_fkey` FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`coupon_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `coupon_categories` ADD CONSTRAINT `coupon_categories_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categories`(`category_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `coupon_products` ADD CONSTRAINT `coupon_products_coupon_id_fkey` FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`coupon_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `coupon_products` ADD CONSTRAINT `coupon_products_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`product_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_coupons` ADD CONSTRAINT `order_coupons_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`order_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_coupons` ADD CONSTRAINT `order_coupons_coupon_id_fkey` FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`coupon_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_coupons` ADD CONSTRAINT `order_coupons_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Database-level integrity checks selected from the source DBML.
ALTER TABLE `products` ADD CONSTRAINT `chk_products_price_nonnegative` CHECK (`price` >= 0);
ALTER TABLE `product_variants` ADD CONSTRAINT `chk_product_variants_price_nonnegative` CHECK (`price` IS NULL OR `price` >= 0);
ALTER TABLE `product_variants` ADD CONSTRAINT `chk_product_variants_stock_nonnegative` CHECK (`stock_quantity` >= 0);
ALTER TABLE `product_mascot_accessories` ADD CONSTRAINT `chk_product_mascot_accessories_scale_positive` CHECK (`default_scale` > 0);
ALTER TABLE `mascot_components` ADD CONSTRAINT `chk_mascot_components_additional_price_nonnegative` CHECK (`additional_price` >= 0);
ALTER TABLE `mascot_template_components` ADD CONSTRAINT `chk_mascot_template_components_scale_positive` CHECK (`scale` > 0);
ALTER TABLE `mascot_sizes` ADD CONSTRAINT `chk_mascot_sizes_size_cm_positive` CHECK (`size_cm` > 0);
ALTER TABLE `mascot_sizes` ADD CONSTRAINT `chk_mascot_sizes_base_price_nonnegative` CHECK (`base_price` >= 0);
ALTER TABLE `mascot_designs` ADD CONSTRAINT `chk_mascot_designs_template_version_positive` CHECK (`template_version_snapshot` > 0);
ALTER TABLE `mascot_designs` ADD CONSTRAINT `chk_mascot_designs_base_price_nonnegative` CHECK (`base_price` >= 0);
ALTER TABLE `mascot_designs` ADD CONSTRAINT `chk_mascot_designs_components_price_nonnegative` CHECK (`components_price` >= 0);
ALTER TABLE `mascot_designs` ADD CONSTRAINT `chk_mascot_designs_accessories_price_nonnegative` CHECK (`accessories_price` >= 0);
ALTER TABLE `mascot_designs` ADD CONSTRAINT `chk_mascot_designs_total_price_nonnegative` CHECK (`total_price` >= 0);
ALTER TABLE `mascot_design_components` ADD CONSTRAINT `chk_mascot_design_components_price_nonnegative` CHECK (`price_snapshot` >= 0);
ALTER TABLE `mascot_design_components` ADD CONSTRAINT `chk_mascot_design_components_scale_positive` CHECK (`scale` > 0);
ALTER TABLE `mascot_design_items` ADD CONSTRAINT `chk_mascot_design_items_quantity_positive` CHECK (`quantity` > 0);
ALTER TABLE `mascot_design_items` ADD CONSTRAINT `chk_mascot_design_items_unit_price_nonnegative` CHECK (`unit_price` >= 0);
ALTER TABLE `mascot_design_items` ADD CONSTRAINT `chk_mascot_design_items_scale_positive` CHECK (`scale` > 0);
ALTER TABLE `blindbox_series` ADD CONSTRAINT `chk_blindbox_series_random_price_nonnegative` CHECK (`random_price` >= 0);
ALTER TABLE `blindbox_series` ADD CONSTRAINT `chk_blindbox_series_full_set_price_nonnegative` CHECK (`full_set_price` >= 0);
ALTER TABLE `blindbox_series` ADD CONSTRAINT `chk_blindbox_series_random_stock_nonnegative` CHECK (`random_stock` >= 0);
ALTER TABLE `blindbox_series` ADD CONSTRAINT `chk_blindbox_series_full_set_stock_nonnegative` CHECK (`full_set_stock` >= 0);
ALTER TABLE `blindbox_series` ADD CONSTRAINT `chk_blindbox_series_secret_rate_valid` CHECK (`secret_rate` >= 0 AND `secret_rate` <= 100);
ALTER TABLE `blindbox_figures` ADD CONSTRAINT `chk_blindbox_figures_select_price_nonnegative` CHECK (`select_price` >= 0);
ALTER TABLE `blindbox_figures` ADD CONSTRAINT `chk_blindbox_figures_select_stock_nonnegative` CHECK (`select_stock` >= 0);
ALTER TABLE `cart_items` ADD CONSTRAINT `chk_cart_items_one_item_type` CHECK (((`variant_id` IS NOT NULL AND `design_id` IS NULL AND `series_id` IS NULL) OR (`variant_id` IS NULL AND `design_id` IS NOT NULL AND `series_id` IS NULL) OR (`variant_id` IS NULL AND `design_id` IS NULL AND `series_id` IS NOT NULL)));
ALTER TABLE `cart_items` ADD CONSTRAINT `chk_cart_items_quantity_positive` CHECK (`quantity` > 0);
ALTER TABLE `cart_items` ADD CONSTRAINT `chk_cart_items_unit_price_nonnegative` CHECK (`unit_price` >= 0);
ALTER TABLE `cart_items` ADD CONSTRAINT `chk_cart_items_blindbox_mode_consistent` CHECK ((`series_id` IS NULL AND `figure_id` IS NULL AND `blindbox_mode` IS NULL) OR (`series_id` IS NOT NULL AND `blindbox_mode` IS NOT NULL AND `blindbox_mode` IN ('RANDOM', 'SELECT', 'FULL_SET')));
ALTER TABLE `cart_items` ADD CONSTRAINT `chk_cart_items_figure_mode_consistent` CHECK ((`blindbox_mode` = 'SELECT' AND `figure_id` IS NOT NULL) OR (`blindbox_mode` IN ('RANDOM', 'FULL_SET') AND `figure_id` IS NULL) OR (`blindbox_mode` IS NULL AND `figure_id` IS NULL));
ALTER TABLE `orders` ADD CONSTRAINT `chk_orders_subtotal_nonnegative` CHECK (`subtotal` >= 0);
ALTER TABLE `orders` ADD CONSTRAINT `chk_orders_discount_nonnegative` CHECK (`discount_amount` >= 0);
ALTER TABLE `orders` ADD CONSTRAINT `chk_orders_shipping_fee_nonnegative` CHECK (`shipping_fee` >= 0);
ALTER TABLE `orders` ADD CONSTRAINT `chk_orders_final_amount_nonnegative` CHECK (`final_amount` >= 0);
ALTER TABLE `order_items` ADD CONSTRAINT `chk_order_items_one_item_type` CHECK (((`variant_id` IS NOT NULL AND `design_id` IS NULL AND `series_id` IS NULL) OR (`variant_id` IS NULL AND `design_id` IS NOT NULL AND `series_id` IS NULL) OR (`variant_id` IS NULL AND `design_id` IS NULL AND `series_id` IS NOT NULL)));
ALTER TABLE `order_items` ADD CONSTRAINT `chk_order_items_quantity_positive` CHECK (`quantity` > 0);
ALTER TABLE `order_items` ADD CONSTRAINT `chk_order_items_unit_price_nonnegative` CHECK (`unit_price` >= 0);
ALTER TABLE `order_items` ADD CONSTRAINT `chk_order_items_subtotal_nonnegative` CHECK (`subtotal` >= 0);
ALTER TABLE `order_items` ADD CONSTRAINT `chk_order_items_blindbox_mode_consistent` CHECK ((`series_id` IS NULL AND `figure_id` IS NULL AND `blindbox_mode` IS NULL) OR (`series_id` IS NOT NULL AND `blindbox_mode` IS NOT NULL AND `blindbox_mode` IN ('RANDOM', 'SELECT', 'FULL_SET')));
ALTER TABLE `order_items` ADD CONSTRAINT `chk_order_items_figure_mode_consistent` CHECK ((`blindbox_mode` = 'SELECT' AND `figure_id` IS NOT NULL) OR (`blindbox_mode` IN ('RANDOM', 'FULL_SET') AND `figure_id` IS NULL) OR (`blindbox_mode` IS NULL AND `figure_id` IS NULL));
ALTER TABLE `payments` ADD CONSTRAINT `chk_payments_amount_nonnegative` CHECK (`amount` >= 0);
ALTER TABLE `shipments` ADD CONSTRAINT `chk_shipments_shipping_fee_nonnegative` CHECK (`shipping_fee` >= 0);
ALTER TABLE `order_coupons` ADD CONSTRAINT `chk_order_coupons_discount_nonnegative` CHECK (`discount_amount` >= 0);
ALTER TABLE `order_coupons` ADD CONSTRAINT `chk_order_coupons_shipping_discount_nonnegative` CHECK (`shipping_discount_amount` >= 0);
