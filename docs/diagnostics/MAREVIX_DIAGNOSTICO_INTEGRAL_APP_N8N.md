# MAREVIX — Diagnóstico integral: aplicación + n8n

Fecha: 2026-12-10. Alcance: diagnóstico exclusivamente de lectura, local, dentro de `C:\Users\pdtco\Desktop\MAREVIX`
(`/mnt/c/Users/pdtco/Desktop/MAREVIX` desde este entorno). No se modificó código, base de datos, migraciones,
configuración ni workflows. No se instalaron dependencias ni se ejecutaron pruebas (ver §9 y §11 sobre esta decisión).

> **Nota sobre ubicación de este archivo.** La carpeta `docs/diagnostics/` no existía cuando se redactó este
> documento; siguiendo la instrucción explícita del encargo ("si la carpeta no existe, documéntalo; no la crees ni
> modifiques el repositorio durante esta tarea"), el documento se dejó temporalmente fuera del repositorio, en
> `/tmp/claude-1000/s/558978771665/scratchpad/MAREVIX_DIAGNOSTICO_INTEGRAL_APP_N8N.md`. El equipo creó después la
> carpeta `docs/diagnostics/`, y este archivo se trasladó aquí a petición explícita, sin otros cambios de contenido.

---

## 1. Resumen ejecutivo

MAREVIX tiene hoy una **base técnica real y cuidadosamente construida** (Fase 0 y Fase 1 cerradas, con cierre de
seguridad adicional) y una **primera interfaz ejecutable**, pero **ninguna función de negocio**: no genera contenido
con IA, no persiste campañas/aprobaciones reales, y no publica nada. La propia aplicación lo declara así en pantalla
("Datos de demostración") y en su `README.md`.

Lo que existe y está probado (según código + evidencia documental de pruebas ya ejecutadas el mismo día):
- Multitenencia con aislamiento por fila (RLS) en PostgreSQL, con roles de base de datos separados y sin `BYPASSRLS`.
- Autenticación con Better Auth (registro público desactivado), sesión y empresa activa siempre resueltas en servidor.
- Un endurecimiento de seguridad real y documentado en tres migraciones sucesivas (0001→0002→0003), cada una motivada
  por un riesgo concreto y demostrado, no hipotético.
- Una interfaz Next.js con 7 pantallas, todas marcando explícitamente qué es real (PostgreSQL) y qué es de ejemplo.

Lo que **no** existe: generación de contenido con IA, campañas/aprobaciones reales en base de datos, invitación de
usuarios, gestión de marcas/conocimiento, versionado real, publicación en redes, y **ninguna automatización n8n
dentro del repositorio autorizado** (ver §6: no se encontró ningún archivo de exportación, documentación ni
referencia a n8n dentro de `C:\Users\pdtco\Desktop\MAREVIX`).

El árbol de trabajo tiene cambios **sin confirmar** (`git status`) además de los tres commits existentes: una
sección completa de ayuda en pantalla ("Guía de usuario", tooltips `?`) y el documento de decisiones aprobadas, que
todavía no están versionados.

## 2. Inventario técnico

| Elemento | Valor / ubicación | Evidencia |
|---|---|---|
| Monorepo | npm workspaces (`apps/*`, `packages/*`) | `package.json:7` |
| Frontend/backend | Next.js 16.5.1 (App Router), React 19.3.1, Server Actions | `apps/web/package.json` |
| Autenticación | Better Auth 1.7.30, esquema propio `auth.*`, sin registro público | `apps/web/src/server/auth.ts` |
| Base de datos | PostgreSQL 17.12 (instalado en el entorno de trabajo, no en el PostgreSQL de Windows) | `docs/fase1/informe_fase1.md` §2 |
| ORM/transporte | Prisma 7.10.1 + `@prisma/adapter-pg`; el esquema fuente de verdad es SQL, no Prisma | `packages/db/prisma/schema.prisma:1-5` |
| Driver SQL | `pg` 8.23.1 | `package.json` de `packages/db` y `apps/web` |
| TypeScript | 5.9.3, modo estricto (`strict`, `noUncheckedIndexedAccess`, etc.) | `tsconfig.base.json` |
| Migraciones | `0001_schema_v2.sql` (667 líneas), `0002_membership_hardening.sql` (40), `0003_platform_policy_hardening.sql` (66) | `packages/db/migrations/` |
| Paquetes del monorepo | `apps/web` (real), `packages/db` (real), `packages/core` (placeholder: `export {}`), `packages/ui` (placeholder: `export {}`) | `packages/core/src/index.ts`, `packages/ui/src/index.ts` |
| Pruebas | 7 archivos de prueba TS + 1 suite de 60 pruebas SQL (`schema_60.mjs`) | `packages/db/tests/` (880 líneas en `*.test.ts`) |
| Automatización n8n | **No encontrada** dentro del repositorio autorizado | ver §6 |
| Git | 3 commits en `main`; árbol con cambios sin confirmar | `git log`, `git status` (ver §9) |

## 3. Estado funcional de la aplicación

### A. Estructura técnica (confirmado por lectura directa)

- `apps/web`: Next.js 16, App Router. Rutas: `/login`, `/` (dashboard), `/campanas`, `/campanas/[id]`, `/contenido`,
  `/contenido/[id]`, `/aprobaciones`, `/configuracion`, `/guia`, `/sin-empresa`, `/api/auth/[...all]`.
- `apps/web/src/server/auth.ts`: construye Better Auth con el rol de BD `marevix_auth` únicamente, `emailAndPassword`
  con `disableSignUp: true`, sin proveedores sociales ni plugins salvo `nextCookies()`. Hook `databaseHooks.session.create.before`
  rechaza crear sesión si `users.status !== 'ACTIVE'` (líneas 61-72).
- `apps/web/src/server/db.ts`: el proceso web solo puede importar `createAppDb` (rol `marevix_app`); nunca el cliente
  Prisma crudo ni el módulo de plataforma. Esto está reforzado por una prueba estática (`no_raw_client.test.ts`, no
  solo por convención).
- `apps/web/src/server/session.ts`: identidad y empresa activa se resuelven **siempre en servidor**, vía sesión de
  Better Auth + lectura RLS de `memberships`/`clients`/`roles`. Nada depende de cookie o cabecera del navegador para
  decidir la empresa.

### B. Interfaz y funcionalidades visibles (recorrido página por página)

| Pantalla | Qué muestra | Real vs. demo | Evidencia |
|---|---|---|---|
| `/login` | Formulario de correo/contraseña; mensaje único de error (no distingue cuenta inexistente de inactiva) | Real (Better Auth) | `src/app/login/actions.ts:9-21` |
| `/` Dashboard | Tarjetas de campañas/adaptaciones/revisión con datos **de ejemplo**; una tarjeta aparte con conteo **real** de `campaigns`/`content_batches` de la empresa activa (hoy en cero, porque no hay servicio que cree campañas reales) | Mixta, etiquetada explícitamente | `src/app/(app)/page.tsx:10-16,74-84` |
| `/campanas`, `/campanas/[id]` | Tabla/detalle de 4 campañas de ejemplo hardcodeadas en `src/demo/data.ts`; botón "Nueva campaña" deshabilitado (`PendingButton`) | 100% demo | `src/app/(app)/campanas/page.tsx` |
| `/contenido`, `/contenido/[id]` | Piezas/adaptaciones/versiones de ejemplo; botón "Generar contenido con IA" deshabilitado; banner explícito "el botón de generación no existe todavía: no se genera nada con IA" | 100% demo | `src/app/(app)/contenido/page.tsx:15-17` |
| `/aprobaciones` | Cola de pendientes/historial de ejemplo; botones Aprobar/Solicitar corrección deshabilitados; banner "ninguna decisión se registra" | 100% demo | `src/app/(app)/aprobaciones/page.tsx:14` |
| `/configuracion` | Datos **reales** de la empresa activa y de la cuenta (lectura RLS); botones "Invitar usuario"/"Conectar canal" deshabilitados con texto explícito de qué falta | Real, de solo lectura | `src/app/(app)/configuracion/page.tsx` |
| `/guia` | Guía de usuario completa (qué es real, qué es ejemplo, roles, pendientes, FAQ) — construida en esta misma rama de trabajo, sin commitear | Documental | `src/app/(app)/guia/page.tsx` |
| `/sin-empresa` | Mensaje cuando el usuario autenticado no tiene membresía activa | Real | `src/app/(app)/sin-empresa/page.tsx` |

**Flujo real que puede ejecutar hoy una persona:** iniciar sesión → ver su empresa activa, su rol y los conteos reales
(en cero) → recorrer pantallas de ejemplo de campañas/contenido/aprobaciones sin poder crear, aprobar ni generar nada
→ ver su información de cuenta/empresa en Configuración → cerrar sesión. Ninguna acción de escritura de negocio está
disponible desde la interfaz; todos los botones que escribirían datos de negocio están deshabilitados (`PendingButton`)
y lo declaran en texto.

### C. Usuarios, empresas y permisos

- **Registro**: deshabilitado (`disableSignUp: true`); verificado además en tiempo de ejecución el 2026-12-10
  (`POST /api/auth/sign-up/email` → 400 `EMAIL_PASSWORD_SIGN_UP_DISABLED`, según `docs/fase1/cierre_plataforma_0003.md:37`).
- **Creación de usuarios/empresas**: no hay flujo de invitación (etapa 4, no construida). Existe únicamente
  `apps/web/scripts/dev-access.ts`, una herramienta de **desarrollo** que crea empresa + usuario + membresía
  `client_admin` a mano, fuera del proceso web, usando la credencial de administrador local de PostgreSQL. Queda
  registrada en `audit_logs` (`dev.access_provisioned`).
- **Roles**: catálogo de 5 roles (`superadmin` de plataforma; `client_admin`, `editor`, `approver`, `viewer` de
  empresa), sembrados por `packages/db/scripts/superadmin.ts`. La guía de usuario (`/guia`) ya advierte: "hoy las
  acciones de edición y aprobación aún no existen en pantalla, así que el rol todavía no cambia lo que puede hacer" —
  es decir, **RBAC funcional (D6) no está implementado en la interfaz**, coincidiendo con el riesgo R2 de
  `cierre_seguridad.md §4.2`.
- **Multiempresa**: el esquema soporta membresías múltiples (`memberships`, único por `(user_id, client_id)`), pero
  la resolución de "empresa activa" en `session.ts` toma la primera membresía activa ordenada por fecha — **no hay
  selector de empresa en la interfaz todavía** para un usuario con más de una membresía activa. Esto es una brecha
  frente a la decisión 4 ("si tiene varias, se lista... para elegir tenant"): el esquema y el backend lo permiten,
  la interfaz no lo ofrece.
- **Suspensión de empresas**: el campo `clients.status` existe y las políticas RLS lo usan (`app_is_member` exige
  `clients.status = 'ACTIVE'`), pero no hay pantalla ni acción para que un superadmin suspenda/reactive una empresa.
  Es decir: el modelo de datos soporta la decisión 3, pero **no hay superficie de administración implementada**.
- **Superadmin / plataforma**: capa separada y auditada (`packages/db/src/platform.ts`, `withPlatform` verifica
  `platform_assignments` + cuenta `ACTIVE` dentro de la misma transacción, antes de ejecutar nada del llamador). El
  alta/baja del primer superadmin es un procedimiento manual fuera de la aplicación
  (`packages/db/scripts/superadmin.ts`, documentado en `docs/fase1/bootstrap_primer_superadmin.md`), diseñado
  explícitamente para que ningún rol de base de datos de la aplicación pueda auto-asignarse ese privilegio.
- **Auditoría**: existe `audit_logs` (de solo anexar, con disparador que bloquea `UPDATE`/`DELETE`), pero su uso real
  hoy se limita a los scripts de desarrollo (`dev.access_provisioned`) y al bootstrap de superadmin
  (`platform.superadmin_granted/revoked`). **Ninguna acción de negocio real la escribe aún**, porque no hay acciones
  de negocio reales.

### D. Base de datos (verificación directa del SQL, no solo de la documentación)

- **Tablas de identidad** (`auth.users`, `auth.accounts`, `auth.sessions`, `auth.verifications`): forma provisional
  pensada para Better Auth; `auth.users` tiene un estado global (`ACTIVE`/`INACTIVE`) separado del estado de la
  membresía por empresa.
- **Catálogos**: `roles`, `permissions`, `role_permissions` (esta última sin uso real todavía: no hay código que la
  consulte fuera del esquema), `channels`, `review_transitions` (tabla de transiciones legales de estado, consultada
  por el disparador `adaptation_guard()`).
- **Núcleo de contenido**: `clients` → `campaigns` → `content_batches` (semana ISO lunes-domingo, `CHECK` sobre
  `isodow`) → `content_items` (pieza conceptual diaria, una por día/lote) → `channel_adaptations` (lo que se revisa
  por canal) → `adaptation_versions` (inmutable, bloqueado por disparador) → `approvals` (decisión humana sobre una
  versión exacta, autor no puede aprobar su propia versión, forzado por disparador `approval_guard()`) →
  `publications` (hecho de publicación, distinto de aprobación, con `CHECK` que ata `PUBLISHED` a tener
  `published_at`).
- **Integridad declarativa y procedural real**: máquina de estados completa de `channel_adaptations` implementada
  en el disparador `adaptation_guard()` (líneas 373-441 de `0001_schema_v2.sql`), que valida transiciones contra
  `review_transitions`, exige aprobación vigente para pasar a `APPROVED`, exige solicitud abierta para
  `CHANGES_REQUESTED`, y bloquea pasar a corrección si ya hay una publicación activa sobre la versión aprobada. Esto
  **no es un modelo aspiracional**: es SQL ejecutable con disparadores `BEFORE INSERT OR UPDATE`.
- **RLS**: habilitado y **forzado** (`FORCE ROW LEVEL SECURITY`, que aplica incluso al propietario de la tabla) en
  las 12 tablas con `client_id` más `clients`, `memberships`, `platform_assignments` y `auth.users`. Política de
  "falla cerrada": si falta `app.client_id`/`app.user_id` en el contexto de la transacción, `app_client_id()`/`app_user_id()`
  devuelven `NULL` y las políticas no devuelven filas.
- **Privilegios por rol de base de datos**: 4 roles con `LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE
  NOREPLICATION NOINHERIT` (`packages/db/scripts/bootstrap.ts:24`); ninguno es propietario de las tablas (la base es
  propiedad de `marevix_owner`, que solo migra). `marevix_app` no tiene `DELETE` en ninguna tabla de negocio (baja
  lógica únicamente); tras la migración 0002 perdió además `INSERT` y `UPDATE(role_id)` en `memberships`.
- **Datos iniciales/seeds**: ninguno vía migración. Los 5 roles de catálogo los siembra `packages/db/scripts/superadmin.ts`
  (`ensureSystemRoles`), no una migración — es decir, una base recién migrada **no tiene roles** hasta que se ejecuta
  ese script o `dev-access.ts`.
- **Esquema Prisma**: deliberadamente mínimo (`Client`, `Campaign`, `ContentBatch`, dos enums) porque `prisma db pull`
  no pudo ejecutarse en el entorno de Fase 1 (bloqueo de red hacia `binaries.prisma.sh`, documentado, no un defecto
  oculto). El resto de tablas existen en SQL pero no tienen modelo Prisma todavía.
- **Diferencia con las necesidades del producto**: faltan tablas/soporte para gestión de marcas múltiples por
  empresa (decisión 5), gestión de conocimiento con sus 5 estados (decisión 6), invitaciones con expiración/uso único
  (decisión 9), y cualquier estructura de "contexto de IA usado en una generación" (parte de la decisión 10). Ninguna
  de ellas aparece en `0001_schema_v2.sql`.

## 4. Estado de seguridad

Metodología: lectura directa de las tres migraciones, de `packages/db/src/*.ts`, y contraste con los hallazgos ya
documentados en `docs/fase1/cierre_seguridad.md` y `docs/fase1/cierre_plataforma_0003.md`. No ejecuté las pruebas
automatizadas yo mismo (ver §9); la evidencia de ejecución citada es la que esos informes registran, fechada el
mismo día 2026-12-10.

| # | Hallazgo | Severidad | Evidencia | Estado |
|---|---|---|---|---|
| S1 | `app.user_id`/`app.client_id` los declara quien usa la credencial de un rol de aplicación; si la credencial de `marevix_platform` se filtra **y** el atacante conoce el UUID de un superadmin activo, puede declararse como él (ya no puede *descubrirlo* por sí mismo: no hay enumeración desde la migración 0003) | **Alto** (residual, documentado) | `0003_platform_policy_hardening.sql` comentario líneas 20-23; `packages/db/src/platform.ts:24-32` (la verificación confía en el `userId` declarado) | Mitigado parcialmente, no resuelto. Pendiente: credencial de plataforma fuera del proceso web (ya cumplido) + capa `packages/core/src/privileged/` (no existe: `packages/core` es placeholder) |
| S2 | RBAC funcional por rol (decisión 6) **no está implementado**: según las concesiones de la migración 0001, cualquier miembro activo de una empresa puede escribir contenido, editar `clients.settings`/`timezone` y anexar `audit_logs`, sin que SQL valide el rol del actor | **Alto** (declarado como no resuelto en `cierre_seguridad.md §4.2`, confirmado aquí leyendo las `GRANT` de `0001_schema_v2.sql:650-656`, que no distinguen por rol de cliente) | `0001_schema_v2.sql:654-656` | No implementado. Responsabilidad prevista de `packages/core` (placeholder) |
| S3 | `platform_assignments` no tiene columna de estado: revocar un superadmin exige `DELETE` de la fila (ya implementado en `superadmin.ts revokeSuperadmin`); mientras la fila existe con cuenta inactiva, ese superadmin sigue viendo el listado de `auth.users` (no el contenido) | Medio | `0003_platform_policy_hardening.sql:62-64`; `cierre_plataforma_0003.md` riesgo 2 | Aceptado como residual, documentado |
| S4 | Selector de empresa activa para usuarios con varias membresías: no implementado en interfaz; `session.ts` toma la primera por antigüedad | Medio (brecha funcional, no fuga de datos: solo se expone la empresa donde el usuario ya es miembro activo) | `src/server/session.ts:28-31` | No implementado |
| S5 | `apps/web/scripts/dev-access.ts` y `dev-reset-password.ts` requieren explícitamente `NODE_ENV !== 'production'` y host local; no imprimen contraseñas; usan entrada oculta de terminal o variable de entorno | Informativo (control positivo, no un hallazgo de riesgo) | `dev-access.ts:40`; `dev-reset-password.ts:53-55` | Verificado por lectura; coincide con el pendiente de revisión de la decisión 12 |
| S6 | Ningún secreto en texto plano fue encontrado en el repositorio: `.env.local` está en `.gitignore`, `.env.example` solo trae nombres de variable, nunca valores | Informativo | `.gitignore` (contiene `.env.local`); `.env.example` (ver §2) | Verificado |
| S7 | `AGENTS.md` en `apps/web` **no es una instrucción de proyecto**: es contenido generado automáticamente por la CLI de Next.js (`next dev`/`next build`) para avisar sobre cambios de API de la propia versión de Next.js; se re-crea solo | Informativo (resuelve la pregunta pendiente de la decisión 12) | Contenido del propio archivo, línea 7 ("Este bloque lo escribe y vuelve a agregar `next dev`") | Verificado |
| S8 | Función `app_is_platform_admin()` fijada con `SECURITY INVOKER`, `search_path = pg_catalog`, sin `SECURITY DEFINER` innecesario, `EXECUTE` revocado de `PUBLIC` y otorgado solo a `marevix_platform` | Informativo (control positivo) | `0003_platform_policy_hardening.sql:26-35` | Verificado |

**Clasificación de aislamiento multi-tenant**: implementado y verificado en el nivel de política SQL (lectura directa
de las políticas `app_select`/`app_update` con `app_is_member(client_id)` en las 10 tablas de contenido). La
verificación por *ejecución* (las 60 pruebas + las de aislamiento con roles reales) está documentada en
`docs/fase1/*` con fecha de hoy, pero yo no la reproduje en esta tarea (ver §9).

## 5. Diagnóstico de n8n

**No se encontró ninguna automatización n8n, archivo de exportación, documentación ni referencia a n8n dentro del
repositorio autorizado** `C:\Users\pdtco\Desktop\MAREVIX`. Búsqueda realizada: por nombre de archivo (`*n8n*`) y por
contenido (`grep -ri n8n`) en todo el árbol del repositorio, excluyendo `node_modules` y `.git`. Cero resultados.

Esto significa que, **dentro del alcance autorizado para esta tarea**, no puedo documentar estructura de nodos,
trigger, ramificaciones, uso de IA, manejo de errores, ni integración con MAREVIX de ninguna automatización n8n,
porque no hay ningún artefacto de ese tipo accesible desde este repositorio.

Aclaración importante de alcance: en sesiones anteriores de este mismo entorno de trabajo existió una automatización
n8n para un cliente distinto (ECOLIA, en el proyecto `motion-architect`, con archivos en
`C:\Users\pdtco\.n8n-files\ecolia\`), pero esa ubicación **está fuera de los límites que este encargo autoriza**
("trabaja únicamente dentro del repositorio local autorizado: `C:\Users\pdtco\Desktop\MAREVIX`"). No la inspeccioné,
ni debo hacerlo sin una autorización separada y explícita que ampliara el alcance a esa ruta. Si la automatización
n8n que el equipo quiere diagnosticar es esa, o es otra que vive en una ruta distinta, se necesita: (a) confirmar su
ubicación exacta, y (b) autorizar explícitamente el acceso de solo lectura a esa ruta en un encargo nuevo.

### A–D (estructura, funcionamiento, integración con MAREVIX, riesgos)

No aplicable: sin evidencia disponible dentro del alcance autorizado. No se puede completar sin acceso a los
archivos reales del workflow.

## 6. Flujo de extremo a extremo

Reconstrucción de lo que existe realmente hoy, paso a paso (numeración del encargo):

| Paso | Existe realmente | Estado |
|---|---|---|
| 1. Entrada del usuario | Sí: `/login` con correo/contraseña | Funcional |
| 2. Selección de empresa/marca | Parcial: la empresa activa se resuelve automáticamente (primera membresía activa); no hay selector si hay varias, y no existe el concepto de "marca" en el esquema | Parcial |
| 3. Entrada de información/solicitud | No: no hay formulario para solicitar generación de contenido | No construido |
| 4. Envío a n8n | No: no hay integración de código entre MAREVIX y ninguna automatización | No construido |
| 5. Procesamiento | No aplica (no hay paso 4) | No construido |
| 6. Intervención de IA | No: ningún código de MAREVIX llama a un proveedor de IA | No construido |
| 7. Generación de resultado | No | No construido |
| 8. Retorno a la aplicación | No | No construido |
| 9. Persistencia | Parcial: el esquema de base de datos para persistir campañas/contenido reales **ya existe y tiene integridad fuerte** (disparadores, RLS), pero nada lo escribe todavía salvo scripts de desarrollo que no tocan campañas/contenido | Esquema listo, sin uso |
| 10. Revisión humana | Interfaz de ejemplo únicamente (`/contenido/[id]`, botones deshabilitados) | Simulado en UI |
| 11. Aprobación o rechazo | Interfaz de ejemplo únicamente; la lógica de aprobación en base de datos (disparador `approval_guard`, autor no puede aprobar su propia versión) **está implementada y lista**, pero nada en la interfaz la invoca | Backend listo, sin UI que lo use |
| 12. Uso posterior del contenido | No: no hay publicación en redes ni ningún paso posterior | No construido |

**No confundir una demo de interfaz con un sistema completo**: lo que hoy puede "ejecutar" un usuario es navegar un
recorrido de ejemplo; lo que la base de datos ya puede *soportar*, si se construyeran los servicios encima, es bastante
más (máquina de estados de revisión, aprobación con restricción de autor, publicación atada a aprobación vigente).
La brecha no está principalmente en el modelo de datos: está en la capa de servicios (`packages/core`, aún
`export {}`) y en la ausencia total de cualquier automatización de generación de contenido.

## 7. Brechas respecto al objetivo de MAREVIX

| Objetivo | Estado | Evidencia |
|---|---|---|
| SaaS multiempresa | Parcial: el modelo y RLS lo soportan; falta selector de empresa en UI y administración de tenants (suspender/reactivar) | §3.C, §3.D |
| Aislamiento entre tenants | Implementado y verificado a nivel de política SQL | §4 |
| Gestión de usuarios y roles | Parcial: catálogo de roles existe; RBAC funcional (quién puede hacer qué según su rol) no está implementado en SQL/servicios; invitaciones no existen | §3.C, S2 |
| Gestión de marcas | No implementado: no hay tabla `brands` ni concepto de marca distinto de `clients` | §3.D |
| Perfil de marca | No implementado | — |
| Gestión de conocimiento aprobado | No implementado (sin tabla ni estados Borrador/Pendiente/Aprobado/Rechazado/Vencido) | — |
| Gestión de campañas | Esquema real y con integridad fuerte; sin servicio que las cree ni interfaz que las persista | §3.D |
| Generación de contenido | No implementado; ni código ni automatización conectada | §5, §6 |
| Adaptación por canal | Esquema completo (`channel_adaptations`); sin generación real que lo alimente | §3.D |
| Versionado | Esquema completo e inmutable (disparador que bloquea `UPDATE`/`DELETE`); sin flujo real que cree versiones | §3.D |
| Revisión humana | Interfaz de ejemplo; lógica de backend lista pero no conectada a escritura real | §6 |
| Aprobación de contenido | Disparador `approval_guard` implementado (autor no puede aprobar su versión); sin UI funcional | §3.D, §6 |
| Registro de contexto usado por IA | No implementado (ninguna tabla lo modela) | — |
| Trazabilidad de generación | No implementado (no hay generación) | — |
| Integración futura con agentes | No implementado; tampoco hay integración n8n accesible en este repositorio | §5 |
| Ampliable sin ser exclusivo de ECOLIA | Cumplido en el diseño: nada en el esquema ni en el código referencia a ECOLIA; `clients` es genérico | §3.D |

## 8. Problemas y riesgos (priorizados)

1. **[Alto, residual documentado]** Contexto de aplicación falsificable por quien posea la credencial de un rol
   (`app.user_id` declarado, no verificado criptográficamente) — S1.
2. **[Alto, no implementado]** RBAC funcional por rol de cliente ausente en SQL: cualquier miembro activo puede
   escribir contenido y auditoría sin distinción de rol — S2.
3. **[Medio]** Sin selector de empresa activa en interfaz para usuarios con múltiples membresías — S4.
4. **[Medio, residual documentado]** Superadmin con cuenta inactiva conserva visibilidad de la lista de usuarios — S3.
5. **[Medio, de alcance]** No se encontró automatización n8n dentro del alcance autorizado: cualquier plan de
   integración "aplicación ↔ n8n" para MAREVIX carece hoy de evidencia sobre qué automatización real existe, si
   alguna — §5.
6. **[Bajo]** `packages/core` y `packages/ui` son placeholders totales (`export {}`): toda la lógica de dominio
   (tenancy, RBAC, auditoría de servicio) y los componentes reutilizables de interfaz están por construirse.
7. **[Bajo]** Prueba P7 (pooler en modo transacción) nunca ejecutada: no hay PgBouncer en el entorno; sin decisión
   tomada sobre si se usará un pooler en producción.
8. **[Informativo]** Árbol de trabajo con cambios sin confirmar (`git status`): la Guía de usuario y el documento de
   decisiones aprobadas no están en un commit todavía — riesgo operativo si se pierde el entorno sin haber hecho
   commit, no un riesgo de seguridad.

## 9. Lo que no pude verificar / incertidumbres

- **No ejecuté las pruebas automatizadas** (`npm run test:db`, las 60 pruebas SQL, las suites TypeScript) en esta
  tarea. Decisión explícita: el propio README advierte que `db:bootstrap` y las pruebas **crean o modifican roles y
  contraseñas `marevix_*` en el servidor PostgreSQL al que se conecten** — es una operación de escritura sobre el
  entorno, no una lectura neutra, y el encargo pedía evaluar primero si una prueba es "segura, local y no
  destructiva" antes de ejecutarla. Dado que ya existe evidencia de ejecución real, completa y fechada el mismo día
  (`docs/fase1/salida_60_pruebas.txt`, `resultado_60_pruebas.json`, `salida_pruebas_ts.txt`, y las descripciones en
  `informe_fase1.md`/`cierre_seguridad.md`/`cierre_plataforma_0003.md`), preferí apoyarme en esa evidencia documental
  más la lectura directa del código (que confirmé coincide línea por línea con lo narrado en esos informes) en vez de
  volver a crear/alterar roles de PostgreSQL por mi cuenta. **Si el equipo quiere que yo mismo ejecute la suite de
  pruebas para verificación independiente, es una decisión que debe autorizarse explícitamente**, entendiendo que
  modificará contraseñas de roles del servidor de PostgreSQL del entorno de trabajo (no de producción).
- No inspeccioné con un navegador real la interfaz (igual que el informe del 2026-12-10, la VM no tiene navegador ni
  acceso de red a su `localhost`); me apoyé en lectura de código de las páginas, no en verificación visual.
- No tengo visibilidad de ninguna automatización n8n dentro del alcance autorizado (§5): no es que n8n "falle o esté
  mal"; es que no hay ningún artefacto que inspeccionar en `C:\Users\pdtco\Desktop\MAREVIX`.
- No pude confirmar en vivo el estado de una instancia de PostgreSQL real en este momento (no intenté conectarme):
  el diagnóstico de base de datos de este documento se basa en el código de migraciones/esquema y en la evidencia de
  ejecución documentada el mismo día, no en una introspección en vivo que yo mismo haya hecho.
- No leí línea por línea los ~880 líneas de las 6 suites de prueba TypeScript; las muestreé y comparé su narrativa
  contra el código de las migraciones 0002/0003, que coincide. Una lectura completa de cada aserción no se hizo.

## 10. Capacidades que ya se podrían aprovechar

- El **esquema SQL con integridad fuerte** (disparadores de máquina de estados, versionado inmutable, aprobación con
  restricción de autor, publicación atada a aprobación vigente) ya está listo para que una capa de servicios escriba
  sobre él sin tener que reinventar esas reglas en TypeScript.
- El **patrón `withTenant`/`withPlatform`** (transacción interactiva + `set_config` local a la transacción, nunca
  `SET` de sesión) es una base sólida y ya probada para cualquier servicio nuevo que necesite aislamiento por tenant.
- La **separación de roles de base de datos con privilegios mínimos** y la verificación de arranque (`assertSafeRole`)
  son reutilizables sin cambios para nuevas tablas/servicios.
- La **convención de pantallas con aviso explícito "Datos de demostración" / `pill-real`** ya establece un lenguaje de
  interfaz consistente para ir reemplazando demo por real pantalla por pantalla, sin tener que rediseñar.

No propongo reutilizar automáticamente nada de esto; documento su estado para que el equipo decida.

## 11. Conclusión técnica

- **¿Qué tenemos realmente?** Una base de datos multiempresa con aislamiento fuerte y reglas de negocio de revisión/aprobación
  ya codificadas en SQL, autenticación funcional sin registro público, y una interfaz que expone ese estado con
  honestidad (marca claramente qué es real y qué es de ejemplo). Tres migraciones de endurecimiento de seguridad
  sucesivas, cada una cerrando un riesgo demostrado, no especulado.
- **¿Qué tan funcional es la demo?** Permite recorrer visualmente el flujo previsto (campaña → pieza → adaptación →
  revisión → aprobación) con datos de ejemplo, y ver datos reales de la propia empresa/cuenta, pero **ninguna acción
  de escritura de negocio funciona desde la interfaz**.
- **¿Qué tan conectada está la aplicación con n8n?** No conectada en absoluto, y no hay evidencia dentro del alcance
  autorizado de qué automatización n8n existe o no para MAREVIX.
- **¿Qué parte del producto ya existe?** El cimiento de datos/seguridad multiempresa, sí. Generación de contenido,
  gestión de marca/conocimiento, invitaciones, RBAC funcional, publicación: no.
- **¿Qué parte todavía es una idea o definición?** Todo lo que depende de `packages/core` (tenancy/RBAC/auditoría de
  servicio) y `packages/ui` (componentes reutilizables), ambos vacíos; toda la integración con generación de IA; y
  cualquier automatización externa (n8n u otra).
- **¿Cuáles son los riesgos más importantes antes de avanzar?** (1) decidir cómo cerrar el riesgo de contexto
  falsificable antes de dar acceso de plataforma a más de una persona; (2) implementar RBAC funcional antes de que
  cualquier usuario de empresa pueda escribir contenido real; (3) definir y, si existe, poner a disposición del
  diagnóstico la automatización n8n real, porque hoy no hay información para evaluar su integración.

## 12. Cierre de la tarea

1. **Inspeccioné**: todo `apps/web/src/**` (páginas, componentes de ruta, server actions, auth, sesión, datos demo,
   API route de auth), `apps/web/package.json`, `apps/web/scripts/*.ts`, `apps/web/AGENTS.md`; las tres migraciones
   SQL completas; todo `packages/db/src/**` (app-db, client exports, env, guard, index, platform, tenant);
   `packages/db/prisma/schema.prisma`; `packages/db/scripts/*.ts` (bootstrap, migrate, superadmin); el listado de
   `packages/db/tests/*` (con muestreo de su narrativa, no lectura íntegra de las ~880 líneas); `packages/core/src/index.ts`
   y `packages/ui/src/index.ts` (placeholders); `README.md`; los documentos de `docs/architecture/decisions/`,
   `docs/fase1/*.md` completos, y `docs/fase1/bootstrap_primer_superadmin.md`; `.env.example`; `git log` y
   `git status` del repositorio.
2. **No pude inspeccionar / fuera de alcance**: cualquier automatización n8n (no hay artefactos dentro del repositorio
   autorizado); una instancia de PostgreSQL en vivo (no me conecté a ninguna); una verificación visual en navegador
   real; el contenido íntegro de `docs/fase0/*` (los leí solo en tamaño/existencia, no línea por línea, porque
   `docs/fase1/*` ya los supera y cita) ni el detalle completo de las ~880 líneas de pruebas TypeScript.
3. **Pruebas que ejecuté yo mismo en esta tarea**: ninguna. Expliqué el motivo en §9: ejecutar la suite real
   modificaría roles/contraseñas de PostgreSQL en el entorno, y ya existe evidencia de ejecución real fechada el
   mismo día que corroboré contra el código. Los únicos comandos que corrí fueron de solo lectura: `ls`, `find`,
   `grep`, `wc -l`, `git log`, `git status`, y lectura de archivos.
4. **Confirmo** que no modifiqué código, no toqué la base de datos, no ejecuté migraciones ni scripts con efecto
   (`bootstrap.ts`, `migrate.ts`, `dev-access.ts`, `superadmin.ts` se leyeron, no se ejecutaron), no instalé
   dependencias, no inspeccioné ni ejecuté ningún workflow de n8n (no hay ninguno dentro del alcance), no accedí a
   producción, QNAP ni Qsync, y no mostré ni copié ningún secreto (no encontré ninguno expuesto; `.env.local` no fue
   abierto por mí porque está en `.gitignore`).
5. No implementé nada.
6. No creé un plan de desarrollo definitivo.
7. No tomé decisiones de arquitectura.
8. No inicié una segunda fase.

Quedo a la espera de instrucciones.
