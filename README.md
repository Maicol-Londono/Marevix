# Marevix

Plataforma multiempresa para generar, revisar y aprobar contenido de redes sociales creado con IA.
ECOLIA es el primer cliente; la arquitectura admite otras empresas. Proyecto nuevo, sin codigo heredado.

Estado: **Fase 1, etapa 1** (estructura, base local, migraciones y pruebas de salida). No hay funciones de negocio todavia.
Informe: `docs/fase1/informe_fase1.md`. Documentos de diseno: `docs/fase0/`.

## Estructura

```
apps/web          aplicacion Next.js (placeholder; llega en la etapa 2)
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
5. `npm run db:migrate`    (aplica `packages/db/migrations/*.sql` como `marevix_owner`)
6. `npm run test:db`       (60 pruebas de integridad/aislamiento + pruebas de Prisma/RLS; usan bases desechables `marevix_test_*`)
7. `npm run typecheck`

## Decisiones que no se cambian sin diagnostico y autorizacion

Prisma 7 fijado; PostgreSQL; RLS, privilegios, triggers e integridad en SQL propio; Better Auth con superficie minima (etapa 2);
versionado y aprobacion por adaptacion a canal; superadministrador con lectura global sin escritura de contenido;
el autor de una version no puede aprobarla; aprobado y publicado son estados independientes.
