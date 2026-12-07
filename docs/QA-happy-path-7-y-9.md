# Verificación de happy paths — HU 7.1–7.6 y 9.1

Fecha: 2026-12-05. Entorno local con MySQL y datos demo de Laboratorio Santa Lucía.
Frontend: http://localhost:5173. Backend: http://localhost:4000.

## Resultado observado

| HU | Verificación realizada | Alcance pendiente |
| --- | --- | --- |
| 7.1 | Creación del rol `QA Happy Path 0512`; asignación al usuario nuevo; cambio de recepción a reportes; posterior inicio de sesión muestra exclusivamente Reportes → Ventas. | Propagación con dos usuarios y con sesiones abiertas no probada manualmente. |
| 7.2 | Creación de `qa.happy.0512`, contraseña confirmada, rol personalizado y Clínica Central; inicio de sesión correcto con menú según permisos. | Existe un fallo automático en la expectativa del menú y otro en permisos de consulta de sucursales. |
| 7.3 | Asignación de Clínica Central y Clínica Norte; ambas aparecen al iniciar sesión; acceso comprobado en Norte y posteriormente Central. | No se registraron operaciones del empleado en ambas sucursales. |
| 7.4 | Captura TSH 2.5 y corrección a 2.6 sin motivo; cobro de $455; los tres eventos aparecen en auditoría con usuario, hora y sucursal. API de integridad devolvió `integra: true` y `protegidaEnBaseDeDatos: true`. | No se intentó borrar historial ni se realizó una auditoría completa de seguridad. |
| 7.5 | Inicio de sesión con administrador y empleado nuevo; selección de sucursal y panel correspondiente al permiso vigente. | No se evaluaron todas las medidas de seguridad de autenticación. |
| 7.6 | Desactivación del empleado de QA con motivo; listado conserva cuenta Inactiva; intento de autenticación por API devuelve 401. | El empleado de QA no tenía operaciones clínicas/financieras; conservación de ese historial cubierta por pruebas automáticas, no por este recorrido manual. |
| 9.1 | Vistas diaria, semanal, mensual y anual; filtros por sucursal/método; Excel y PDF descargados y leídos correctamente. | No se hizo conciliación independiente de toda la base de datos. |

## Instrucciones ajustadas a la interfaz real

1. **Acceso:** abrir `/login`. Administradora demo: `laura.mendez@santalucia.demo`, contraseña `softlab2026` (solo desarrollo).
2. **Roles:** Administración → Roles y permisos → Crear / editar rol. Escribir nombre, marcar permisos y Guardar rol. Para editar, seleccionar el rol en el listado.
3. **Usuarios:** Administración → Usuarios → Nuevo usuario. Completar nombre, usuario, contraseña y confirmación; seleccionar rol y sucursal; Crear usuario.
4. **Multisucursal:** Administración → Acceso por sucursal → Editar acceso del empleado. Marcar sucursales, elegir principal si corresponde y Guardar acceso. Cerrar sesión e ingresar como empleado; seleccionar sucursal y Entrar al panel.
5. **Permisos:** el permiso Pacientes y órdenes habilita Nueva orden, Cobro de la orden, Corte de caja y Entrega de resultados. No existe un permiso independiente de Cobros en el formulario observado.
6. **Auditoría de resultados:** Resultados → Captura de resultados → Capturar una orden. Guardar un valor ficticio. Si ya no hay pendientes, volver a abrir la URL de la orden; en Resultados guardados, Modificar → nuevo valor → Guardar cambio. Abrir Bitácora del resultado y comprobar antes/después, usuario, hora y sucursal.
7. **Auditoría de cobros:** abrir una orden válida mediante `/ordenes/cobro?orden=ID` o continuar al cobro desde una nueva orden. Registrar pago y comprobarlo en Administración → Bitácora de auditoría. El enlace de menú sin ID intenta abrir la orden 1 y falló con 404 en esta base.
8. **Desactivación:** Administración → Usuarios → Desactivar en la fila del empleado. Escribir Motivo (obligatorio) → Desactivar usuario. No se realiza mediante un selector de estatus. Intentar iniciar sesión con la cuenta desactivada.
9. **Reportes:** Reportes → Ventas. Elegir Sucursal, Rango y Método de pago; los filtros se aplican automáticamente. Cambiar entre Diario, Semanal, Mensual y Anual. Exportar a Excel, esperar a que termine y después Exportar a PDF.

## Evidencia de reportes

Antes del cobro adicional de QA, el reporte de todas las sucursales del 2026-01-01 al 2026-12-05 mostró:

- Efectivo: $1,955.00.
- Tarjeta: $1,620.00.
- Transferencia: $1,383.00.
- Total: $4,958.00; 18 órdenes.
- Filtro Clínica Central + Efectivo: $1,775.00.
- Excel y PDF contienen los mismos totales de la pantalla.
- El cobro posterior de $455 modifica los reportes futuros; los importes anteriores son una fotografía previa a ese movimiento.

## Pruebas automáticas ejecutadas

| Comando | Aprobadas | Fallidas | Omitidas |
| --- | ---: | ---: | ---: |
| backend: `npm test` | 229 | 0 | 3 |
| backend: `npm run test:nest` | 147 | 2 | 3 |
| backend: `npm run test:screens` | 51 | 0 | 0 |
| backend: `npm run test:hu` | 9 | 0 | 0 |
| frontend: `npm test` | 150 | 1 | 11 |

`test:all` se detuvo al fallar test:nest; screens y hu se ejecutaron posteriormente por separado.
Frontend se repitió después de instalar dependencias, con el mismo resultado.

Fallos:

- `backend/src/modules/usuarios/usuarios.plan-pruebas-sprint4.spec.ts`: un administrador sin permiso de recepción recibe 403, en lugar de 200, al consultar `/api/branches`.
- Mismo archivo: usuario duplicado sin rol devuelve solamente error de rol; la prueba espera ambos errores.
- `frontend/src/features/usuarios/__tests__/Usuarios.plan-pruebas-sprint4.test.tsx`: espera Pacientes y Cobros como dos enlaces; el menú implementado no coincide.

## Preparación y datos modificados

- Se inició backend con `npm run dev` y frontend con `npm run dev -- --host 0.0.0.0`.
- La base existente se conservó: no se ejecutó reset ni seed destructivo.
- La pantalla de bitácora estaba bloqueada por una dependencia declarada ausente (`jspdf-autotable`). Se ejecutó `npm install --no-package-lock` en frontend y se reinició Vite; la pantalla abrió correctamente.
- No se modificó código funcional.
- Quedan el rol `QA Happy Path 0512` y el usuario `qa.happy.0512` (Inactivo).
- En la orden demo ID 150, folio ORD-20261201-0010, se capturó TSH 2.5 y se corrigió a 2.6; se agregó un pago de $455 en efectivo, dejando saldo cero.
- En la confirmación de desactivación apareció el rol base Recepcionista en vez del nombre personalizado; el listado sí mostró el nombre personalizado.

Conclusión: los recorridos principales comprobados funcionan con los ajustes descritos, pero no corresponde declarar todas las historias aprobadas al 100 %: hay tres pruebas fallidas y verificaciones manuales pendientes.
