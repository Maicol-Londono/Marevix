# MAREVIX: puesta en marcha local en Windows

Todo es **local**: ningun script se conecta a produccion, a QNAP ni a un host que no sea `127.0.0.1`/`localhost`.
Estado de esta guia: **preparada pero NO ejecutada en Windows** (fue probada en una maquina Linux; ver "Verificacion" al final).

## Requisitos

| Requisito | Detalle |
|---|---|
| Node.js | 22 o superior (`node -v`) |
| PostgreSQL | 16 o superior, **instalado en este equipo** (MAREVIX no lo instala). Un usuario superusuario local (por ejemplo `postgres`) para crear roles y la base |
| Git | para clonar/actualizar el repositorio |
| Navegador | Chrome, Edge o Firefox actuales |

## Pasos

Desde `C:\Users\pdtco\Desktop\MAREVIX` en PowerShell.

**Opcion A, un solo comando** (pregunta el puerto y el usuario/contrasena del administrador de PostgreSQL y hace todo lo del paso 1 al 6):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-windows.ps1
```

**Opcion B, manual:**

1. Copiar `.env.example` a `.env.local` y completar (ver tabla de variables). `.env.local` esta ignorado por Git.
2. `npm install`
3. `npm run db:generate`   (genera el cliente Prisma; ignorado por Git)
4. `npm run db:bootstrap`  (crea los 4 roles y la base `marevix_dev`)
5. `npm run db:migrate`    (aplica `0001`, `0002` y `0003`)
6. `npm run setup:web-env` (crea `apps/web/.env.local` solo con lo que necesita la web)

Despues, en ambas opciones:

7. **Acceso de desarrollo** (no es una funcion de produccion; ver mas abajo):
   ```powershell
   npm run dev:access -- --email SU_CORREO --name "Su Nombre" --company-slug ecolia --company-name ECOLIA
   ```
   Pide la contrasena sin mostrarla (minimo 12 caracteres). Para ademas probar el mecanismo de superadministrador, agregue `--superadmin`.
8. `npm run dev`  y abrir **http://localhost:3000** (use `localhost`, no `127.0.0.1`: el origen debe coincidir con `BETTER_AUTH_URL`).

Para una version compilada: `npm run build` y luego `npm run start` (mismo puerto).

## Variables de entorno

`.env.local` en la raiz (lo usan los scripts de base de datos; **nunca** el proceso web):

| Variable | Para que | Ejemplo / nota |
|---|---|---|
| `PGHOST` | host de PostgreSQL | `127.0.0.1` (cualquier otro se rechaza) |
| `PGPORT` | puerto | `5432` (instalacion normal de Windows) |
| `PG_ADMIN_USER` / `PG_ADMIN_PASSWORD` | superusuario local, solo para `db:bootstrap`, `db:superadmin` y `dev:access` | |
| `MAREVIX_DB_NAME` | base | `marevix_dev` |
| `MAREVIX_OWNER_PASSWORD` | rol `marevix_owner` (solo migraciones) | cualquier valor local aleatorio |
| `MAREVIX_APP_PASSWORD` | rol `marevix_app` (trafico normal, con RLS) | idem |
| `MAREVIX_PLATFORM_PASSWORD` | rol `marevix_platform` (superadmin; **no** lo usa la web) | idem |
| `MAREVIX_AUTH_PASSWORD` | rol `marevix_auth` (solo esquema `auth`) | idem |

`apps/web/.env.local` (lo genera `npm run setup:web-env`; **no** contiene credenciales de plataforma, propietario ni administrador):

| Variable | Para que |
|---|---|
| `PGHOST`, `PGPORT`, `MAREVIX_DB_NAME` | conexion local |
| `MAREVIX_APP_PASSWORD`, `MAREVIX_AUTH_PASSWORD` | roles que usa la web |
| `BETTER_AUTH_URL` | origen de la web (`http://localhost:3000`) |
| `BETTER_AUTH_SECRET` | secreto de sesion, generado al azar y conservado entre ejecuciones |

## Acceso de desarrollo (por que existe y sus limites)

Todavia no existe el flujo de invitaciones (etapa 4) y el registro publico esta deshabilitado a proposito. Para poder entrar y revisar la
interfaz, `npm run dev:access` crea **en su base local** una empresa, un usuario con contrasena y su membresia `client_admin`:

* corre a mano, con el administrador local de PostgreSQL, fuera del proceso web;
* se niega a ejecutarse con `NODE_ENV=production` o contra un host no local;
* no imprime ni guarda la contrasena (se pide sin eco o se toma de `MAREVIX_DEV_PASSWORD`);
* si el usuario ya existe, no cambia su contrasena;
* deja una fila en `audit_logs`.

No hay ninguna ruta de la aplicacion que salte la autenticacion: sin sesion valida, toda pagina redirige a `/login`.

## Que es real y que es demostracion

* **Real (PostgreSQL):** inicio de sesion (Better Auth), usuario y empresa activa, membresia y rol, conteos de campanas y lotes, datos de empresa en Configuracion.
* **Demostracion (en codigo, `apps/web/src/demo/data.ts`):** campanas, piezas conceptuales, adaptaciones por canal, versiones, cola y historial de aprobaciones, indicadores del Dashboard. Cada pantalla con esos datos lleva la advertencia "Datos de demostracion".
* **Pendiente (botones deshabilitados y rotulados "pendiente"):** crear campanas, generar con IA, aprobar, solicitar correccion, invitar usuarios, conectar canales, publicar.

## Problemas frecuentes

* `password authentication failed` al migrar: revise `PG_ADMIN_*` y que PostgreSQL escuche en el `PGPORT` indicado.
* `Falta la variable de entorno ...`: ejecute `npm run setup:web-env` (y reinicie `npm run dev`).
* El inicio de sesion falla desde `http://127.0.0.1:3000` con origen no permitido: use `http://localhost:3000`.
* `npm run db:generate` descarga componentes de Prisma la primera vez: necesita internet en ese paso.

## Verificacion realizada

| Prueba | Donde | Resultado |
|---|---|---|
| Arranque, login, rutas, cuenta inactiva, cookie falsa, registro publico | Linux (VM), `next start`, PostgreSQL 17 local | ver `docs/fase1/cierre_plataforma_0003.md` |
| Arranque en **Windows** | no realizado | **pendiente**: la VM no puede ejecutar comandos en su Windows |
