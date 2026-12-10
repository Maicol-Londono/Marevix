# Marevix

Plataforma multiempresa para generar, revisar y aprobar contenido de redes sociales creado con IA.
ECOLIA es el primer cliente; la arquitectura admite otras empresas. Proyecto nuevo, sin codigo heredado.

Estado: **Fase 1 cerrada con cierre de seguridad** (estructura, base local, migraciones 0001 a 0003, pruebas) y una **primera interfaz ejecutable** (login con Better Auth sin registro publico, dashboard, campanas, contenido, aprobaciones y configuracion; con datos de demostracion identificados). No hay funciones de negocio todavia: no se genera contenido con IA ni se aprueba ni se publica nada.
Puesta en marcha en Windows: `docs/SETUP_WINDOWS.md`. Cierre de la politica de plataforma: `docs/fase1/cierre_plataforma_0003.md`.
Informes: `docs/fase1/informe_fase1.md` y `docs/fase1/cierre_seguridad.md`. Documentos de diseno: `docs/fase0/`.

## Estructura

```
apps/web          aplicacion Next.js 16 + Better Auth (primera interfaz; datos de demostracion en src/demo)
packages/core     servicios de dominio: tenancy, RBAC, auditoria (placeholder; etapa 3)
packages/ui       componentes de interfaz (placeholder)
packages/db       acceso a datos: migraciones SQL, Prisma 7 (transporte), pruebas
docs/fase0        diagnostico, esquema v2, informe de decisiones v2, 60 pruebas originales
docs/fase1        informe y resultados de la etapa 1
```

## Requisitos locales

Node 22 o superior, PostgreSQL 17 (o 16+) **solo en localhost**, y un superusuario local para crear roles y bases.

## Puesta en marcha (solo desarrollo local)

1. Copiar `.env.example` a `.env.local` y completar `PG_ADMIN_*` y las cuatro contrasenas de rol (cualquier valor local).
   `.env.local` esta ignorado por Git. Los scripts rechazan cualquier host que no sea localhost.
2. `npm install`
3. `npm run db:generate`   (genera el cliente Prisma en `packages/db/src/generated`, ignorado por Git)
4. `npm run db:bootstrap`  (crea los cuatro roles con LOGIN y la base `marevix_dev`)
5. `npm run db:migrate`    (aplica `packages/db/migrations/*.sql` como `marevix_owner`; las migraciones aplicadas no se editan: los cambios van en una nueva)
6. `npm run test:db`       (60 pruebas de integridad/aislamiento + pruebas de Prisma/RLS; usan bases desechables `marevix_test_*`)
7. `npm run typecheck`

## Decisiones que no se cambian sin diagnostico y autorizacion

Prisma 7 fijado; PostgreSQL; RLS, privilegios, triggers e integridad en SQL propio; Better Auth con superficie minima (etapa 2);
versionado y aprobacion por adaptacion a canal; superadministrador con lectura global sin escritura de contenido;
el autor de una version no puede aprobarla; aprobado y publicado son estados independientes.

## Acceso a datos (reglas)

- El codigo ordinario usa `createAppDb` de `@marevix/db` y solo puede consultar con `withTenant` (transaccion con empresa y usuario fijados para RLS). No hay cliente Prisma crudo fuera de `packages/db`.
- Las operaciones de superadministrador usan `@marevix/db/platform`, solo desde `packages/core/src/privileged/`, y verifican una asignacion vigente de superadmin. La contrasena de `marevix_platform` solo debe existir en ese servicio.
- `npm run test:db` incluye una prueba estatica que hace cumplir estas reglas.
