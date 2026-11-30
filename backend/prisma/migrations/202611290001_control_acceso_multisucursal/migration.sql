-- HU 7.3 · Control de acceso multisucursal
-- Las sucursales permitidas ya viven en users.branch_id + user_branches (HU 7.5).
-- Esta migración solo otorga al rol base de administración el permiso para asignarlas.
UPDATE access_roles
SET permissions = JSON_ARRAY_APPEND(permissions, '$', 'usuarios')
WHERE code = 'admin' AND NOT JSON_CONTAINS(permissions, '"usuarios"');
