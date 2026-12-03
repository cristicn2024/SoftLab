-- Sprint 4 · Integración de HU 7.1, 7.2, 7.3, 7.4, 7.5, 7.6 y 9.1.
-- El inicio de sesión (HU 7.5) y el acceso por sucursal (HU 7.3) ahora usan la tabla roles
-- de la HU 7.1 (users.role_id) y el estatus users.is_active de la HU 7.6.
-- Se retiran la tabla access_roles y la columna users.active que agregó 202611260001_inicio_sesion.
ALTER TABLE `users` DROP FOREIGN KEY `users_access_role_id_fkey`;
ALTER TABLE `users` DROP COLUMN `access_role_id`, DROP COLUMN `active`;
DROP TABLE `access_roles`;
