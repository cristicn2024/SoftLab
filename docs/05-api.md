# 05. API

Este documento resume la API HTTP que declaran los controllers NestJS. Los cuerpos/contratos se basan en DTOs y tipos de respuesta del código; Swagger no sustituye este inventario y algunos DTOs aceptan `unknown` con validación de negocio posterior.

## Base URL y convenciones

- Prefijo global: `/api` (`backend/src/configurar-app.ts`). Local: `http://localhost:4000/api`.
- Swagger: configuración en `backend/src/configurar-app.ts`, ruta `docs`.
- Tipo común: JSON. Excepciones: PDF (`application/pdf`) y exportación CSV (`text/csv; charset=utf-8`).
- Todos los endpoints privados requieren `x-tenant-id` entero positivo. El guard lo obtiene de headers (`backend/src/auth/guards/sesion-por-encabezados.guard.ts`).
- `x-user-id`, `x-user-name`, `x-user-role` y `x-branch-id` son opcionales en la sesión construida por el guard; operaciones administrativas dependen de `x-user-role`. Estos encabezados no se autentican. La bitácora de auditoría (HU 7.4) confirma el usuario contra la tabla `users` (por id o, si falta, por nombre) y toma la sucursal de `x-branch-id`, de la sucursal asignada al usuario o de la del registro afectado, en ese orden.
- No hay prefijo de versión `/v1`.
- Errores Nest/dominio se serializan como `{ error: { statusCode, tipo, mensaje }, meta: { ruta, timestamp } }`. Errores de dominio mapean 404, 403, 422 o 409 (`backend/src/comun/filtros/dominio.filter.ts`). Algunos endpoints tienen respuesta de error propia, indicadas abajo.

### Convención de roles

La mayoría de los controllers no declara `@Roles(...)`; sus restricciones dependen de reglas de dominio. Las operaciones “admin” usan el valor de `x-user-role`, no una identidad verificada. `GET /api/roles`, `POST /api/roles` y `PUT /api/roles/:id` sí declaran `@Roles('admin')`. `GET /api/roles/effective` es la excepción: permite que cada usuario consulte los permisos vigentes de su rol asignado.

## Salud

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/health` | Consulta MySQL y cuenta tenants. | Sin parámetros ni cuerpo. No requiere `x-tenant-id` (`@Publico`). | `200 { status: "ok", message, tenantsRegistrados }`. | Si falla Prisma devuelve 500 con mensaje de error incluido. Público. |

## Órdenes y recepción

Controller: `backend/src/modules/ordenes/ordenes.controller.ts`.

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/branches` | Lista sucursales del tenant para asociar una orden. | Sin parámetros. | `200` array `{ id, name }`. | 400 sin tenant. |
| `GET /api/patients?q=...` | Busca pacientes del tenant por nombre o clave para iniciar una orden. | Query opcional `q` (máximo 100 caracteres). | `200` hasta 50 pacientes con sexo y fecha de nacimiento. | 400 sin tenant o búsqueda inválida. |
| `GET /api/concepts` | Lista todos los estudios y perfiles activos del tenant, ordenados por nombre (listado del paso Estudios de Nueva orden). | — | `200` array con la misma forma que `concepts/search`. | 400 si falta/invalid `x-tenant-id`; 500 de dominio si falla la consulta. Sin rol mínimo. |
| `GET /api/concepts/search` | Busca estudios y perfiles del tenant por código/nombre. | Query opcional `q`. | `200` array de `{ id, type: TEST\|PROFILE, code, name, price, genderRestriction, includedTestIds }`. Query vacía devuelve `[]`. | 400 si falta/invalid `x-tenant-id`; 500 de dominio si falla búsqueda. Sin rol mínimo. |
| `POST /api/orders/indications/preview` | Expande los perfiles seleccionados, consolida requisitos preanalíticos y revisa restricciones de sexo. | `{ patientId, items: [{id,type}] }`. | `200` con requisitos consolidados, conflictos y estudios incompatibles. | 400/404 si paciente, catálogo o perfil son inválidos o de otro tenant. |
| `GET /api/orders/:orderId/indications` | Consulta la instantánea de indicaciones guardada en la orden. | Path `orderId`. | `200` instantánea persistida; órdenes anteriores sin instantánea devuelven lista vacía marcada `legacy`. | 400 ID inválido; 404 si no existe en tenant. |
| `GET /api/orders/check-open` | Comprueba orden pendiente del día para paciente. | Query opcional `patientId`; no numérico/cero se interpreta como sin orden. | `200 { hasOpenOrder: boolean, orderId: number\|null }`. | 400 sin tenant; error de búsqueda traducido a 500. Sin rol mínimo. |
| `POST /api/doctors/express` | Registra médico solicitante rápidamente. | JSON `{ name: string, cedula?: string, specialty?: string }`. `name` solo tiene validación de string; campos opcionales no tienen límites de longitud en DTO. | `201` registro Doctor Prisma (incluye ID/tenant/fechas/campos opcionales). | 400 por DTO/tenant; 500 de dominio si falla persistencia. Sin rol mínimo. |
| `POST /api/orders` | Crea orden y líneas con snapshot de indicaciones y validación de admisibilidad. | `{ patientId, branchId, doctorId?, items?, totalAmount?, reviewedInstructionConflicts?, exceptionApprovals?: [{testId,reason}] }`. | `201 { success, folio, orderId, indications }`. | Bloquea incompatibilidades sin motivo y rol admin; comprueba tenant de paciente/estudios/perfiles/sucursal/médico. El mecanismo de sesión del repositorio sigue basado en encabezados no firmados; véase `06-seguridad.md`. |

**Ruta no declarada:** el frontend intenta `GET /doctors`, pero no existe un handler de listado en `OrdenesController`. No debe considerarse parte de la API actual.

## Worklist y resultados

Controller: `backend/src/modules/worklist/worklist.controller.ts`.

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/worklist` | Lista órdenes de tenant con muestra recibida y parámetros pendientes. | Sin parámetros. | `200 { totalPending, withoutRange, orders: WorklistOrder[] }`. Cada orden incluye IDs, folio, recepción, paciente, muestras y `pending[]` con `orderItemId`, `parameterId`, estudio/parámetro/unidad/rango/regla. | 400 sin tenant; 500 ante error inesperado de persistencia. Sin rol mínimo explícito. |
| `GET /api/worklist/orders/:orderId` | Obtiene captura de una orden. | Path `orderId` entero positivo. | `200 WorklistOrder` con información de paciente/muestra, contadores y parámetros pendientes. | 400 por ID/tenant; 404 si no existe en tenant o no tiene muestra recibida. Sin rol mínimo explícito. |
| `POST /api/worklist/orders/:orderId/results` | Valida y persiste una o más capturas. | `{ results: [{ orderItemId: integer, parameterId: integer, value: string }] }`. | `201 { saved: [{ orderItemId, parameterId, value, flag }] }`. | 400 por forma/ID/tenant; 404 orden; 409 parámetro no pendiente o conflicto de unicidad; 422 valor inválido/vacío/crítico. Los valores críticos `HH`/`LL` no se guardan. Sin rol mínimo explícito. |

| `PUT /api/worklist/orders/:orderId/results/:resultId` | HU 7.4 CA3: corrige un resultado ya guardado y lo registra en la bitácora de auditoría (usuario, hora, sucursal, valor anterior y nuevo) en la misma transacción. | `{ value: string, reason?: string (máx. 255), notification?: { recipient, recipientName, contactMethod } }`. La notificación es obligatoria si el nuevo valor es crítico. | `200 { resultId, value, flag }`. | 400 forma/ID/tenant; 404 resultado de otra orden o tenant; 409 informe ya emitido o alguien más cambió el valor; 422 valor inválido, igual al guardado o crítico sin notificación. Sin rol mínimo explícito. |

La selección de rango usa sexo/edad y la lógica está en `backend/src/modules/worklist/dominio/worklist.rules.ts`. El endpoint requiere muestra con estado `received` en el repositorio. Desde HU 7.4, `GET /api/worklist/orders/:orderId` también devuelve `captured[]` con los resultados guardados (`resultId`, valor, bandera, rango y regla con la que se capturaron), y cada captura de `POST .../results` queda en la bitácora de auditoría.

## Bitácora de auditoría (HU 7.4)

Controller: `backend/src/modules/auditoria/auditoria.controller.ts`. Solo hay rutas de lectura: no existe forma de modificar ni borrar registros desde la API.

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/auditoria` | Lista las acciones registradas del tenant, la más reciente primero, 25 por página. | Query opcional: `usuario`, `sucursal` (nombre), `modulo` (`cobro`\|`resultados`), `orden` (id), `desde`/`hasta` (`AAAA-MM-DD`), `pagina`. | `200 { registros: [{ fecha, usuario, cuenta, rol, sucursal, modulo, accion, ordenId, folio, resumen, antes, despues, cambios: [{ campo, antes, despues }], hash }], total, pagina, paginas, usuarios, sucursales }`. `cuenta` es la parte local del correo del usuario (solo para mostrar; no entra en el hash). La pantalla exporta a PDF pidiendo todas las páginas del filtro. | 400 sin tenant; 403 si `x-user-role` no es admin; 422 filtro inválido. |
| `GET /api/auditoria/integridad` | Recorre la cadena de hashes del tenant y revisa que los triggers de protección existan. | Sin parámetros. | `200 { integra, totalRegistros, protegidaEnBaseDeDatos, ultimoHash, problema: { secuencia, motivo } \| null, verificadaEn }`. | 400 sin tenant; 403 si no es admin. |

## Cobro

Controller: `backend/src/modules/cobro/cobro.controller.ts`.

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/orders/:id/billing` | Consulta datos financieros completos de una orden. | Path `id` positivo. | `200 Billing`: folio, paciente, sucursal, conceptos, descuento, factura, subtotal/impuestos/total/pagado/saldo, pagos y bitácora. Importes se serializan como texto decimal. | 400 ID/tenant; 404 orden inexistente o ajena. Sin rol mínimo. |
| `POST /api/orders/:id/payments` | Aplica descuento/datos de factura y registra pagos; puede dejar pendiente. | `{ payments?: [{ method: "cash"\|"card"\|"transfer", amount, reference? }], cashReceived?, discount?: { percent, reason }, invoice?: { rfc, name, zip, use }, leavePending? }`. | `201 Billing` actualizado. La regla documenta descuentos permitidos 0/5/10/15/20, referencia para tarjeta/transferencia y no exceder saldo. | 400 ID/tenant; 403 si el cambio de descuento requiere admin; 404 orden; 409 saldo/estado incompatible; 422 pago, descuento o factura inválidos. Descuento administrativo depende de `x-user-role=admin`. |
| `POST /api/payments/:id/cancel` | Marca pago cancelado sin borrar y actualiza orden/bitácora. | Path `id` positivo; body `{ reason: string }` (DTO permite unknown, regla exige texto no vacío). | `200 Billing` de la orden actualizada. | 400 ID/tenant; 403 rol admin; 404 pago; 409 si ya está cancelado/orden entregada según regla; 422 motivo inválido. Admin deriva de `x-user-role`. |

## Corte de caja

Controller: `backend/src/modules/corte-caja/corte-caja.controller.ts`.

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/cash-cuts/context` | Devuelve laboratorio, sucursales, cajeros, turnos, fecha y valores por defecto. | Sin parámetros. | `200 { tenant, currentUser, branches, cashiers, shifts, today, defaultShift }`. | 400 sin tenant; 404 laboratorio/sucursales ausentes; 500 error interno genérico. Sin rol mínimo. |
| `GET /api/cash-cuts/summary` | Calcula resumen abierto o devuelve snapshot de corte cerrado. | Query requerida: `branchId` entero, `cashierId` entero (`0` = sin asignar), `shift` de `matutino\|vespertino\|nocturno`, `date` `YYYY-MM-DD`. | `200 { scope, status, cutId, closedAt, closedBy, countedCash, difference, observation, summary, movements }`. | 400 validación/tenant; 404 sucursal/cajero; 422 fecha real/turno inválidos; 500 error genérico. Sin rol mínimo. |
| `GET /api/cash-cuts` | Historial, ordenado por fecha reciente. | Sin parámetros. El repositorio limita a 50 registros. | `200 HistoryRow[]`. | 400 tenant; 500 genérico. Sin rol mínimo. |
| `GET /api/cash-cuts/:id/export` | Exporta corte a CSV con BOM UTF-8. | Path `id` positivo. | `200 text/csv`, descarga `corte-caja-<id>.csv`. | 400 ID/tenant; 404 corte; 500 genérico. Sin rol mínimo. |
| `POST /api/cash-cuts/close` | Cierra corte y guarda snapshot/asignación de pagos. | `{ branchId, cashierId, shift, date, countedCash, observation? }`; efectivo >=0, máx. 2 decimales, observación máx. 500 caracteres. | `201` objeto con `cutId`, estado/fecha, diferencia, resumen, movimientos, sucursal y cajero. | 400 DTO/tenant; 404 sucursal/cajero; 409 corte ya cerrado; 422 diferencia sin observación/fecha inválida. `x-user-id` puede registrarse como cerrador; no requiere rol explícito. |

## Plantillas de informe

Controller: `backend/src/modules/plantillas/plantillas.controller.ts`.

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/templates/active` | Devuelve plantilla vigente o fallback en memoria si no hay una guardada. | Sin parámetros. | `200 ReportTemplate` o el objeto fallback (`name`, textos, químicos, `version`). | 400 sin tenant; errores generales. Sin rol mínimo. |
| `GET /api/templates` | Lista versiones por tenant, descendente por versión. | Sin parámetros. | `200 ReportTemplate[]`. | 400 sin tenant. Sin rol mínimo. |
| `POST /api/templates` | Crea una nueva versión y la vuelve predeterminada. | JSON con campos opcionales `headerText`, `disclaimer`, `chemistName`, `chemistCedula`, todos strings o null. | `201 ReportTemplate`. | 400 DTO/tenant; errores generales. No declara rol mínimo. |

La API guarda nueva versión con nombre generado, no recibe nombre/version del cliente.

## Informes PDF y verificación

Controller: `backend/src/modules/reportes/reportes.controller.ts`.

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/reports/orders/:orderId/pdf` | Genera/libera PDF con canal de query opcional. | Path ID positivo; query `channel`: `counter`, `email`, `portal`, `print`; default `counter`. GET no recibe motivo. | `200 application/pdf`, inline `Informe_Orden_<id>.pdf`, `Cache-Control: no-store, private`. | 400 ID/tenant/canal; 404 orden; 409 cancelada o `PAYMENT_REQUIRED` por saldo. Sin rol mínimo; con saldo el GET no ofrece motivo de excepción. |
| `POST /api/reports/orders/:orderId/pdf` | Equivalente POST que permite indicar motivo de excepción. | Path ID; query `channel` opcional; JSON `{ channel?, reason? }`. | `200 application/pdf` con los mismos headers si se libera. | 400 ID/tenant/canal; 404 orden; 409 cancelada o body `{ status:409, code:"PAYMENT_REQUIRED", error, balance, paymentUrl }`. Saldo exige rol `admin` y motivo de hasta 1000 caracteres, según servicio; rol viene de header. |
| `GET /api/verify-report/:token` | Verifica token QR sin sesión de tenant. | Path `token`; endpoint `@Publico`. | `200 { valid:true, laboratory, patient, issuedAt }`. | `404 { valid:false, message:"Documento no auténtico" }`. Público. |

La emisión requiere una plantilla predeterminada, coordina cambios con transacción/bloqueo de orden y actualiza `resultsDeliveredAt`. Los canales email/portal no implementan transporte externo en el código.

## Roles y permisos (HU 7.1)

Controller: `backend/src/modules/roles/roles.controller.ts`. La gestión completa exige sesión (HU 7.5) con el permiso `administracion.usuarios_roles`.

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/roles` | Lista los roles del laboratorio con el conteo real de usuarios asignados. | Sin parámetros. | `200 Rol[]`: `{ id, name, isSystem, userCount, permissions: string[], createdAt, updatedAt }`. | 400 sin tenant; 403 sin rol admin. |
| `GET /api/roles/permissions` | Catálogo estable de módulos y submódulos para la matriz de permisos. | Sin parámetros. | `200 [{ module, submodules: [{ key, label, description }] }]`. | 400 sin tenant; 403 sin rol admin. |
| `GET /api/roles/audit` | Bitácora de creación y edición, más reciente primero (máximo 200). | Sin parámetros. | `200` registros `{ id, userName, action, before, after, createdAt, role }`. | 400 sin tenant; 403 sin rol admin. |
| `GET /api/roles/effective` | Resuelve en vivo el rol y permisos del usuario `x-user-id`. | Sin parámetros; usa `x-user-id` de la sesión. | `200 { role: {id,name}\|null, permissions: string[] }`. Sin usuario o sin rol asignado devuelve `role: null` y `permissions: []`. | 400 sin tenant; no exige rol admin. |
| `GET /api/roles/:id` | Consulta un rol del laboratorio y sus permisos. | Path `id` entero positivo. | `200 Rol`. | 400 ID inválido/tenant; 403 sin rol admin; 404 rol inexistente o de otro laboratorio. |
| `POST /api/roles` | Crea un rol personalizado. | `{ name: string, permissions: string[] }`. Nombre de 2 a 60 caracteres; al menos un permiso válido. | `201 Rol & { message, affectedUsers }`. `userCount` inicia en `0`. | 400 nombre vacío/corto, sin permisos o permiso inválido; 403 sin rol admin; 409 nombre duplicado (sin distinguir mayúsculas, acentos ni espacios). |
| `PUT /api/roles/:id` | Edita nombre y/o permisos y propaga el cambio a los usuarios asignados. | Path `id`; body igual que `POST`. | `200 Rol & { message, affectedUsers }`. | 400 validación/ID; 403 sin rol admin; 404 rol inexistente; 409 nombre duplicado o retiro del último permiso de administración del laboratorio. |

Los permisos se resuelven desde `role_permissions` en cada consulta y son los mismos que revisa el `SesionGuard` del inicio de sesión (HU 7.5) en cada petición (`backend/src/auth/permisos.ts`); actualizar un rol no reasigna usuarios. Cada `POST`/`PUT` inserta un registro inmutable en `role_audit`. Las claves de permiso disponibles son:

| Módulo | Submódulo | Clave |
|---|---|---|
| Recepción | Pacientes y órdenes | `recepcion.pacientes_ordenes` |
| Catálogo | Estudios y rangos | `catalogo.estudios_rangos` |
| Toma de muestras | Tubos, etiquetas y rastreo | `muestras.tubos_etiquetas_rastreo` |
| Resultados | Captura de resultados | `resultados.captura` |
| Resultados | Validación y firma | `resultados.validacion_firma` |
| Administración | Usuarios y roles | `administracion.usuarios_roles` |
| Reportes | Ventas y estadísticas | `reportes.ventas_estadisticas` |

## Control de acceso multisucursal (HU 7.3)

Controller: `backend/src/modules/accesos/accesos.controller.ts`. Ambos endpoints exigen sesión activa con el permiso `administracion.usuarios_roles`.

| Método y ruta | Descripción | Parámetros/cuerpo | Respuesta correcta | Errores / acceso |
|---|---|---|---|---|
| `GET /api/accesos/sucursales` | Lista las sucursales del laboratorio y, por empleado, en cuáles puede iniciar sesión y registrar datos. | Sin parámetros. | `200 { sucursales: [{id,name}], empleados: [{ id, nombre, correo, rol, activo, principalId, sucursalIds }] }`. | 401 sin sesión; 403 sin permiso `administracion.usuarios_roles`. |
| `PUT /api/accesos/usuarios/:id/sucursales` | Reemplaza las sucursales permitidas de un empleado. | Path `id` positivo; JSON `{ sucursalIds: number[], principalId?: number \| null }`. Lista vacía retira todo acceso. Sin `principalId` se conserva la principal actual si sigue permitida; si no, la primera de la lista. | `200` empleado actualizado (misma forma que en el listado). | 400 ID inválido; 404 empleado de otro laboratorio; 409 si el administrador intenta quitarse la sucursal de su sesión activa; 422 forma inválida, repetidas, principal fuera de la lista o sucursal de otro laboratorio. |

Las sucursales permitidas se guardan en `users.branch_id` (principal) y `user_branches` (adicionales). El inicio de sesión (HU 7.5) solo ofrece esas sucursales y rechaza cuentas sin ninguna; el guard de sesión las vuelve a comprobar en cada petición, así que retirar una sucursal invalida de inmediato las sesiones abiertas en ella.

## Convenciones de error

| Código | Uso general |
|---:|---|
| 400 | Falta tenant, ID inválido o request rechazado por `ValidationPipe`/pipe de ID. |
| 403 | Regla de autorización de dominio, por ejemplo cancelar pago o cambiar descuento sin rol admin. |
| 404 | Recurso no encontrado dentro del tenant. |
| 409 | Conflicto de negocio/estado o pago requerido antes de liberar informe. |
| 422 | Datos inválidos o regla de dominio que clasifica entrada inválida. |
| 500 | Error inesperado normalizado; algunos filtros preservan solo el mensaje de dominio. |

Los ejemplos de status son los que resultan de `HttpCode`, defaults de Nest y filtros de error del código. Por confirmar: si se requiere un OpenAPI completo y contract tests para todos los esquemas.
