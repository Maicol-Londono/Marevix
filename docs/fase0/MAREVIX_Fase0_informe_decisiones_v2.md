# MAREVIX — Fase 0: informe actualizado de decisiones y revisión del esquema (v2)

Fecha: 2026-12-09. Estado: **para su revisión. No se escribió código de la aplicación, no se ejecutó ninguna migración ni se tocó ninguna base real.** La etapa 1 no ha comenzado y espera su aprobación. Este informe sustituye al diagnóstico del mismo día en lo que se contradiga; el esquema `MAREVIX_Fase0_esquema_propuesto.sql` queda reemplazado por `MAREVIX_Fase0_esquema_v2.sql`.

## 1. Resumen

- **Esquema v2 listo para revisión**, con sus cinco ajustes. Pasa **60 de 60 pruebas** de integridad y aislamiento en una base PostgreSQL desechable. Para comprobar que las pruebas sirven, rompí el esquema a propósito de seis maneras y cada una hizo fallar las pruebas esperadas (sección 6).
- **D3 (Prisma):** es viable si Prisma solo transporta una transacción con el contexto de empresa y las reglas de aislamiento viven en SQL. No recomiendo el patrón de extensión que envuelve cada consulta. Hay una duda abierta sobre la versión (7 o 8) que no pude cerrar con las fuentes.
- **D4 (autenticación):** recomiendo **Better Auth con superficie mínima**, no autenticación propia y no Auth.js. Su historial de vulnerabilidades en 2026 es largo; la mitigación principal es no activar lo que no necesitamos.
- **Cuatro decisiones nuevas** surgieron al aplicar los ajustes (D15 a D19), más una reconfirmación de D8. Sin D8 y D15 el esquema no queda cerrado.
- Lo que **no** queda validado: comportamiento con un pooler real, concurrencia, rendimiento e integración con Prisma y Better Auth. Está listado en la sección 6.4 como condición de salida de las etapas 1 y 2.

## 2. Estado de las decisiones

| # | Decisión | Estado |
|---|---|---|
| D1, D2, D5, D6, D7, D9, D10, D11, D12, D13, D14 | Según su mensaje | Aprobadas |
| D8 | Incorporar versiones | Aprobada, **pero cambia de forma y pido reconfirmación** (ver 5.3) |
| D3 | Prisma | Revisión en la sección 3; **pendiente de su decisión** |
| D4 | Autenticación | Revisión en la sección 4; **pendiente de su decisión** |
| D15 | La revisión y la aprobación se hacen por adaptación a un canal, no por pieza conceptual | **Nueva, necesita su decisión** |
| D16 | El superadministrador lee el contenido de todas las empresas pero no lo escribe; para actuar dentro de una empresa necesita membresía en ella | Nueva (recomendado) |
| D17 | Un administrador de cliente desactiva la **membresía** de un usuario en su empresa; el estado **global** del usuario lo cambia solo la plataforma | Nueva (recomendado) |
| D18 | Una adaptación aprobada puede volver a "Corrección solicitada" mientras no tenga una publicación activa | Nueva (recomendado) |
| D19 | "Autor" para D10 = quien creó la **versión** que se aprueba (no cualquiera que haya tocado la pieza) | Nueva; ver 5.4 |

## 3. D3: Prisma, RLS, transacciones y conexiones reutilizadas

### 3.1 Qué dicen las fuentes

- La documentación de Prisma 8 describe el patrón: fijar el contexto con `set_config('app.user_id', valor, true)`; el `true` limita el valor a la transacción, y la consulta debe correr en la misma transacción. Advierte que el dueño de la tabla, un superusuario o un rol con `BYPASSRLS` nunca se filtran, que `FORCE ROW LEVEL SECURITY` no forma parte del contrato (va en SQL a mano) y que la migración usa una conexión de dueño distinta de la de la aplicación.
- Con un pooler en modo transacción, los valores fijados con `SET` no persisten entre transacciones. De ahí que `set_config(..., true)` sea la forma segura y un `SET` de sesión no lo sea. Prisma exige modo transacción con PgBouncer, y las migraciones necesitan conexión directa.
- El patrón difundido de extensión (`$allOperations` que abre una transacción por consulta) tiene un costo: el repositorio de demostración de RedwoodJS advierte que esa técnica envuelve cada petición en una transacción en lote y choca con las transacciones explícitas. La extensión oficial de ejemplo de Prisma está publicada "solo como ejemplo y sin garantía". **No pude abrir su README** (el sitio lo bloquea), así que no sé qué advertencias propias trae.
- Las transacciones interactivas de Prisma 7 tienen tiempo máximo de 5 s y espera de 2 s por defecto, y las consultas dentro de `Promise.all` se ejecutan en serie porque comparten conexión.

### 3.2 Versión: duda abierta

La documentación oficial se contradice: una página dice que Prisma 8 es "la versión actual", otra que es candidata a versión final con salida esperada en octubre de 2026, y su registro de cambios de octubre sigue hablando de candidata. Una fuente secundaria dice que ya es estable. **No pude confirmar que haya salido la versión final.** Prisma 7 sigue con soporte (18 meses tras la versión final de 8, según su página de estado). Prisma 8 documenta de forma declarativa RLS, índices parciales y restricciones CHECK; de disparadores, funciones y vistas no encontré nada.

### 3.3 Riesgos y mitigación

| # | Riesgo | Mitigación |
|---|---|---|
| P1 | Una consulta fuera del envoltorio corre sin contexto | Falla cerrada: sin contexto no hay filas (probado en el esquema). Además, regla de lint y prueba que prohíben importar el cliente crudo fuera de `packages/core/db` |
| P2 | Fuga de contexto entre peticiones por conexión reutilizada | Solo `set_config(..., true)` dentro de una transacción interactiva; nunca `SET` de sesión. Prueba de carga con peticiones paralelas de empresas distintas |
| P3 | Costo y tiempo de las transacciones | Una transacción por operación de negocio, corta y sin llamadas de red dentro |
| P4 | La aplicación conecta con un rol que se salta RLS | Verificación al arrancar: la app se niega a iniciar si el rol es superusuario, tiene `BYPASSRLS` o es dueño de las tablas |
| P5 | Reglas que Prisma no modela (disparadores, funciones, vistas, FORCE, roles, privilegios) | Migraciones SQL propias, revisadas, aplicadas por el rol dueño; prueba de deriva entre el esquema y la base |
| P6 | Pooler en modo transacción y sentencias preparadas | Decidir el despliegue; si hay pooler, probarlo en etapa 1 con esa configuración exacta |

### 3.4 Pruebas necesarias antes de dar por bueno Prisma (etapa 1, antes de cualquier función)

1. El contexto fijado con `set_config` es visible para las consultas del cliente de transacción.
2. 50 o más peticiones paralelas de dos empresas: cada una ve solo lo suyo.
3. Tras confirmar o revertir, la siguiente consulta sin envoltorio devuelve cero filas.
4. Un error dentro de la transacción revierte y no deja contexto.
5. Transacción explícita anidada dentro del envoltorio: comportamiento definido y probado.
6. Conexión de la app con el rol restringido; arranque rechazado con un rol con privilegios.
7. Con pooler de transacción (si se usa): repetir 1 a 3.
8. Migración con conexión de dueño; la prueba de las 60 del esquema se repite contra el esquema que genere Prisma.

### 3.5 Recomendación

**Prisma 7 fijado**, con el envoltorio `withTenant` sobre transacción interactiva y RLS, disparadores y privilegios en SQL propio. Reevaluar Prisma 8 cuando su versión final esté confirmada. Si alguna de las pruebas 1 a 8 falla de forma que no se pueda corregir, el plan B es Kysely o Drizzle, que **no investigué**. Pido su decisión sobre la versión.

## 4. D4: Better Auth, Auth.js o autenticación propia

### 4.1 Hechos relevantes

- **Auth.js** pasó al mantenimiento del equipo de Better Auth en septiembre de 2025. Su propio aviso dice que seguirá recibiendo parches de seguridad y correcciones urgentes, y recomienda considerar Better Auth para proyectos nuevos. Varias fuentes secundarias indican que su versión 5 nunca salió de beta.
- **Better Auth** se unió a Vercel, según el anuncio de su propio sitio; una fuente secundaria lo fecha en julio de 2026. Es de código abierto; el cambio de dueño es un riesgo de continuidad que no sé valorar.
- **Historial de seguridad de Better Auth en 2026:** varias vulnerabilidades críticas y altas, entre ellas una que permitía iniciar sesión como otro usuario usando el estado de OAuth como enlace mágico (CVSS 9.1, corregida en 1.7.7), una de aceptación indebida de invitaciones en el plugin de organizaciones, una de omisión de doble factor cuando la caché de cookies estaba activa (corregida en 1.4.9) y una publicación coordinada en noviembre con 12 avisos (versión 1.7.16). La mayoría afecta a funciones que no necesitamos (OAuth, enlaces mágicos, proveedores OIDC, organizaciones, la aplicación móvil, doble factor).
- **Multiempresa:** su plugin de organizaciones trae tablas propias, roles por defecto `owner/admin/member` (los múltiples roles se guardan como texto separado por comas) y la organización activa en la sesión. Se puede personalizar, pero **no encaja con nuestro RBAC** (cinco roles de sistema con permisos en tablas) y es justo el plugin con un aviso de invitaciones.
- **Sesiones:** guardadas en base de datos, 7 días por defecto, revocables una a una o todas. Con la caché de cookies activa, una sesión revocada puede seguir válida en otros dispositivos hasta que expire la caché. La revocación de sesiones al restablecer la contraseña viene **desactivada** por defecto.
- **Cookies:** `httpOnly` y `secure` solo en modo producción (se puede forzar). La documentación **no indica** el valor por defecto de `SameSite`.
- **Límite de intentos:** inicio de sesión por correo: 3 solicitudes cada 10 s; el almacenamiento por defecto es memoria, que su propia documentación considera inadecuado en varios casos; cuenta por IP, lo que exige configurar bien el proxy. Las llamadas internas al servidor no se limitan.
- **Datos:** soporta Prisma, Drizzle y Kysely; permite esquemas distintos de `public`; permite campos adicionales en la sesión (útil para la empresa activa). La contraseña se cifra con scrypt por defecto; se puede cambiar a Argon2.

### 4.2 Comparación

| Criterio | Better Auth (superficie mínima) | Auth.js | Propia |
|---|---|---|---|
| Mantenimiento | Activo; dueño nuevo (Vercel) | Solo parches y urgencias; v5 sin salir de beta | Nuestro |
| Código de seguridad que escribimos | Poco (configuración y reglas de empresa) | Poco, pero su modelo de sesión y su soporte para este caso son limitados | **Mucho**: hash, rotación de sesiones, restablecimiento, límites, anti-enumeración |
| Riesgo de vulnerabilidades heredadas | Alto en 2026, concentrado en funciones que apagaremos | Menor actividad, menos revisión | Cero heredado, pero errores propios probables |
| Encaje multiempresa | Bueno si usamos **solo** núcleo + campo de sesión y nuestras tablas | Flojo | Total |
| Reversibilidad | Alta si el esquema `auth` queda aislado | Media | n/a |

### 4.3 Recomendación

**Better Auth, solo núcleo de correo y contraseña, con autorización y multiempresa propias.** Razones: Auth.js ya no es opción para un proyecto nuevo; escribir autenticación propia carga con las partes donde más fallan los proyectos y no lo justifico mientras exista una librería mantenida. El historial de avisos es el argumento en contra y se mitiga reduciendo superficie y sosteniendo una política de parches, no confiando.

Condiciones de la recomendación:

1. **No activar** OAuth, enlace mágico, OIDC/MCP, claves de API, organizaciones, doble factor, la aplicación móvil ni inicio de sesión por dispositivo. Prueba que enumere los puntos de entrada expuestos y falle si aparece alguno no previsto.
2. **Última versión estable 1.7.x** verificada al iniciar la etapa 2 (no la beta 1.8), fijada con versión exacta, con alertas de avisos de seguridad y un plazo de parcheo acordado.
3. **Caché de cookies desactivada** (revocación inmediata); revocar sesiones al cambiar o restablecer la contraseña; cookies seguras forzadas; `SameSite` fijado explícitamente y verificado.
4. **Límite de intentos con almacenamiento compartido** (base de datos) y proxy configurado para la IP real.
5. **Registro público cerrado.** Su documentación menciona la opción, pero no describe su comportamiento: se verifica con una prueba.
6. **Aislamiento:** Better Auth usa su propio rol de base de datos (`marevix_auth`) y solo ve el esquema `auth`; el resto del sistema solo recibe `user_id` y `active_client_id`. La aplicación verifica la membresía al cambiar de empresa y la base la vuelve a verificar.
7. **Integración por demostrar en la etapa 2:** que Better Auth funcione con un cliente de base de datos y un rol distintos de los del resto de la aplicación, y que el campo de empresa activa en la sesión funcione como asumo (la documentación consultada lo permite, no lo probé).

Si 6 o 7 fallan, la alternativa es autenticación propia, que se presentaría con justificación antes de escribir una línea.

### 4.4 Pruebas de la etapa 2

Inicio de sesión correcto y erróneo con mensaje genérico; límite de intentos con varias instancias; revocación inmediata de una sesión; restablecimiento de contraseña con token de un solo uso, caducidad y revocación de sesiones; atributos de cookies reales (`HttpOnly`, `Secure`, `SameSite`); usuario desactivado sin acceso; cambio de empresa solo con membresía activa; inventario de puntos de entrada; registro público cerrado.

## 5. Esquema v2: los cinco ajustes

El archivo es `MAREVIX_Fase0_esquema_v2.sql`. Cada regla vive en la capa que mejor la hace cumplir: declarativa (claves, CHECK, únicos), disparadores (reglas que SQL no expresa), RLS y privilegios.

### 5.1 Ajuste 1: RLS en todas las tablas multiempresa, lectura y escritura

- RLS activada y **forzada** en las 10 tablas con `client_id`, más `clients`, `memberships`, `platform_assignments` y `auth.users`. Políticas por operación: SELECT, INSERT y UPDATE con `WITH CHECK`. Las tablas de solo anexar (versiones, aprobaciones, auditoría) no tienen política de actualización.
- **Cuatro roles de base de datos**: dueño (solo migraciones), aplicación, plataforma y autenticación. Ninguno es superusuario ni tiene `BYPASSRLS`. La aplicación **no tiene permiso de DELETE en ninguna tabla**: todo es baja lógica.
- Cada política de las tablas de contenido exige tres cosas: la empresa del contexto, que el usuario del contexto sea **miembro activo** de ella, y que la empresa esté **activa**. Si falta el contexto, no hay filas.
- **Cambio respecto a v1:** eliminé la bandera `app.is_superadmin`. Cualquier código con acceso a SQL podía activarla. El superadministrador ahora usa un **rol de base de datos aparte** (`marevix_platform`) con lectura global de contenido y sin escritura sobre él (D16).
- La aplicación ve `auth.users` filtrado (el propio usuario y los miembros de su empresa activa), con cuatro columnas, y no ve contraseñas, sesiones ni verificaciones.
- Permisos finos del RBAC (quién aprueba, quién edita) **siguen en la capa de servicio**, como pidieron. La base garantiza el límite entre empresas y las reglas de integridad, no los permisos por rol.

### 5.2 Ajuste 2: la solicitud apunta a una versión concreta

- La solicitud individual guarda `item_adaptation_id` e `item_version_id`, y una clave foránea compuesta `(adaptación, versión)` impide que la versión sea de otra adaptación o de otra empresa.
- Un disparador exige además que sea la **versión actual**: si otra persona la cambió mientras se escribía la solicitud, se rechaza.
- La solicitud de **lote** guarda una foto de qué versión de cada adaptación afecta (`change_request_targets`), con las mismas garantías. Ese detalle no estaba en su lista de entidades: lo añadí porque sin él "referencia al contenido afectado" no se cumple para un lote.
- La solicitud también registra la versión que la atendió (`resolution_version_id`).

### 5.3 Ajuste 3: pieza conceptual diaria y adaptaciones por canal

| Entidad | Qué es | Reglas |
|---|---|---|
| `content_batches` | Lote semanal | Lunes obligatorio; uno por campaña y semana |
| `content_items` | **Pieza conceptual diaria**: la idea del día | Una por día y lote; la fecha debe caer dentro de la semana del lote |
| `channel_adaptations` | **Adaptación a un canal** de esa pieza | Una por pieza y canal; aquí viven el estado de revisión y la versión actual |
| `adaptation_versions` | Imagen y copy de la adaptación, inmutables | Una versión nueva por corrección |

**Esto cambia D8:** aprobó `content_item_versions`, pero imagen y copy son específicos de cada canal, así que las versiones cuelgan de la **adaptación**. Una campaña semanal sigue teniendo 7 piezas conceptuales; el número de adaptaciones depende de los canales. La pantalla del lote semanal es una cuadrícula día × canal. **Pido reconfirmar D8 en esta forma.**

**D15 (la decisión que cierra este ajuste):** la revisión y la aprobación son por adaptación, porque lo que se publica es la adaptación. Alternativa: aprobar la pieza conceptual completa de una vez. Recomiendo por adaptación; el estado de una pieza conceptual se deriva de sus adaptaciones, igual que el del lote.

### 5.4 Ajuste 4: aprobado no es publicado

- `review_status` no tiene el valor "publicado". La **aprobación** es un registro inmutable sobre una versión exacta (`approvals`). La **publicación** es otra tabla (`publications`) con su propio estado (programada, publicando, publicada, fallida, cancelada).
- Una publicación solo puede referirse a una aprobación **de esa misma versión** (clave foránea compuesta) y, por disparador, solo mientras la adaptación sigue aprobada y esa versión es la actual.
- El estado del lote se calcula por una vista que cuenta por separado adaptaciones aprobadas y publicadas. Una adaptación "programada" no cuenta como publicada.
- **Una aprobación no se traslada a una versión nueva**: crear una versión sobre una adaptación aprobada la obliga a salir de "aprobado" y requiere una aprobación nueva. La aprobación histórica se conserva.
- **D19:** la regla de D10 la implementé así: quien creó la versión no puede aprobarla. No cubre a quien, sin haber creado esa versión, editó antes otra versión de la misma pieza. Si quieren esa regla más estricta, es un cambio pequeño.
- **Máquina de estados** (D18 incluida): las transiciones legales están en una tabla de catálogo; "Revisión posterior a corrección" y "Pendiente" exigen una versión nueva; "Corrección solicitada" exige una solicitud abierta sobre la versión actual.

### 5.5 Riesgo nuevo detectado

La aplicación puede insertar una membresía para cualquier usuario existente en su propia empresa, y con ella ese usuario pasa a ser visible (nombre y correo) para esa empresa. Los identificadores no son adivinables, pero el flujo correcto es **invitación con aceptación del usuario**. No lo implementé; lo señalo para la etapa 4.

## 6. Pruebas de integridad y aislamiento

Archivos: `MAREVIX_Fase0_pruebas_esquema.mjs` (las pruebas) y `MAREVIX_Fase0_pruebas_resultado.json` (resultado). Se ejecutan sobre PGlite, un PostgreSQL real compilado a WebAssembly, en memoria, **dentro de mi entorno de trabajo**: base desechable, sin conexión a ningún sistema suyo. El esquema se aplicó con el rol dueño, como se aplicaría en la realidad. Lo digo expresamente porque pidieron no ejecutar migraciones: no se tocó ninguna base real; si prefieren que no ejecute ni siquiera esto, lo dejo.

### 6.1 Resultado

**60 de 60 correctas**: 35 de integridad (I01 a I35) y 25 de aislamiento (A01 a A25). El anexo A tiene la lista completa.

### 6.2 Qué cubren

| Grupo | Cubre |
|---|---|
| Integridad declarativa | Lunes, único por lote y por día, fecha dentro de la semana, coherencia de empresa, lote y adaptación entre tablas, versión de otra adaptación o empresa |
| Solicitudes | Versión vigente, versión de otra adaptación/empresa (en **dos capas**: con el disparador y solo con las claves), tipos ITEM y BATCH, objetivos de lote |
| Estados y aprobación | Saltos inválidos, aprobación sin versión actual, autor no aprueba (D10), aprobación no trasladable, correcciones, inmutabilidad aun para el dueño |
| Aprobado vs publicado | Estado sin "publicado", publicar solo lo aprobado y vigente, programada no es publicada, estado de lote derivado |
| Aislamiento de lectura | Sin contexto cero filas; con contexto A exactamente A y nada de B, en **todas** las tablas |
| Aislamiento de escritura | INSERT a otra empresa rechazado, UPDATE ajeno sin efecto, mover filas a otra empresa rechazado, sin DELETE, solo anexar |
| Contexto y conexiones | El contexto muere con la transacción, UUID inválido falla, contexto falsificado, usuario en dos empresas, membresía o empresa inactiva |
| Privilegios | Sin acceso a contraseñas ni sesiones, columnas limitadas, no se desactiva RLS, el dueño forzado no ve filas, plataforma solo lee contenido, autenticación sin acceso a contenido |
| Inventario | Ninguna tabla nueva puede quedar sin RLS sin que una prueba falle |
| Flujo completo | Editor crea, aprobador pide cambios, editor corrige, el editor no puede aprobar lo suyo, aprobador aprueba y programa; la otra empresa no ve nada |

### 6.3 Pruebas de las pruebas

Rompí el esquema a propósito en copias y comprobé que las pruebas fallaran:

| Alteración | Pruebas que fallaron |
|---|---|
| Lectura abierta en las tablas de contenido | 10 (A04, A05, A10 a A15, A20, A25) |
| Sin `FORCE ROW LEVEL SECURITY` | A02, A22 |
| Sin la regla del autor | I24, A25 |
| Escritura abierta (`WITH CHECK (true)`) | A06, A11 |
| Sin la clave foránea de versión en solicitudes | I12, I13 (detecta que el disparador por sí solo ya no basta) |
| DELETE concedido a la aplicación | A08 |

### 6.4 Lo que estas pruebas no demuestran

El esquema **no debe considerarse validado** hasta cubrir esto:

- **Conexiones y concurrencia:** PGlite tiene una sola conexión. No prueba un pooler real ni peticiones paralelas. Lo cubren las pruebas P2 y P7 de la sección 3.4.
- **Inicio de sesión con el rol de la aplicación:** en PGlite la sesión es de superusuario, así que no se puede probar que la aplicación no pueda cambiar a otro rol. En un despliegue real el rol de la aplicación inicia sesión directamente y no tiene esa posibilidad; hay que comprobarlo.
- **Rendimiento:** las políticas consultan membresías por fila. No medí planes de consulta ni tiempos.
- **Integración con Prisma y Better Auth:** no se probó. Las tablas del esquema `auth` son una **forma provisional**; la final la genera Better Auth.
- **Versión de PostgreSQL:** PGlite se identifica como PostgreSQL 19.0; la de ustedes puede diferir.
- **Código malicioso en la aplicación:** si el código de la aplicación se compromete, puede declarar cualquier `user_id` y `client_id` en el contexto. RLS protege contra consultas sin filtro y contra errores, no contra ese caso.
- **Permisos finos por rol:** son del servicio y se probarán en la etapa 3.

## 7. Plan de implementación ajustado

| Etapa | Contenido | Condición de salida |
|---|---|---|
| 0 | Su decisión sobre D3, D4, D8, D15 a D19 y ubicación del repositorio | Decisiones firmadas; ubicación fuera de toda sincronización con QNAP verificada |
| 1 | Repositorio, TypeScript estricto, base local, migraciones, **pruebas 1 a 8 de Prisma** y repetición de las 60 del esquema | Todo verde antes de escribir funciones |
| 2 | Autenticación con Better Auth mínima y **pruebas de la sección 4.4** | Todo verde |
| 3 | Tenancy, RBAC y auditoría con pruebas de aislamiento entre dos empresas desde la aplicación | Todo verde |
| 4 a 8 | Igual que en el diagnóstico (clientes y usuarios con invitación, campañas y lotes, revisión, dashboard, cierre) | Sin cambios |

## 8. Lo que necesito de ustedes

1. **D3:** ¿Prisma 7 fijado con SQL propio para RLS, o prefieren esperar a confirmar la versión 8, o evaluar Kysely/Drizzle?
2. **D4:** ¿Better Auth con las siete condiciones de 4.3?
3. **D8 (reconfirmar) y D15:** versiones y aprobación por adaptación a un canal.
4. **D16 a D19:** confirmar o ajustar.
5. La ubicación del repositorio, cuando la verifiquen.

## Fuentes

- Prisma, transacciones: https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions
- Prisma, RLS y roles: https://www.prisma.io/docs/orm/contract-authoring/advanced-postgresql
- Prisma, PgBouncer: https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/pgbouncer
- Prisma, pooler en modo transacción: https://www.prisma.io/docs/postgres/database/connection-pooling
- Prisma, extensiones de ejemplo: https://www.prisma.io/docs/orm/v7/prisma-client/client-extensions/extension-examples
- Demostración de RLS con extensión por consulta: https://github.com/realstandal/redwood-rls-demo
- Prisma, estado de la versión 8: https://www.prisma.io/docs/orm/release-status y https://www.prisma.io/changelog/2026-10-09
- Auth.js se une a Better Auth: https://better-auth.com/blog/authjs-joins-better-auth y https://opencollective.com/nextauth
- Better Auth se une a Vercel: https://better-auth.com/blog/better-auth-joins-vercel
- Better Auth, organizaciones: https://better-auth.com/docs/plugins/organization
- Better Auth, sesiones: https://better-auth.com/docs/concepts/session-management
- Better Auth, correo y contraseña: https://better-auth.com/docs/authentication/email-password
- Better Auth, base de datos: https://better-auth.com/docs/concepts/database
- Better Auth, cookies: https://better-auth.com/docs/concepts/cookies
- Better Auth, límite de intentos: https://better-auth.com/docs/concepts/rate-limit
- Aviso de seguridad de noviembre de 2026: https://vercel.com/ja/kb/bulletin/better-auth-november-2026-security-release
- CVE-2026-114607: https://advisories.gitlab.com/npm/better-auth/CVE-2026-114607/
- CVE-2026-53514: https://advisories.gitlab.com/npm/better-auth/CVE-2026-53514/
- Omisión de doble factor con caché de cookies: https://www.rapid7.com/db/vulnerabilities/cve-2026-67337/

## Anexo A. Resultado de las 60 pruebas

| ID | Qué comprueba | Resultado |
|---|---|---|
| I01 | lote: week_start debe ser lunes | Correcta |
| I02 | lote: un solo lote por campana y semana | Correcta |
| I03 | pieza diaria: fecha fuera de la semana del lote falla | Correcta |
| I04 | pieza diaria: una sola por dia y lote | Correcta |
| I05 | adaptacion: una por pieza y canal | Correcta |
| I06 | adaptacion con client_id distinto al de su pieza falla (FK compuesta) | Correcta |
| I07 | adaptacion con lote distinto al de su pieza falla | Correcta |
| I08 | version con client_id distinto al de su adaptacion falla | Correcta |
| I09 | current_version_id de OTRA adaptacion falla | Correcta |
| I10 | version: autor USER exige created_by | Correcta |
| I11 | solicitud ITEM sin version falla (con disparador y solo con CHECK) | Correcta |
| I12 | AJUSTE 2: solicitud ITEM con version de OTRA adaptacion falla en ambas capas | Correcta |
| I13 | AJUSTE 2: solicitud ITEM con version de OTRO cliente falla en ambas capas | Correcta |
| I14 | AJUSTE 2: solicitud ITEM sobre version NO vigente falla | Correcta |
| I15 | AJUSTE 2: solicitud ITEM sobre version vigente funciona y queda atada a ella | Correcta |
| I16 | solicitud ITEM con lote distinto al de la adaptacion falla | Correcta |
| I17 | solicitud BATCH con campos de ITEM falla; ITEM sin ellos falla | Correcta |
| I18 | solicitud con observaciones en blanco falla | Correcta |
| I19 | lote: objetivos solo para solicitudes BATCH, de ese lote y version vigente | Correcta |
| I20 | membresia con rol de PLATAFORMA falla; asignacion de plataforma con rol de CLIENTE falla | Correcta |
| I21 | maquina de estados: nace PENDING; saltos invalidos fallan | Correcta |
| I22 | APPROVED exige aprobacion de la version actual | Correcta |
| I23 | CHANGES_REQUESTED exige solicitud abierta sobre la version actual | Correcta |
| I24 | D10: el autor de la version no puede aprobarla | Correcta |
| I25 | aprobar una version que no es la actual falla | Correcta |
| I26 | no se aprueba fuera de estados de revision | Correcta |
| I27 | correccion: POST_CORRECTION_REVIEW exige version nueva | Correcta |
| I28 | una aprobacion no se traslada: version nueva sobre APPROVED exige salir de APPROVED | Correcta |
| I29 | versiones, aprobaciones y auditoria son inmutables (aun para el dueno) | Correcta |
| I30 | AJUSTE 4: APPROVED y PUBLISHED son hechos distintos; el estado de revision no tiene PUBLISHED | Correcta |
| I31 | AJUSTE 4: no se publica sin aprobacion ni una version distinta de la aprobada (dos capas) | Correcta |
| I32 | no se publica una version aprobada que ya fue reemplazada | Correcta |
| I33 | con publicacion activa, la version aprobada no vuelve a CHANGES_REQUESTED; sin ella, si | Correcta |
| I34 | solicitud resuelta exige fecha de resolucion | Correcta |
| I35 | estado del lote se deriva de las adaptaciones | Correcta |
| A01 | roles de la aplicacion: ninguno superusuario ni BYPASSRLS | Correcta |
| A02 | AJUSTE 1: toda tabla con client_id tiene RLS activa, FORCE y politicas de SELECT e INSERT | Correcta |
| A03 | AJUSTE 1: ninguna tabla nueva queda fuera del inventario (lista cerrada de tablas sin client_id) | Correcta |
| A04 | sin contexto de empresa, la app no ve ninguna fila de contenido (falla cerrada) | Correcta |
| A05 | con empresa A: ve exactamente las filas de A y ninguna de B, en todas las tablas | Correcta |
| A06 | AJUSTE 1 (escritura): INSERT con client_id de otra empresa es rechazado por RLS | Correcta |
| A07 | AJUSTE 1 (escritura): UPDATE sobre filas de B no afecta nada; mover una fila propia a B falla | Correcta |
| A08 | AJUSTE 1 (escritura): la app no puede borrar nada en ninguna tabla | Correcta |
| A09 | tablas de solo anexar: la app no puede actualizar versiones, aprobaciones ni auditoria | Correcta |
| A10 | conexion reutilizada: el contexto muere con la transaccion (SET LOCAL) | Correcta |
| A11 | contexto falsificado: usuario sin membresia, o miembro de otra empresa, no ve ni escribe | Correcta |
| A12 | usuario en dos empresas: cada contexto muestra solo la suya, nunca la union | Correcta |
| A13 | membresia desactivada o empresa inactiva: sin acceso | Correcta |
| A14 | UUID invalido en el contexto: error, no acceso | Correcta |
| A15 | no existe bandera que abra el aislamiento: app.is_superadmin no concede nada | Correcta |
| A16 | la app no ve sesiones, cuentas ni verificaciones, ni columnas de usuarios fuera de las concedidas | Correcta |
| A17 | usuarios visibles para la app: el propio y los miembros de la empresa activa | Correcta |
| A18 | ajustes de empresa: editable solo settings/timezone de la propia; estado y nombre no | Correcta |
| A19 | auditoria: la app anexa solo la de su empresa; no puede registrar acciones de plataforma | Correcta |
| A20 | vista del estado del lote respeta el aislamiento (security_invoker) | Correcta |
| A21 | la app no puede desactivar RLS ni cambiar politicas | Correcta |
| A22 | FORCE RLS: el dueno de las tablas, sin politica propia, no ve filas | Correcta |
| A23 | plataforma: lee contenido de todas las empresas pero no lo modifica; gestiona empresas; audita | Correcta |
| A24 | la libreria de autenticacion (marevix_auth) no accede a datos de contenido | Correcta |
| A25 | flujo completo con el rol de la app y cambio de usuario (editor -> aprobador -> editor -> aprobador) | Correcta |
