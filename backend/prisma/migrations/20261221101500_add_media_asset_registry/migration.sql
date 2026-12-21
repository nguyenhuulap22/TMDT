CREATE TABLE `media_assets` (
    `media_asset_id` CHAR(36) NOT NULL,
    `public_id` VARCHAR(255) NOT NULL,
    `secure_url` VARCHAR(500) NULL,
    `folder` VARCHAR(80) NOT NULL,
    `format` VARCHAR(10) NULL,
    `bytes` BIGINT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'UPLOADING',
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`media_asset_id`),
    UNIQUE INDEX `media_assets_public_id_key` (`public_id`),
    UNIQUE INDEX `media_assets_secure_url_key` (`secure_url`),
    INDEX `media_assets_status_created_at_idx` (`status`, `created_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
