-- Add a nullable moderation reason without changing existing review records.
ALTER TABLE `reviews`
    ADD COLUMN `moderation_reason` VARCHAR(500) NULL;
