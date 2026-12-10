# Migracion 0003: endurecimiento de la politica de plataforma

Parte de la auditoria del 2026-12-10 (informe A). Archivo: `packages/db/migrations/0003_platform_policy_hardening.sql`. No edita 0001 ni 0002.

## Que cambia
1. `public.app_is_platform_admin()`: el usuario declarado (`app.user_id`) tiene asignacion `superadmin` y cuenta ACTIVE. `SECURITY INVOKER`, `STABLE`,
   `search_path = pg_catalog` fijo, todas las referencias calificadas, EXECUTE solo para `marevix_platform`. No se uso `SECURITY DEFINER` (no hace falta).
2. Las politicas de `marevix_platform` sobre contenido, auditoria, `clients` y `memberships` pasan de `USING (true)` a `app_is_platform_admin()`.
3. `platform_assignments`: se revocan INSERT y UPDATE a `marevix_platform`; su unica politica es leer **su propia fila** (sin enumeracion, sin autoasignacion).
4. `auth.users`: `marevix_platform` ve su fila, o todas si tiene una asignacion de plataforma; actualizar `status` exige `app_is_platform_admin()`.
   La politica de lectura no llama a la funcion (la funcion lee `auth.users`: eso producia recursion infinita) y solo consulta `platform_assignments`, cuya politica no depende de `auth.users`.
5. Bootstrap del primer superadmin: `docs/fase1/bootstrap_primer_superadmin.md`.

Tambien: `withUser` en `@marevix/db` (resolver las empresas del usuario sin empresa activa; no da acceso a contenido) y `importFileExtension = "ts"` en el generador Prisma
(el cliente generado se resuelve asi tambien con Next.js). Ninguno cambia el aislamiento ni las decisiones aprobadas.

## Pruebas (reales, PostgreSQL 17.12 local, bases desechables)
* `tests/platform_policy_hardening.test.ts` (reemplaza a `platform_policy_proposal.test.ts`): **30/30**. Cubre superadmin activo; usuario sin asignacion; rol ordinario;
  cuenta inactiva; contexto ausente, vacio e inexistente; autoasignacion (INSERT/UPDATE/DELETE por los 4 roles); enumeracion; lectura de `auth.users`;
  recursion (todas las tablas y la vista); privilegios, propietario, `search_path` y EXECUTE de la funcion; imposibilidad de crear objetos que la sombreen;
  atributos y matriz de privilegios de los 4 roles; ausencia de politicas `TO PUBLIC` o `true` para plataforma; bootstrap, auditoria, idempotencia y revocacion.
* `tests/web_boundaries.test.ts` y `no_raw_client.test.ts`: fronteras estaticas del proceso web.
* Suite completa: 60/60 de esquema; 65 correctas, 0 fallidas, 1 omitida (P7, pooler: no aplica) en las pruebas TypeScript; `tsc` sin errores en todos los paquetes.
* Cambios de expectativa justificados en pruebas anteriores: `prisma_tenancy.test.ts` ahora espera tres migraciones aplicadas. Las 60 pruebas de esquema no necesitaron cambios.

## Riesgos residuales (no resueltos por SQL)
1. **Contexto falsificable.** `app.user_id` lo declara quien usa la credencial. Quien robe `MAREVIX_PLATFORM_PASSWORD` **y** conozca el uuid de un superadmin activo puede declararlo
   (la prueba T5 lo deja documentado). Ya no puede descubrirlo con la propia credencial (no enumera asignaciones ni usuarios), ni autoasignarse. Mitigacion: la web no recibe esa
   contrasena (probado estaticamente); falta la capa privilegiada (`packages/core/src/privileged`) y, mas adelante, credencial por sesion o contexto firmado: decision de arquitectura pendiente.
2. Un superadmin con cuenta inactiva conserva la asignacion: no ve contenido, pero si la lista de usuarios (correo, nombre, estado). Revocar la fila lo elimina.
3. La plataforma conserva UPDATE sobre todas las columnas de `clients` y `memberships` cuando el declarado es superadmin activo (sin cambios respecto de 0001).
4. El administrador local de PostgreSQL es la raiz de confianza del bootstrap.

## Aplicacion web: que se verifico
Probado con `next build`/`next start` y `next dev` en Linux (PostgreSQL 17 local, no en Windows):
* `/login` 200; `/` y demas paginas sin sesion redirigen (307) a `/login`.
* Registro publico: `POST /api/auth/sign-up/email` responde 400 `EMAIL_PASSWORD_SIGN_UP_DISABLED`.
* Clave incorrecta 401; login correcto 200; con sesion: `/`, `/campanas`, `/campanas/c1`, `/contenido`, `/contenido/a3`, `/aprobaciones`, `/configuracion` responden 200 y muestran la empresa activa; `/campanas/zzz` responde 404.
* Cuenta desactivada: la misma cookie deja de servir (307 a `/login`) y un nuevo login da 401; reactivada, el login vuelve a funcionar.
* Cookie de sesion falsa: 307 a `/login`. Cabecera `X-Client-Id` y cookie `client_id` ignoradas (la empresa sale de la membresia en el servidor).
* Origen cruzado en el login (`Origin: http://evil.example`): 403.
* El `.env.local` de la web contiene solo 7 variables (sin plataforma, propietario ni administrador).
* **No** se pudo comprobar visualmente en un navegador: la VM no tiene navegador y su `localhost` no es accesible desde su equipo. La verificacion se hizo con peticiones HTTP y lectura del HTML.
