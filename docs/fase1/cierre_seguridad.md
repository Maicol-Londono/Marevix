# Marevix, Fase 1: cierre de seguridad

Fecha: 2026-12-10. Alcance: escalada de privilegios en membresias, proteccion de `marevix_platform`, acotar el cliente Prisma crudo y dejar el repositorio listo para la Fase 2. No se implemento ninguna funcion de negocio y no se inicio la Fase 2.

## 1. Cambios y decisiones tecnicas

### 1.1 Membresias: migracion `0002_membership_hardening.sql` (la 0001 no se edito)

Problema demostrado: con solo la migracion 0001, un `viewer` conectado como `marevix_app` podia crear membresias para cualquier usuario existente y cambiar `role_id` (subirse a `client_admin`). Las politicas solo exigian ser miembro de la empresa activa. La prueba de que existia: al aplicar solo la 0001, 6 de las 10 pruebas nuevas de `membership_hardening.test.ts` fallan; con la 0002 pasan todas.

Decision (la mas simple que cierra el riesgo):
- `marevix_app` pierde `INSERT` en `memberships` y `UPDATE (role_id)`. Conserva solo `UPDATE (status)`.
- Unico cambio permitido a la app: **desactivar** (`ACTIVE` a `INACTIVE`), solo si quien llama es **`client_admin` activo** de esa empresa (`app_is_client_admin`), **nunca la propia** membresia (evita dejar la empresa sin administrador), y solo sobre filas activas. Reactivar no se permite.
- Crear membresias, cambiar roles y reactivar quedan para `marevix_platform` hasta que exista el flujo de invitacion con aceptacion del usuario (etapa 4). Asi tampoco se puede agregar a un usuario cualquiera a una empresa desde la app.
- Esto respeta D17 (el administrador de cliente puede desactivar membresias) y no toca otras tablas.

### 1.2 Rol de plataforma

- **Capa de servicio privilegiada** (`packages/db/src/platform.ts`, entrada `@marevix/db/platform`): `withPlatform` comprueba, dentro de la misma transaccion y **antes de ejecutar el codigo del llamador**, que el usuario tiene una fila en `platform_assignments` con el rol de plataforma `superadmin` y cuenta global `ACTIVE`. Si no, lanza `NotPlatformAdminError`. Probado: usuario sin asignacion, `client_admin` de empresa, superadmin con cuenta inactiva (rechazados) y superadmin valido (acceso).
- **Definicion de "vigente":** `platform_assignments` no tiene estado ni fecha de baja y la plataforma no tiene `DELETE`. Por eso "vigente" = asignacion existente + cuenta global activa. Revocar a un superadmin sin desactivar su cuenta exigiria una columna `status` o el privilegio `DELETE` (cambio de tabla, no hecho).
- **La app ordinaria no puede usarlo:** (a) a nivel de base de datos, `marevix_app` no puede `SET ROLE`/`SET SESSION AUTHORIZATION` a otro rol (probado con login real); (b) a nivel de codigo, `@marevix/db` (entrada ordinaria) no exporta nada de plataforma y una prueba estatica falla si otro codigo importa `@marevix/db/platform` fuera de `packages/core/src/privileged/`; (c) la contrasena `MAREVIX_PLATFORM_PASSWORD` solo debe existir en el proceso del servicio privilegiado (requisito de despliegue de la Fase 2).
- **Politica SQL con asignacion vigente: viable, pero NO aplicada.** Cambia el esquema aprobado, asi que queda como propuesta en `docs/fase1/propuesta_politica_plataforma.sql`, evaluada en una base desechable por `platform_policy_proposal.test.ts` (2 pruebas correctas). Al evaluarla aparecio una recursion (la funcion lee `auth.users`, cuya politica dependia de la funcion); el borrador ya la evita dejando abierta la lectura de `auth.users` al rol de plataforma. Sigue sin resolver el caso de una credencial robada que declare a un superadmin real.

### 1.3 Cliente Prisma crudo

- `@marevix/db` expone solo `createAppDb` (con `withTenant`, `assertSafe`, `close`), sin cliente Prisma. `createPlatformDb` solo esta en `@marevix/db/platform`.
- `package.json` de `@marevix/db` define `exports` con esas dos entradas: no se pueden importar rutas internas.
- `tests/no_raw_client.test.ts` escanea `apps/` y `packages/` y falla si algo fuera de `packages/db` usa el cliente crudo, o si algo fuera de `packages/core/src/privileged/` importa la entrada de plataforma. Incluye casos sinteticos que demuestran que el detector detecta. Sin dependencias nuevas (no hay ESLint). Limite: es una comprobacion de texto; no detecta importaciones dinamicas construidas en tiempo de ejecucion.
- `withTenant` no cambio de comportamiento (sus pruebas P1 a P6 siguen en verde).

### 1.4 Entorno local

- Se mantuvo la configuracion. Nueva prueba `local_only.test.ts`: `connectionConfig` (todos los roles) y `prisma.config.ts` rechazan cualquier host que no sea `127.0.0.1`, `localhost` o `::1`, y ningun script crea conexiones sin pasar por `connectionConfig`.
- No se cambiaron contrasenas ni roles fuera del entorno de pruebas autorizado.

## 2. Resultados reales de pruebas (PostgreSQL 17.12, base local desechable)

| Conjunto | Resultado | Evidencia |
|---|---|---|
| 60 pruebas de integridad y aislamiento sobre el esquema migrado (0001 + 0002) | **60/60** | `salida_60_pruebas.txt`, `resultado_60_pruebas.json` |
| Pruebas TypeScript (`tests/*.test.ts`): 31 pruebas en 7 suites | **30 correctas, 0 fallas, 1 omitida** | `salida_pruebas_ts.txt` |
| `npm run typecheck` (TypeScript estricto) | 0 errores | ejecucion del 2026-12-10 |

Desglose de las 31: Prisma/RLS y roles reales (P1 a P7, 3 de aislamiento, 2 de migraciones), membresias (10), plataforma con propuesta (2), estatica del cliente crudo (3), hosts locales (4). La omitida es P7 (pooler).

Dos de las 60 pruebas se **adaptaron** porque codificaban el comportamiento que esta migracion cierra, y no por un fallo: A02 ya no exige politica `INSERT` en `memberships`, y A06 acepta `permission denied` ademas de `row-level security` para el `INSERT` en `memberships` (ahora la app ni tiene el privilegio). El resto del cuerpo no cambio. La prueba de migraciones espera ahora las dos migraciones.

Las salidas `salida_60_pruebas.txt` y `resultado_60_pruebas.json` se regeneraron con esta ejecucion; las de la etapa 1 estan en el historial de Git. `salida_pruebas_prisma.txt` queda como evidencia de la etapa 1 y no se modifica.

## 3. Estado real de los riesgos R1 a R10 del diagnostico

| # | Riesgo | Estado tras este cierre |
|---|---|---|
| R1 | Pooler en modo transaccion sin probar | **No aplicable al entorno actual**: no se decidio usar pooler y no se instalo PgBouncer. No se afirma compatibilidad. La prueba P7 queda omitida con ese motivo. Si se decide un pooler, se prueba P1 a P3 con esa configuracion exacta |
| R2 | Escalada de privilegios en membresias | **Resuelto en SQL y demostrado** (0002 + 10 pruebas). Pendiente: flujo de invitacion (etapa 4) |
| R3 | `marevix_platform` lee por rol de BD | **Mitigado**: verificacion de superadmin en el servicio (probada) y entrada separada. Residual: una conexion directa con la credencial lee todo hasta que se apruebe la politica SQL |
| R4 | Codigo comprometido puede declarar cualquier usuario y empresa en el contexto | **Sin cambios**. RLS no lo impide. Se reduce el uso indebido (R5) pero no el compromiso de la aplicacion |
| R5 | Cliente crudo accesible | **Mitigado** con estructura de modulos, `exports` y prueba estatica. Residual: comprobacion de texto |
| R6 | `withTenant` usa los tiempos por defecto de las transacciones interactivas | **Sin cambios** (no es de seguridad critica) |
| R7 | Tablas `auth.*` provisionales | **Sin cambios**. Se adaptan en la Fase 2 con una migracion nueva al integrar Better Auth |
| R8 | Base ligada al entorno de trabajo | **Sin cambios**. Se documenta abajo lo necesario para una base estable |
| R9 | Rendimiento de las politicas sin medir | **Sin cambios** |
| R10 | Solo PostgreSQL 17.12 probado | **Sin cambios** |

## 4. Riesgos que deben resolverse en la Fase 2

1. **Credencial de plataforma:** separar el despliegue (proceso y variables de entorno) del servicio privilegiado y decidir si se aprueba la politica SQL.
2. **Autorizacion por rol de usuario (D6) no existe aun.** Segun las concesiones y politicas de la 0001, cualquier miembro activo puede escribir contenido y editar `clients.settings`/`timezone`, e insertar en `audit_logs` (sin que el SQL valide quien figura como actor). Esto es lo que RBAC en `packages/core` debe cubrir; **no se demostro con pruebas** en este cierre y se lista para no darlo por resuelto.
3. **Invitaciones** (etapa 4): hasta entonces las membresias las crea plataforma.
4. **Revocar superadmin** sin desactivar la cuenta: requiere `status` en `platform_assignments` o `DELETE`.
5. **Better Auth:** adaptar `auth.*` con una migracion nueva y pasar las pruebas de la seccion 4.4 del informe v2.
6. Prueba de pooler si se decide usar uno; rendimiento de politicas; tiempos de transaccion.

## 5. Preparar una base local estable (cuando se apruebe; no se hizo nada de esto)

1. Instalar PostgreSQL 17 en Windows y comprobar que escucha solo en `127.0.0.1` (`listen_addresses`), con autenticacion `scram-sha-256` en `pg_hba.conf`. No abrir el puerto a la red.
2. Crear un superusuario local solo para desarrollo y poner sus datos en `.env.local` (`PGHOST=127.0.0.1`, `PGPORT`, `PG_ADMIN_USER`, `PG_ADMIN_PASSWORD`) junto con una contrasena distinta para cada rol `MAREVIX_*_PASSWORD`.
3. `npm install`, `npm run db:generate`, `npm run db:bootstrap`, `npm run db:migrate`, `npm run test:db`.
4. Aviso: `db:bootstrap` y las pruebas **crean o modifican los roles `marevix_*` y sus contrasenas** en el servidor al que se conectan (los roles son globales del servidor). Hacerlo solo en un servidor de desarrollo dedicado a Marevix.
5. Las bases `marevix_test_*` son desechables y las pruebas las eliminan; `marevix_dev` no se borra.
6. Respaldo local de `marevix_dev` con `pg_dump` si se acumulan datos de prueba utiles.

## 6. Confirmaciones

- No se accedio a produccion, a QNAP ni a Qsync, y no se sincronizo nada.
- No se instalaron dependencias nuevas ni se cambiaron versiones (se reutilizo la instalacion existente del entorno de trabajo).
- No se escribio ni borro nada fuera de `MAREVIX`. Las pruebas solo se conectaron a PostgreSQL en `127.0.0.1` dentro del entorno de trabajo.
