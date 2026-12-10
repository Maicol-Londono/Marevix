# Marevix, Fase 1, etapa 1: informe de cierre

> Actualizacion 2026-12-10: el hallazgo del rol de plataforma y el riesgo de membresias se trataron en `docs/fase1/cierre_seguridad.md`. Este informe se conserva tal como se entrego el 2026-12-09.

Fecha: 2026-12-09. Alcance autorizado: estructura del repositorio, TypeScript estricto, base local aislada, migraciones locales y pruebas de Prisma/RLS. No se desarrollaron funciones de negocio.

## 1. Resultado

| Condicion de salida | Estado |
|---|---|
| Estructura, Git independiente, TypeScript estricto | Hecho. `npm run typecheck` sin errores en los cuatro paquetes |
| PostgreSQL local real, roles y privilegios | Hecho. PostgreSQL 17.12, cuatro roles con LOGIN, ninguno superusuario ni BYPASSRLS |
| Migraciones locales | Hecho. `0001_schema_v2.sql` aplicada por `marevix_owner`, con control de checksum |
| 60 pruebas de integridad y aislamiento sobre el esquema migrado | **60/60** en PostgreSQL real (antes 60/60 en PGlite) |
| Pruebas de Prisma 1 a 6 y 8 (informe v2, 3.4) | **Correctas** |
| Prueba 7 (pooler en modo transaccion) | **No ejecutada**: no hay PgBouncer en el entorno. Queda abierta |
| Hallazgo | El rol de plataforma lee por rol de base de datos, no por asignacion (seccion 6) |

Esta etapa no queda cerrada del todo: falta la prueba 7 y hay una decision pendiente sobre el hallazgo. La etapa 2 no se inicia sin su aprobacion.

## 2. Entorno y aislamiento

- Repositorio Git independiente con raiz en `MAREVIX`. Rama `main`. No se toco el repositorio padre del escritorio ni otros proyectos.
- Ningun script se conecta a un host que no sea localhost: `assertLocalHost` rechaza cualquier otro, y `prisma.config.ts` hace lo mismo.
- PostgreSQL 17.12 corre **dentro del entorno de trabajo** (maquina virtual de la sesion), en 127.0.0.1:54329, instalado desde los binarios del paquete npm `@embedded-postgres/linux-x64` 17.12.0-beta.19 (la palabra beta es de la etiqueta del paquete, no de PostgreSQL). Binarios y datos estan fuera de MAREVIX y se arrancan por llamada; no hay servicio permanente. No es el PostgreSQL de su Windows.
- Contrasenas generadas al azar en `.env.local` (ignorado por Git, nunca impresas ni en el repositorio).
- La carpeta montada es lenta con miles de archivos (una instalacion de npm excedio 3 minutos). Por eso instale y probe en una copia rapida de la maquina virtual y sincronice **solo el codigo fuente** hacia MAREVIX. `node_modules` no se copio: es de Linux y no serviria en Windows.
- Se uso el permiso de borrado dentro de MAREVIX una vez, para eliminar una instalacion parcial de `node_modules`.

## 3. Configuracion

| Elemento | Version o valor |
|---|---|
| Node (entorno) | 22.23.5 (requisito del proyecto: 22 o superior) |
| TypeScript | 5.9.3 fijado exacto. Opciones estrictas: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax` |
| Prisma, `@prisma/client`, `@prisma/adapter-pg` | 7.10.1 fijado exacto (generador `prisma-client`, adaptador `pg`) |
| `pg` | 8.23.1 fijado exacto |
| `tsx` | 4.23.15 |
| `.npmrc` | `save-exact=true`, `engine-strict=true` |
| Prisma 8 | No se uso. En npm sigue como candidata (8.0.0-rc.42) |

Roles de base de datos (se crean en `scripts/bootstrap.ts`, fuera de las migraciones): `marevix_owner` (solo migraciones), `marevix_app`, `marevix_platform`, `marevix_auth`. Todos con `LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT`. La base es propiedad de `marevix_owner` y cerrada a PUBLIC.

## 4. Capa minima de acceso a datos (`packages/db/src`)

- `createPrisma(role, { database, max })`: cliente Prisma sobre `pg` con el rol de app o de plataforma. El rol dueno no tiene fabrica: solo migra.
- `withTenant(prisma, { clientId, userId }, fn)`: UNA transaccion interactiva con `set_config('app.client_id'|'app.user_id', valor, true)`. Nunca `SET` de sesion. Valida UUID. Anidado con el mismo contexto se une a la transaccion externa; con otro contexto lanza `TenantContextConflictError`.
- `withPlatform(prisma, { userId }, fn)`: igual, sin empresa activa.
- `assertSafeRole(prisma)`: rechaza el arranque si el rol es superusuario, tiene BYPASSRLS, es duena de tablas o puede crear roles o bases.
- Esquema Prisma **minimo**: `Client`, `Campaign`, `ContentBatch`. La fuente de verdad del esquema es SQL.

## 5. Pruebas ejecutadas

Salidas completas: `docs/fase1/salida_60_pruebas.txt`, `docs/fase1/resultado_60_pruebas.json`, `docs/fase1/salida_pruebas_prisma.txt`.

| # informe v2 | Prueba | Resultado |
|---|---|---|
| 1 | El contexto con `set_config` es visible para el cliente de transaccion, y el modelo tipado ve solo la empresa activa | Correcta |
| 2 | 60 peticiones paralelas de dos empresas sobre un pool de 5 conexiones: cada una ve solo lo suyo (conexiones distintas usadas: de 1 a 5) | Correcta |
| 3 | Tras commit o rollback, con una sola conexion, la consulta sin envoltorio ve contexto vacio y cero filas | Correcta |
| 4 | Error dentro de la transaccion revierte; un INSERT con `client_id` ajeno lo rechaza RLS y revierte | Correcta |
| 5 | Anidamiento: mismo contexto se une y revierte junto; otro contexto se rechaza; `SAVEPOINT` conserva el contexto | Correcta |
| 6 | Arranque aceptado con `marevix_app` y `marevix_platform`; rechazado con superusuario, dueno de tablas y rol con BYPASSRLS | Correcta |
| 7 | Pooler en modo transaccion | **No ejecutada** |
| 8 | Migracion con conexion de dueno, idempotente y con deteccion de edicion; las 60 pruebas repetidas | Correcta |
| extra | Con login real como `marevix_app`: no puede `SET ROLE`/`SET SESSION AUTHORIZATION` a otro rol, ni crear tablas, ni desactivar RLS, ni borrar politicas, ni leer `auth.accounts`, ni borrar filas; un contexto falsificado sin membresia ve cero filas | Correcta |
| extra | Con login real como `marevix_platform`: lee las 6 campanas de dos empresas, no puede escribir contenido y no puede asumir otros roles | Correcta |
| extra | `marevix_auth` no lee contenido | Correcta |

Verificacion de que las pruebas muerden: cambie `set_config(..., true)` por `false` (contexto de sesion) y la prueba 3 fallo con "contexto residual tras commit". Revertido.

Sobre la prueba 8: el informe decia "esquema que genere Prisma". Siguiendo la decision aprobada, el esquema lo generan las migraciones SQL y Prisma solo transporta. Las 60 pruebas corren sobre ese esquema. La deriva se controla con checksum de migraciones y con una prueba que lee los modelos de Prisma contra las columnas reales.

## 6. Hallazgos y desviaciones

1. **Rol de plataforma (decision suya).** Las politicas de `marevix_platform` son `USING (true)`: el limite es el rol de base de datos, no `app.user_id`. Con una conexion de ese rol, un `user_id` sin asignacion de plataforma lee igual el contenido de todas las empresas. No es un defecto frente a D16 tal como se aprobo (lectura global; la app ordinaria no puede asumir ese rol, y eso esta probado), pero significa que **la credencial de `marevix_platform` equivale a lectura global** y que la verificacion de `platform_assignments` debe hacerse en el servicio antes de abrir una conexion de plataforma (etapa 3). Opcion de endurecimiento en SQL: exigir en las politicas que `app.user_id` tenga asignacion vigente. No lo implemente: cambia el esquema aprobado.
2. **`prisma db pull` no se pudo ejecutar.** La CLI descarga su motor desde `binaries.prisma.sh`, que el entorno bloquea. No lo eludi. `prisma generate` funciona con `PRISMA_SCHEMA_ENGINE_BINARY` apuntando a cualquier ejecutable, porque en Prisma 7 el cliente usa un compilador WASM y el motor solo hace falta para migrar o introspeccionar. Por eso el esquema Prisma es minimo (tres modelos escritos a mano). En su maquina, con internet normal, `npm run db:generate` funciona sin ese rodeo y `npm run db:pull` permitira introspeccionar el resto.
3. **Las 60 pruebas conservan su cuerpo** (`packages/db/tests/schema_60.mjs`, JavaScript). Cambios solo en la preparacion (base real en vez de PGlite) y en el adaptador (`affectedRows` tomado de `rowCount`). La primera ejecucion dio 57/60 por ese campo; no era del esquema y se corrigio solo en el adaptador.
4. **PostgreSQL de su Windows no se uso.** Si prefieren validar sobre el suyo, el procedimiento esta en el README.

## 7. Riesgos pendientes

| # | Riesgo | Cuando |
|---|---|---|
| R1 | Prueba 7: comportamiento con un pooler en modo transaccion no demostrado | Cuando se decida si hay pooler |
| R2 | Rendimiento de las politicas (consultan membresias por fila): sin medir planes ni tiempos | Antes de volumen real |
| R3 | Integracion con Better Auth y sus pruebas de la seccion 4.4 | Etapa 2 |
| R4 | Un codigo de aplicacion comprometido puede declarar cualquier `user_id`/`client_id` en el contexto; RLS no lo impide | Revision de seguridad de etapa 3 |
| R5 | Membresia indebida: la app podria anadir a cualquier usuario existente. Flujo requerido: invitacion y aceptacion del usuario | Etapa 4 |
| R6 | Un solo servidor de pruebas (17.12): otras versiones de PostgreSQL no probadas | Antes de produccion |
| R7 | Prisma 8 sigue sin version final confirmada; reevaluar cuando lo este | Futuro |
| R8 | Esquema Prisma minimo: los demas modelos quedan por agregar | Etapa 3 en adelante |

## 8. Confirmacion de aislamiento

- No se accedio a produccion ni a ningun servidor.
- No se sincronizo nada con QNAP ni con Qsync y no se escribio ni borro nada fuera de MAREVIX.
- Para verificar la ruta, antes de empezar, liste **solo los nombres de carpetas** (sin contenido) de `C:\Users\pdtco\Desktop` y `C:\Users\pdtco\Qsync`, mediante la herramienta de solo lectura del entorno. No lei ni modifique nada dentro de ellas.
- La unica red usada fue el registro publico de npm, para descargar paquetes.

## 9. Inventario de archivos

Todo lo siguiente esta bajo `MAREVIX` (se excluyen `node_modules`, `.git` y `.env.local`, que no se versionan).

- `.env.example`
- `.gitignore`
- `.npmrc`
- `README.md`
- `apps/web/package.json`
- `apps/web/src/index.ts`
- `apps/web/tsconfig.json`
- `docs/fase0/MAREVIX_Fase0_diagnostico_tecnico.md`
- `docs/fase0/MAREVIX_Fase0_esquema_propuesto.sql`
- `docs/fase0/MAREVIX_Fase0_esquema_v2.sql`
- `docs/fase0/MAREVIX_Fase0_informe_decisiones_v2.md`
- `docs/fase0/MAREVIX_Fase0_pruebas_esquema.mjs`
- `docs/fase0/MAREVIX_Fase0_pruebas_resultado.json`
- `docs/fase1/informe_fase1.md`
- `docs/fase1/resultado_60_pruebas.json`
- `docs/fase1/salida_60_pruebas.txt`
- `docs/fase1/salida_pruebas_prisma.txt`
- `package-lock.json`
- `package.json`
- `packages/core/package.json`
- `packages/core/src/index.ts`
- `packages/core/tsconfig.json`
- `packages/db/migrations/0001_schema_v2.sql`
- `packages/db/package.json`
- `packages/db/prisma.config.ts`
- `packages/db/prisma/schema.prisma`
- `packages/db/scripts/bootstrap.ts`
- `packages/db/scripts/migrate.ts`
- `packages/db/src/client.ts`
- `packages/db/src/env.ts`
- `packages/db/src/guard.ts`
- `packages/db/src/index.ts`
- `packages/db/src/tenant.ts`
- `packages/db/tests/prisma_tenancy.test.ts`
- `packages/db/tests/schema_60.mjs`
- `packages/db/tsconfig.json`
- `packages/ui/package.json`
- `packages/ui/src/index.ts`
- `packages/ui/tsconfig.json`
- `tsconfig.base.json`
