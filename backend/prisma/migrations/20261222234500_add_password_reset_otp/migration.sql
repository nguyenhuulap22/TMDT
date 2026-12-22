CREATE TABLE `password_reset_otp_challenges` (
    `challenge_id` CHAR(36) NOT NULL,
    `email` VARCHAR(150) NOT NULL,
    `challenge_token_hash` CHAR(64) NOT NULL,
    `otp_hash` CHAR(64) NULL,
    `reset_token_hash` CHAR(64) NULL,
    `attempts` INT NOT NULL DEFAULT 0,
    `send_count` INT NOT NULL DEFAULT 1,
    `window_started_at` DATETIME(3) NOT NULL,
    `last_sent_at` DATETIME(3) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `verified_at` DATETIME(3) NULL,
    `reset_expires_at` DATETIME(3) NULL,
    `created_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`challenge_id`),
    UNIQUE INDEX `password_reset_otp_challenges_email_key` (`email`),
    INDEX `password_reset_otp_challenges_expires_at_idx` (`expires_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
