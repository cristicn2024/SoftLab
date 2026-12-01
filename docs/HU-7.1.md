# HU 7.1 — Creación de Roles 100% Personalizados

| Campo | Valor |
|---|---|
| **ID** | 7.1 |
| **Épica** | Gestión Dinámica de Usuarios y Roles Personalizados |
| **Título** | Creación de Roles 100% Personalizados |
| **Prioridad** | High |
| **Estimación** | 8 story points |
| **Actor principal** | Administrador de la clínica |
| **Módulo** | Administración → Roles y permisos |
| **Dependencias** | HU 7.2 (asignación de usuarios), HU 7.5 (inicio de sesión), HU 7.4 (auditoría) |

## Historia de usuario

**Como** Administrador de la clínica,  
**quiero** crear roles con nombres personalizados y elegir exactamente qué permisos tendrán,  
**para** adaptar el sistema a los puestos reales de mi laboratorio.

## Contexto

El laboratorio necesita representar sus puestos de trabajo sin depender de roles fijos del sistema. Desde la pantalla **Administración → Roles y permisos**, el administrador debe poder:

- Consultar los roles existentes del laboratorio y cuántos usuarios tiene asignados cada uno.
- Crear un rol con un nombre libre y una selección granular de permisos por módulo y submódulo.
- Editar los permisos de un rol existente.
- Aplicar los cambios de permisos de forma inmediata a todos los usuarios que tengan ese rol.
- Conservar un historial de cada cambio realizado.

La pantalla de referencia (Figma) muestra:

- Título: **Roles y permisos**.
- Texto de apoyo: “Crea roles con el nombre de tus puestos reales y elige exactamente qué puede hacer cada uno”.
- Lista **Roles del laboratorio** con roles como Administradora, Recepcionista, Químico analista, Responsable sanitario y Cajero, junto con su número de usuarios.
- Panel **Nuevo rol** con campo **Nombre del rol**, ayuda “Nombre libre: usa el de tu puesto real”, matriz de **MÓDULO / SUBMÓDULO**, botones **Guardar rol** y **Cancelar**.
- Nota: “Al guardar, el cambio se aplica de inmediato a los N usuarios con este rol”.
- Nota: “El historial se conserva en cada cambio”.

## Alcance funcional

### Incluido

1. Listar los roles del laboratorio con nombre y cantidad de usuarios asignados.
2. Crear roles personalizados con nombre y permisos por submódulo.
3. Editar el nombre y/o los permisos de un rol personalizado.
4. Validar nombre obligatorio, nombre único por laboratorio y al menos un permiso seleccionado.
5. Persistir la relación rol-permiso y dejar el rol disponible para la asignación de usuarios de la HU 7.2.
6. Propagar automáticamente los cambios de permisos a todos los usuarios con ese rol.
7. Registrar auditoría de creación y edición con usuario, fecha/hora, valores anteriores y nuevos.
8. Mostrar estados de carga, vacío, error y guardado exitoso.
9. Restringir la gestión de roles a usuarios con permiso de administración.

### Fuera de alcance

- CRUD completo de usuarios y asignación de roles desde la pantalla de usuarios (HU 7.2).
- Inicio de sesión, token y recuperación de contraseña (HU 7.5).
- Activación/desactivación de usuarios (HU 7.6).
- Eliminación física de roles. En esta HU solo se crean y editan roles.
- Rediseño de los módulos operativos; solo se prepara la matriz de permisos que consumirán.

## Criterios de aceptación

### CA 1 — Crear un rol personalizado

**Dado** que necesito adaptar el sistema a los puestos reales de mi laboratorio,  
**cuando** creo un nuevo rol con un nombre libre y marco las casillas de los submódulos permitidos,  
**entonces** el rol se guarda y queda disponible para asignarse al personal.

**Detalle verificable:**

1. El administrador entra a **Administración → Roles y permisos**.
2. Presiona **Crear / editar rol** o **Nuevo rol**.
3. Captura un nombre, por ejemplo `Químico Analista`.
4. Marca al menos un permiso de la matriz, por ejemplo:
   - `Recepción → Pacientes y órdenes`
   - `Resultados → Captura de resultados`
5. Presiona **Guardar rol**.
6. El sistema:
   - Persiste el rol en la base de datos.
   - Lo muestra en **Roles del laboratorio** con `0 usuarios` inicialmente.
   - Lo deja disponible para el selector de roles de la gestión de usuarios.
   - Muestra una confirmación de guardado.
   - Registra el evento en la auditoría.

### CA 2 — Editar permisos y propagar el cambio

**Dado** que edito un rol personalizado ya existente,  
**cuando** le quito o le agrego permisos,  
**entonces** el cambio se aplica automáticamente a todos los usuarios que tengan ese rol asignado.

**Detalle verificable:**

1. El administrador selecciona un rol existente, por ejemplo `Químico Analista` con 3 usuarios.
2. Agrega el permiso `Catálogo → Estudios y rangos` y guarda.
3. El sistema actualiza la misma entidad de rol, sin crear duplicados.
4. Los 3 usuarios con ese rol reciben el nuevo permiso sin necesidad de reasignarles el rol.
5. Si un usuario tiene una sesión activa, el cambio se refleja en la siguiente verificación de autorización, sin exigir cerrar sesión.
6. La pantalla confirma que el cambio se aplicó a los 3 usuarios.
7. El cambio queda registrado en la auditoría con los permisos anteriores y nuevos.

### CA 3 — Validaciones de datos (caso negativo)

**Dado** que intento guardar un rol inválido,  
**cuando** el nombre está vacío, ya existe o no seleccioné ningún permiso,  
**entonces** el sistema rechaza el guardado y muestra un mensaje claro.

**Reglas:**

- Nombre obligatorio; no se permiten solo espacios.
- Nombre único por laboratorio, sin distinguir mayúsculas/minúsculas ni espacios extremos. Ejemplo: `Químico Analista` y `químico analista` se consideran el mismo nombre.
- Debe existir al menos un permiso de submódulo seleccionado.
- El formulario permanece abierto con los datos capturados.
- No se crea ni se modifica el rol.
- Los mensajes se muestran junto al campo o en un resumen de errores accesible.

## Reglas de negocio

| Regla | Descripción |
|---|---|
| Nombre obligatorio | El nombre del rol no puede estar vacío ni contener solo espacios. |
| Longitud | Se propone un mínimo de 2 y un máximo de 60 caracteres. |
| Unicidad | El nombre es único por laboratorio, comparando sin distinguir mayúsculas/minúsculas. |
| Al menos un permiso | Un rol no puede guardarse sin permisos de submódulo. |
| Permisos válidos | Solo se aceptan claves de permiso definidas por el sistema. |
| Aislamiento | Los roles y permisos pertenecen al laboratorio (`tenantId`) y no son visibles para otros laboratorios. |
| Propagación | Los permisos se resuelven desde la relación rol-permiso vigente, no desde una copia estática en el usuario. |
| Auditoría | Cada creación o edición registra usuario, fecha/hora, rol, permisos anteriores y permisos nuevos. |
| Autorización | Solo un usuario con permiso de administración puede crear o editar roles. |
| Integridad | No se puede dejar el sistema sin ningún rol con permiso de administración de usuarios y roles. |

## Matriz de permisos

La matriz de la Figma se implementa con las siguientes claves estables:

| Módulo | Submódulo mostrado | Clave propuesta |
|---|---|---|
| Recepción | Pacientes y órdenes | `recepcion.pacientes_ordenes` |
| Catálogo | Estudios y rangos | `catalogo.estudios_rangos` |
| Toma de muestras | Tubos, etiquetas y rastreo | `muestras.tubos_etiquetas_rastreo` |
| Resultados | Captura de resultados | `resultados.captura` |
| Resultados | Validación y firma | `resultados.validacion_firma` |
| Administración | Usuarios y roles | `administracion.usuarios_roles` |
| Reportes | Ventas y estadísticas | `reportes.ventas_estadisticas` |

**Equivalencias con el plan de pruebas Sprint 4:**

- “Órdenes” → `Recepción → Pacientes y órdenes`.
- “Catálogo de Estudios” → `Catálogo → Estudios y rangos`.
- “Captura de Resultados” → `Resultados → Captura de resultados`.

## Requisitos de interfaz

| Elemento | Comportamiento esperado |
|---|---|
| Encabezado de página | Mostrar “Roles y permisos” y el texto de apoyo de la Figma. |
| Botón “Crear / editar rol” | Abre el panel de creación o edición. Visible solo para usuarios autorizados. |
| Lista “Roles del laboratorio” | Muestra todos los roles del laboratorio, con nombre y cantidad de usuarios. El conteo se calcula desde asignaciones reales. |
| Selección de rol | Al seleccionar un rol se carga su nombre y permisos en el panel de edición. |
| Campo “Nombre del rol” | Obligatorio, con placeholder de ejemplo y texto de ayuda “Nombre libre: usa el de tu puesto real”. |
| Matriz MÓDULO / SUBMÓDULO | Checkboxes accesibles, agrupados por módulo; permiten seleccionar uno o varios submódulos. |
| Mensaje de propagación | Indica cuántos usuarios serán afectados al guardar. |
| Botón “Guardar rol” | Valida, persiste y actualiza la lista. Debe impedir doble envío mientras guarda. |
| Botón “Cancelar” | Descarta cambios y cierra el panel. |
| Mensajes de validación | Claros, junto al campo o en resumen; no se pierden los datos capturados. |
| Estado vacío | Si no hay roles personalizados, muestra un estado vacío con acción para crear el primero. |
| Estado de error | Si falla la carga o el guardado, muestra un mensaje y permite reintentar. |
| Historial | La nota “El historial se conserva en cada cambio” debe ser visible; el detalle se consulta en la bitácora de auditoría. |

## Flujo principal

1. El administrador inicia sesión y abre **Administración → Roles y permisos**.
2. El sistema carga los roles del laboratorio y sus conteos de usuarios.
3. El administrador presiona **Crear / editar rol**.
4. Captura el nombre `Químico Analista`.
5. Marca `Recepción → Pacientes y órdenes` y `Resultados → Captura de resultados`.
6. Presiona **Guardar rol**.
7. El sistema valida los datos, guarda el rol y registra la auditoría.
8. El rol aparece en la lista con `0 usuarios` y queda disponible para la HU 7.2.
9. Posteriormente, el administrador edita el rol y agrega `Catálogo → Estudios y rangos`.
10. El sistema actualiza los permisos de todos los usuarios con ese rol y registra el cambio.

## Flujos alternativos y errores

- **Nombre vacío:** se bloquea el guardado y se muestra “El nombre del rol es obligatorio”.
- **Nombre duplicado:** se bloquea el guardado y se muestra “Ya existe un rol con ese nombre en este laboratorio”.
- **Sin permisos:** se bloquea el guardado y se muestra “Selecciona al menos un permiso”.
- **Permiso inválido o manipulado:** el backend rechaza la solicitud con error de validación.
- **Usuario sin permiso de administración:** la API responde `403` y la UI no muestra la acción de edición.
- **Error de red o servidor:** se conserva el formulario y se ofrece reintentar.
- **Conflicto de edición:** si otro administrador modificó el rol, se informa el conflicto y se recargan los datos.

## Modelo de datos propuesto

> El esquema actual del repositorio no tiene modelos de roles ni permisos; esta HU requiere una migración Prisma.

| Entidad | Campos principales |
|---|---|
| `Role` | `id`, `tenantId`, `name`, `isSystem`, `createdAt`, `updatedAt` |
| `Permission` | `key`, `module`, `submodule`, `description` |
| `RolePermission` | `roleId`, `permissionKey` |
| `RoleAudit` | `id`, `tenantId`, `roleId`, `userName`, `createdAt`, `before`, `after` |
| `User` | Se agrega `roleId` para asignar el rol personalizado, manteniendo compatibilidad temporal con el rol legado. |

Restricciones:

- `Role`: índice único compuesto por `tenantId` + nombre normalizado.
- `RolePermission`: clave compuesta `roleId` + `permissionKey`.
- `RoleAudit`: solo inserción; sin endpoints de edición o borrado.

## API propuesta

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/roles` | Lista roles del laboratorio con conteo de usuarios. |
| `POST` | `/api/roles` | Crea un rol con nombre y permisos. |
| `GET` | `/api/roles/:id` | Consulta el detalle y permisos de un rol. |
| `PUT` | `/api/roles/:id` | Edita nombre y/o permisos y propaga el cambio. |
| `GET` | `/api/permissions` | Catálogo de módulos y submódulos disponibles. |
| `GET` | `/api/roles/audit` | Consulta la bitácora de cambios de roles. |

Todas las rutas deben exigir laboratorio y usuario autorizado. La identidad definitiva depende de la HU 7.5; mientras el proyecto use encabezados, la autorización debe validarse contra el mecanismo vigente y no confiar solo en el rol enviado por el cliente.

## Pruebas

### Casos del plan Sprint 4

- **CP-7.1-H:** crear `Químico Analista` con `Órdenes` y `Captura de Resultados`, asignarlo a un usuario y luego agregar `Catálogo de Estudios`; verificar propagación.
- **CP-7.1-N:** intentar guardar con nombre vacío, nombre duplicado o sin permisos; verificar rechazo y mensajes.

### Pruebas automatizadas mínimas

- Validación de nombre obligatorio, longitud y unicidad normalizada.
- Validación de al menos un permiso.
- Creación y edición de rol con persistencia correcta.
- Propagación de permisos a usuarios asignados.
- Registro de auditoría con valores anteriores y nuevos.
- Aislamiento por laboratorio.
- Rechazo `403` para usuarios sin permiso de administración.
- Pruebas de interfaz: listado, conteos, formulario, checkboxes, estados de carga/error/vacío y mensajes de validación.

## Definition of Done

1. La pantalla **Administración → Roles y permisos** coincide con la Figma y es navegable.
2. Existe la migración de base de datos para roles, permisos y auditoría.
3. La API permite listar, crear y editar roles con validaciones de servidor.
4. El rol creado queda disponible para la asignación de usuarios de la HU 7.2.
5. Los cambios de permisos se propagan sin reasignar usuarios.
6. La auditoría registra creación y edición con usuario, fecha, antes y después.
7. Las validaciones negativas no crean ni modifican roles.
8. Las pruebas unitarias, de integración y de interfaz pasan.
9. La documentación de API y el seed de demo incluyen roles y permisos de ejemplo.
10. No se introducen regresiones en los módulos existentes.

## Riesgos y notas de implementación

- **Dependencia de autenticación:** el repositorio actual resuelve identidad y rol por encabezados. La HU 7.5 debe reemplazar ese mecanismo antes de producción; esta HU no debe profundizar esa deuda.
- **Modelo legado:** `User.role` es un enum fijo. La migración debe convivir con ese campo hasta que la HU 7.2 migre las asignaciones.
- **Propagación real:** no basta con actualizar la UI; el backend debe consultar los permisos vigentes en cada autorización.
- **Auditoría inmutable:** la bitácora de roles debe ser de solo lectura y no exponer `DELETE`/`PUT`.
- **Conteos de usuarios:** deben calcularse por consulta, no almacenarse como texto fijo.
- **Roles del sistema:** si se permite editarlos, debe protegerse el rol administrador para no dejar el laboratorio sin acceso administrativo.
