-- HU 7.6 · Desactivación de usuarios
ALTER TABLE `users`
  ADD COLUMN `is_active` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `deactivated_at` DATETIME(3) NULL,
  ADD COLUMN `deactivated_by` VARCHAR(150) NULL,
  ADD COLUMN `deactivation_reason` VARCHAR(255) NULL,
  ADD COLUMN `last_login_at` DATETIME(3) NULL;

CREATE TABLE `user_status_logs` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `tenant_id` INTEGER NOT NULL,
  `user_id` INTEGER NOT NULL,
  `action` VARCHAR(20) NOT NULL,
  `reason` VARCHAR(255) NOT NULL,
  `performed_by_id` INTEGER NULL,
  `performed_by_name` VARCHAR(150) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `user_status_logs_tenant_id_user_id_idx` (`tenant_id`, `user_id`),
  CONSTRAINT `user_status_logs_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `user_status_logs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
