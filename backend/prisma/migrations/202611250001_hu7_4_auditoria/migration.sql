-- HU 7.4 · Trazabilidad inviolable por usuario (Audit Trail)
CREATE TABLE `audit_logs` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `tenant_id` INTEGER NOT NULL,
  `sequence` INTEGER NOT NULL,
  `user_id` INTEGER NULL,
  `user_name` VARCHAR(150) NOT NULL,
  `user_role` VARCHAR(20) NULL,
  `branch_id` INTEGER NULL,
  `branch_name` VARCHAR(100) NULL,
  `module` VARCHAR(30) NOT NULL,
  `action` VARCHAR(60) NOT NULL,
  `entity` VARCHAR(40) NOT NULL,
  `entity_id` INTEGER NULL,
  `order_id` INTEGER NULL,
  `folio` VARCHAR(40) NULL,
  `summary` VARCHAR(500) NOT NULL,
  `before` LONGTEXT NULL,
  `after` LONGTEXT NULL,
  `occurred_at` DATETIME(3) NOT NULL,
  `prev_hash` CHAR(64) NOT NULL,
  `hash` CHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `audit_logs_hash_key` (`hash`),
  UNIQUE INDEX `audit_logs_tenant_id_sequence_key` (`tenant_id`, `sequence`),
  INDEX `audit_logs_tenant_id_occurred_at_idx` (`tenant_id`, `occurred_at`),
  INDEX `audit_logs_tenant_id_user_id_idx` (`tenant_id`, `user_id`),
  INDEX `audit_logs_tenant_id_order_id_idx` (`tenant_id`, `order_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `audit_chain_heads` (
  `tenant_id` INTEGER NOT NULL,
  `sequence` INTEGER NOT NULL,
  `last_hash` CHAR(64) NOT NULL,
  PRIMARY KEY (`tenant_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CA2: la bitácora no se puede modificar ni borrar (también lo instala prisma/auditoria-inviolable.ts).
CREATE TRIGGER `audit_logs_sin_update` BEFORE UPDATE ON `audit_logs` FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La bitacora de auditoria es inviolable: no se permite modificar registros.';

CREATE TRIGGER `audit_logs_sin_delete` BEFORE DELETE ON `audit_logs` FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La bitacora de auditoria es inviolable: no se permite borrar registros.';
