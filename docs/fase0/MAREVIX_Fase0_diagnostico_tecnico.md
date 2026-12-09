# MAREVIX — Fase 0: diagnóstico técnico para revisión

Fecha: 2026-12-09. Estado: **propuesta para aprobación. No se ha creado código, base de datos ni configuración.** No se accedió a producción ni a QNAP.

## Resumen

- La carpeta `MAREVIX` del equipo está **vacía**. No hay código, `package.json` ni base de datos que reutilizar: Marevix parte de cero.
- Lo único existente cerca es el ERP TRESSER2 (JavaScript, Express, PostgreSQL, React). No encaja con el requisito de TypeScript y su backend vive en una carpeta sincronizada con QNAP. Recomiendo **no construir Marevix dentro del ERP**.
- Propongo un monorepo nuevo y aislado: Next.js + TypeScript + PostgreSQL, sesiones propias en base de datos, RBAC con permisos por rol y aislamiento por empresa en dos capas (servicio + RLS de PostgreSQL).
- Hay 14 decisiones que necesitan su aprobación antes de implementar (sección 9). La columna "Bloquea" indica qué parte no puede avanzar sin ellas; varias cambian el esquema.

## Alcance de esta investigación

| Qué | Cómo | Límite |
|---|---|---|
| Carpeta `MAREVIX` | Listado en el equipo | Vacía |
| ERP y trabajo previo de ECOLIA | Lectura de extractos de los 12 documentos del proyecto (auditoría técnica del 3-dic, modelo de datos Fase 2, Fase 3 y Fase 4) | **No volví a inspeccionar el código del ERP**; lo que digo de él es lo que esa auditoría registró |
| Esquema SQL propuesto | Verificado con el analizador de sintaxis de PostgreSQL (35 sentencias) | **No se ejecutó en un servidor**; las FK compuestas, los CHECK y la política RLS están sin probar en datos |

## 1. Arquitectura actual

No existe arquitectura de Marevix. Contexto relevante:

| Sistema | Qué es | Relación con Marevix |
|---|---|---|
| ERP TRESSER2 | Backend Node 22 + Express 4 + `pg` (SQL directo, sin ORM) con ~100 routers; frontend React 19 + Vite + Tailwind 4, en JavaScript. Navegación por estado de React, no por rutas. Sin marketing ni IA | Sin relación funcional |
| Prototipo `Marketing IA` (Google Sheets) | Prototipo de permisos con datos ficticios, cerrado con limitaciones en Fase 3 | Fuente de ideas, no de código |
| Flujo IA de Fase 4 | Diseño en papel; la prueba ciega sigue pendiente | Fuera de la Fase 0 |

## 2. Tecnologías identificadas

En Marevix: ninguna. En el ERP: Express, `pg`, JWT con refresh, React, Vite, Tailwind, axios; sin TypeScript, sin Zod/Joi, sin ORM, `react-router-dom` instalado pero sin uso.

**Evaluación:** el ERP no sirve de base. No tiene TypeScript (requisito de ustedes), su RBAC es por módulo y no por empresa, su validación es manual por ruta, y tocarlo implica la carpeta sincronizada con producción. Lo único que conviene conservar es la familiaridad del equipo con React y Tailwind.

## 3. Componentes reutilizables

| Componente | Reutilizar | Motivo |
|---|---|---|
| Código del ERP (auth, RBAC, componentes) | No | JavaScript, acoplado al esquema del ERP, riesgo de producción |
| Ideas del modelo de Fase 2: versiones inmutables, aprobación sobre una versión exacta, una aprobación no se traslada entre versiones, baja lógica | Sí, como criterio de diseño | Ya estaban razonadas; ver D8 y D9 |
| Reglas de la revisión puntual (R9: el autor no debería aprobar su propia versión) | Sí, como decisión D10 | Sigue sin decidirse |
| Jerarquía de entidades, holding, accesos compartidos de conocimiento entre empresas | **No en Fase 0** | La Fase 0 pide aislamiento estricto entre empresas; mezclarlo ahora complica el RBAC. Ver D5 |

## 4. Riesgos detectados

| # | Riesgo | Gravedad | Mitigación propuesta |
|---|---|---|---|
| R1 | **Fuga entre empresas** por una consulta sin filtro de `client_id` | Alta | Contexto de empresa obligatorio en la capa de servicio + RLS en PostgreSQL + FK compuestas `(client_id, id)` + pruebas automáticas de aislamiento |
| R2 | Superadministrador con acceso total sin trazabilidad | Alta | Toda acción cross-empresa a `audit_logs`; permisos de plataforma separados de los de empresa |
| R3 | Permisos solo en el frontend | Alta | Verificación en la capa de servicio del backend; el frontend solo oculta |
| R4 | Contraseñas y sesiones | Alta | `argon2id`; token de sesión opaco con solo el hash guardado; cookie `HttpOnly`, `Secure`, `SameSite`; limitación de intentos |
| R5 | Colisión con producción o QNAP | Alta | Repo fuera de carpetas sincronizadas; PostgreSQL en contenedor local; sin credenciales del ERP. **Pregunta: ¿`C:\Users\pdtco\Desktop\MAREVIX` está dentro de alguna tarea de sincronización?** |
| R6 | Transiciones de estado inválidas o concurrentes (dos revisores a la vez) | Media | Máquina de estados en un solo lugar; actualización condicional por estado y versión; registro en auditoría |
| R7 | Imágenes: dónde y cómo se guardan | Media | Interfaz de almacenamiento abstracta; en Fase 0 solo datos de demostración; guardar la clave, no URLs públicas |
| R8 | Semana y zona horaria ambiguas (¿lunes a domingo?, ¿hora de Bogotá?) | Media | Semana ISO (lunes); zona horaria por empresa; fechas de publicación como `date` |
| R9 | Datos reales de ECOLIA en una fase de demostración | Media | Solo datos ficticios hasta aprobar lo contrario |
| R10 | Deriva del alcance hacia IA, publicación o integraciones | Media | Dejar puntos de enganche (estados, `change_requests`, auditoría) sin implementar motor |

## 5. Estructura de módulos propuesta

Monorepo nuevo, sin dependencias del ERP:

```
marevix/
  apps/web/                  # Next.js (App Router) + TypeScript
    app/(auth)/login ...
    app/(app)/dashboard ...
  packages/
    db/                      # esquema, migraciones, seeds de demostración
    core/                    # servicios de dominio (la única capa que toca la base)
      auth/  tenancy/  rbac/  clients/  users/
      campaigns/  content/  change-requests/  audit/  storage/
    ui/                      # componentes de interfaz
  docs/
```

Reglas de arquitectura: toda lectura o escritura pasa por `core` con un contexto `{usuario, empresa activa, permisos}`; ninguna página ni endpoint consulta la base directamente; cada operación de servicio declara el permiso que exige.

## 6. Esquema de base de datos propuesto

DDL completo en `MAREVIX_Fase0_esquema_propuesto.sql` (borrador, no ejecutable contra bases existentes).

| Entidad | Claves e ideas principales |
|---|---|
| `clients` | `slug` único; `status`; `timezone`; `settings jsonb` (configuración propia) |
| `users` | Correo único sin distinguir mayúsculas; `password_hash` nulo si es invitado; `platform_role_id` opcional (superadministrador) |
| `memberships` | `(user_id, client_id)` único; un rol de empresa por membresía. Permite varias empresas por usuario |
| `roles` / `permissions` / `role_permissions` | Rol con `scope` PLATFORM o CLIENT; permisos como claves (`content:approve`) |
| `user_sessions` | Hash del token, empresa activa, expiración, revocación |
| `password_reset_tokens` | Solo preparación; sin envío de correo en Fase 0 |
| `channels` | Catálogo ampliable de redes (no enumerado fijo) |
| `campaigns` | `client_id`; fechas con CHECK; `UNIQUE (client_id, id)` para FK compuestas |
| `content_batches` | Un lote por `(campaña, lunes de la semana)`. **El estado del lote se calcula de sus piezas**, no se guarda |
| `content_items` | `UNIQUE (lote, fecha, canal)`; estado de revisión; versión actual |
| `content_item_versions` | **Adición a su lista (D8):** cada corrección crea una versión; la solicitud apunta a la imagen exacta vista |
| `change_requests` | `type` ITEM/BATCH; CHECK que obliga `content_item_id` solo en ITEM; solicitante, notas obligatorias, estado |
| `audit_logs` | Solo anexar (bloqueo por trigger); `client_id` nulo = acción de plataforma |

**Aislamiento multiempresa:** `client_id` en todas las tablas de contenido; FK compuestas que impiden que una pieza apunte a un lote de otra empresa; RLS con `app.client_id` fijado por transacción; el superadministrador pasa por una vía explícita y auditada. **Pendiente de validar:** ni las FK compuestas ni la política RLS se han probado sobre una base real.

**Estados de la pieza y transiciones propuestas:**

| Desde | Hacia | Quién (permiso) |
|---|---|---|
| Pendiente de revisión | Aprobado | Aprobador (`content:approve`) |
| Pendiente de revisión | Corrección solicitada | Aprobador / Editor (`content:request_changes`) |
| Corrección solicitada | En proceso de corrección | Sistema o Editor (en Fase 0, manual) |
| En proceso de corrección | Revisión posterior a corrección | Sistema o Editor al subir nueva versión |
| Revisión posterior a corrección | Aprobado / Corrección solicitada | Aprobador |
| Aprobado | Pendiente de revisión | Solo si cambia la pieza (nueva versión) |

Matriz inicial de roles (a confirmar en D6): **Visualizador** consulta; **Editor** crea y edita campañas y piezas y solicita cambios; **Aprobador** aprueba o solicita cambios; **Administrador de cliente** gestiona usuarios y configuración de su empresa; **Superadministrador** gestiona empresas y ve el conjunto.

## 7. Rutas e interfaces propuestas

| Ruta | Pantalla | Permiso mínimo |
|---|---|---|
| `/login`, `/recuperar` (solo maqueta) | Acceso | Público |
| `/dashboard` | Resumen de la empresa activa; vista global para superadministrador | `dashboard:view` |
| `/clientes`, `/clientes/[id]` | Gestión de empresas | `clients:manage` (plataforma) |
| `/usuarios`, `/usuarios/[id]` | Listado, alta, edición, activación, rol, actividad | `users:manage` |
| `/roles` | Roles y permisos (lectura en Fase 0; edición diferida, D7) | `roles:view` |
| `/campanas`, `/campanas/[id]` | Campañas | `campaigns:view` |
| `/campanas/[id]/semana/[lunes]` | Lote semanal: grilla de 7 días por canal y estado | `content:view` |
| `/contenido/[id]` | Detalle de pieza: imagen, copy, fecha, canal, estado, historial | `content:view` |
| `/correcciones` | Panel de solicitudes de cambio (por pieza y por lote) | `changes:view` |

Todas con estados de carga, vacío y error, diseño responsive y datos de demostración. API interna con validación de entrada (esquemas compartidos) y errores uniformes. Interfaz en español.

## 8. Plan de implementación por etapas

| Etapa | Contenido | Criterio de salida |
|---|---|---|
| 0 | Aprobación de decisiones (sección 9) | Decisiones firmadas |
| 1 | Repositorio, TypeScript estricto, lint, PostgreSQL local en contenedor, migraciones, seeds ficticios | Arranca con una orden; sin tocar nada externo |
| 2 | Autenticación y sesiones; rutas privadas; cierre de sesión | Pruebas de login, expiración y revocación |
| 3 | Tenancy + RBAC + auditoría (núcleo de seguridad) | **Pruebas automáticas de aislamiento entre dos empresas** y de permisos negados |
| 4 | Clientes y usuarios (administración) | CRUD con permisos y auditoría |
| 5 | Campañas, lotes, piezas, versiones (datos de demostración) y vistas | Lote semanal navegable en las dos empresas de prueba |
| 6 | Revisión de piezas y solicitudes de cambio | Todas las transiciones probadas, inválidas rechazadas |
| 7 | Dashboard (empresa y global) | Cifras coinciden con los datos |
| 8 | Endurecimiento y entrega: revisión de seguridad, accesibilidad básica, documentación | Informe de cierre de Fase 0 |

Cada etapa termina con un informe breve y se detiene a esperar su visto bueno antes de la siguiente.

## 9. Decisiones que requieren aprobación

| # | Decisión | Mi recomendación | Bloquea |
|---|---|---|---|
| D1 | ¿Marevix independiente del ERP, o módulo dentro del ERP? | Independiente | Todo |
| D2 | Stack: Next.js + TypeScript + PostgreSQL con un solo repositorio (alternativa: backend separado NestJS + React/Vite) | Next.js + TS + PostgreSQL | Etapa 1 |
| D3 | Acceso a datos: Prisma (alternativa: Drizzle o SQL con Kysely) | Prisma, con SQL a mano para RLS | Etapa 1 |
| D4 | Autenticación: capa propia mínima con sesiones en base de datos y `argon2id` (alternativa: una librería como Auth.js o Better Auth) | Capa propia, por la tabla `user_sessions` y el control de empresa activa | Etapa 2 |
| D5 | ¿Empresas planas en Fase 0 (sin jerarquía ni holding ni conocimiento compartido)? | Sí; dejar la jerarquía para después | Esquema |
| D6 | Matriz de permisos inicial (sección 6) | Aprobar o ajustar | Etapa 3 |
| D7 | ¿Roles personalizables por empresa ahora, o solo los 5 de sistema? | Solo los 5; el esquema permite ampliar | Esquema |
| D8 | ¿Añadir `content_item_versions`? (no está en su lista) | Sí; sin ella no se puede señalar qué imagen se pidió cambiar | Esquema |
| D9 | Estado del lote derivado (no almacenado) | Derivado | Esquema |
| D10 | ¿Puede quien creó o editó una pieza aprobarla? | No | Etapa 3 |
| D11 | ¿Un usuario con varias empresas y rol distinto en cada una, con selector de empresa activa? | Sí | Esquema |
| D12 | Semana lunes a domingo y zona horaria por empresa (por defecto `America/Bogota`) | Sí | Esquema |
| D13 | Canales como catálogo editable y cuáles se cargan al inicio | Catálogo; ustedes indican redes iniciales | Seeds |
| D14 | Solo datos ficticios en Fase 0 y dónde se aloja el repositorio (fuera de carpetas sincronizadas con QNAP) | Sí | Etapa 1 |

## Preguntas abiertas

1. ¿Marevix se desplegará en infraestructura propia, en QNAP o en la nube? No afecta la Fase 0, pero condiciona decisiones posteriores (almacenamiento de imágenes, copias de seguridad).
2. ¿Hay una identidad visual (logotipo, colores) de Marevix o la propongo?
3. ¿Quién es el primer superadministrador y cómo se crea (semilla local)?

Lo verificado por mí: carpeta vacía, sintaxis del DDL. Lo que no verifiqué: el estado actual del código del ERP (me baso en la auditoría del 3-dic) y el comportamiento del esquema en un PostgreSQL real.
