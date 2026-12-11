# MAREVIX — Decisiones aprobadas de multitenancy, administración y seguridad

*Documento maestro de decisiones · Versión 1.0 · 10 de diciembre de 2026*

**Repositorio local:** `C:\Users\pdtco\Desktop\MAREVIX`

## Propósito y uso

- Consolida las decisiones de producto, arquitectura y seguridad aprobadas durante la revisión de las 12 preguntas de MAREVIX.
- Es fuente de consulta para el equipo humano y Claude. Claude debe contrastarlo con el código y reportar brechas; no puede cambiar decisiones ni implementar por iniciativa propia.
- Estado: decisiones aprobadas; implementación y verificación pendientes salvo evidencia posterior.

## Principios de proyecto y límites de trabajo

- MAREVIX es una plataforma SaaS multi-tenant de gestión y generación de contenido con IA. ECOLIA es un primer cliente, no el límite arquitectónico.
- Las decisiones las toma el equipo humano. Claude investiga, diagnostica y propone; no decide ni implementa cambios sin autorización explícita.
- Claude no debe acceder a producción, QNAP ni Qsync, ni sincronizar/c copiar cambios hacia esos entornos.
- Trabajo local limitado a C:\Users\pdtco\Desktop\MAREVIX. No modificar otros proyectos o carpetas.
- Antes de operaciones que alteren datos, confirmar que PostgreSQL es local y apunta a desarrollo. Claude no debe conectar a bases externas.
- MAREVIX no es TRESSER ni una integración ERP/CRM. TRESSER/Sheets sirven como referencia funcional, no como esquema heredado que se deba portar.
- El flujo inicial requiere revisión y aprobación humana; no publicar automáticamente.

## Las 12 decisiones aprobadas

- Las doce decisiones aprobadas se detallan a continuación.

## 1. Creación de empresas y usuarios

- El superadmin crea empresas/tenants y su administrador principal inicial.
- El administrador de empresa invita colaboradores de su propio tenant y asigna roles permitidos. No puede crear tenants ni privilegios globales.
- Superadmin puede iniciar recuperación del administrador principal; administrador de empresa puede iniciar recuperación de colaboradores.
- Nadie puede consultar contraseñas existentes ni conocer la contraseña nueva de otro usuario.

## 2. Aplicación de roles y permisos

- La autorización funcional se aplica obligatoriamente en backend y SQL/RLS.
- Backend valida permisos funcionales; SQL/RLS refuerza aislamiento por tenant y restricciones de acceso.
- Frontend refleja permisos, pero ocultar controles no es una medida de seguridad.
- Permisos consistentes entre backend, SQL/RLS y pruebas; RLS por sí sola no sustituye autorización funcional.

## 3. Suspensión y reactivación de empresas

- El superadmin puede suspender y reactivar un tenant.
- La suspensión bloquea a todos los usuarios y revoca sesiones activas.
- Los datos se conservan; no se elimina información.
- Se registra actor, fecha y motivo de suspensión/reactivación.
- Reactivar restablece acceso a usuarios y membresías que sigan activos, sin recrear cuentas.
- El usuario recibe un mensaje claro por suspensión. Membresía individual inactiva siempre bloquea acceso.

## 4. Usuarios con membresías en varias empresas

- Un usuario puede tener membresías en varios tenants.
- Al iniciar sesión, si tiene varias, se lista únicamente las empresas donde la membresía esté ACTIVA para elegir tenant.
- Empresas con membresía INACTIVA no se muestran y no permiten acceso bajo ninguna circunstancia.
- Backend y SQL/RLS deben validar el estado; no basta con filtrar en UI.
- Si una membresía se desactiva durante la sesión, el acceso a ese tenant debe bloquearse.

## 5. Marcas por empresa

- Cada tenant puede registrar varias marcas.
- Cada marca pertenece exclusivamente a un tenant; no hay marcas compartidas ni acceso cruzado.
- El aislamiento debe validarse en backend y SQL/RLS.

## 6. Gestión del conocimiento y fuentes

- Cada empresa gestiona su conocimiento asociado a sus marcas, sin compartirlo con otros tenants.
- Estados: Borrador, Pendiente de aprobación, Aprobado, Rechazado y Vencido/Desactualizado.
- Solo conocimiento aprobado y vigente puede utilizarse en nuevas generaciones.
- Cada generación registra el perfil de marca y las fuentes de conocimiento utilizadas.
- Evitar uso de conocimiento de otra empresa o de contenido no aprobado/vencido.

## 7. Identificación y creación de empresas

- El nombre comercial puede repetirse.
- El slug es único globalmente y no cambia automáticamente al cambiar el nombre.
- La identificación fiscal es opcional y, cuando exista, única por país.
- Al crear una empresa, se crea automáticamente su primera marca con el mismo nombre.
- La creación del tenant y su marca inicial es atómica: si falla la marca, no queda un tenant sin ella.
- El tenant podrá crear posteriormente otras marcas.

## 8. Acceso del superadmin al contenido de tenants

- El superadmin puede consultar contenido en modo SOLO LECTURA para soporte y diagnóstico.
- No puede modificar campañas, conocimiento, contenido generado ni aprobaciones.
- No puede aprobar contenido en nombre del cliente.
- El acceso administrativo al contenido queda auditado.

## 9. Invitaciones y recuperación de acceso

- Invitaciones por correo, vinculadas exclusivamente al tenant que las emitió.
- El administrador asigna el rol permitido.
- El invitado acepta y configura contraseña. Invitaciones con vencimiento y uso único.
- Recuperación mediante enlaces seguros y temporales.
- Superadmin inicia recuperación del administrador principal; administrador de empresa inicia la de colaboradores.
- Nadie consulta contraseñas existentes ni ve la contraseña nueva de otra persona.

## 10. Auditoría obligatoria e inmutable

- Todo lo que sucede en el sistema debe dejar trazabilidad de quién hizo qué, cuándo y qué modificó; no solo acciones administrativas.
- Cubrir identidad, sesiones, membresías, roles, tenants, marcas, conocimiento, campañas, contenido, versiones, aprobaciones, generaciones IA/contexto, invitaciones, recuperación, superadmin, configuración, errores y operaciones relevantes.
- Cada registro incluye según aplique: actor, fecha/hora, entidad, acción, valores anteriores/posteriores, tenant/contexto y resultado.
- Los registros son inmutables desde la aplicación; ningún usuario/admin puede editarlos o borrarlos.
- Backend y SQL deben impedir falsificación de actor/contexto y evitar operaciones exitosas auditables sin registro.
- Evaluar cobertura de cambios fuera de UI (SQL directo/procesos internos); una tabla de logs no garantiza por sí sola auditoría completa.
- No guardar secretos, contraseñas, tokens ni datos sensibles innecesarios en auditoría.

## 11. Custodia de credenciales privilegiadas y seguridad

- Superadmin usa cuenta individual, no compartida, con contraseña segura y MFA obligatorio.
- Credenciales privilegiadas de PostgreSQL y secretos se guardan en entornos seguros de administración, nunca frontend ni repositorio.
- Ningún usuario de tenant puede escalar a superadmin.
- Operaciones privilegiadas auditadas y procedimiento seguro de recuperación de superadmin.
- Seguridad por diseño, defensa en profundidad, mínimo privilegio, superficie de ataque reducida y consideración de atacantes que automatizan ataques con IA.
- Controles contra escalamiento de privilegios, abuso de sesiones, SQL injection, XSS, CSRF, ataques de autenticación, filtración por errores y dependencias vulnerables.
- Pruebas de aislamiento multi-tenant, roles, permisos y flujos privilegiados; revisión de dependencias; respuesta a incidentes y recuperación.
- No existe blindaje absoluto: prevenir, reducir riesgo, detectar, limitar impacto y recuperarse.

## 12. Archivos pendientes y estado del repositorio

- Revisar antes de limpiar/consolidar: apps/web/AGENTS.md, apps/web/scripts/dev-reset-password.ts y cambios menores en package-lock.json.
- Determinar si AGENTS.md contiene instrucciones apropiadas para versionar.
- Inspeccionar script de reset, validar seguridad y decidir si se conserva como herramienta solo de desarrollo.
- Verificar si package-lock.json refleja cambios legítimos y necesarios.
- No incorporar ni descartar archivos sin revisión; herramientas de desarrollo no deben acceder accidentalmente a credenciales privilegiadas ni producción.

## Criterios de trabajo para Claude

- Leer este documento y el diagnóstico/código vigente. Es requisito aprobado, no prueba de implementación.
- Comparar cada requisito con código, migraciones, políticas SQL, servicios, UI y pruebas. Clasificar: Implementado y verificado, Parcial, No implementado, Contradictorio o No verificable.
- Para cada brecha aportar evidencia concreta: rutas, tablas, políticas, funciones, flujos y pruebas.
- Identificar riesgos, casos límite y decisiones pendientes; no resolverlas por cuenta propia.
- Entregar diagnóstico, matriz de cumplimiento, riesgos priorizados, propuesta de fases y pruebas antes de modificar código.
- No implementar, migrar, sincronizar ni cambiar fuera del repo local sin autorización explícita.
- No acceder a producción, QNAP/Qsync ni bases externas. Confirmar PostgreSQL local de desarrollo antes de operaciones de DB.
- No exponer contraseñas, tokens, secretos o datos personales en reportes/logs.

## Prompt para Claude — diagnóstico de cumplimiento

- Lee primero el documento MAREVIX — Decisiones aprobadas de multitenancy, administración y seguridad. Inspecciona el repositorio local MAREVIX y el diagnóstico previo.
- Tu tarea es exclusivamente diagnóstico: compara las 12 decisiones aprobadas y los principios de proyecto contra código, SQL/RLS, migraciones, servicios, UI y pruebas.
- Entrega: (1) matriz por requisito con estado y evidencia; (2) brechas/contradicciones; (3) riesgos ordenados por severidad y probabilidad; (4) casos límite sin cobertura; (5) fases de implementación con dependencias y criterios de aceptación; (6) revisión individual de archivos pendientes.
- No implementes ni modifiques nada. No tomes decisiones por el equipo. Para ambigüedades, presenta opciones, pros/contras y recomendación, y espera aprobación.
- Trabaja solo en C:\Users\pdtco\Desktop\MAREVIX. No accedas a producción, QNAP, Qsync ni bases externas. Antes de operaciones que puedan modificar datos, confirma PostgreSQL local de desarrollo. No sincronices cambios.
- Usa evidencia del repositorio. Distingue requisito aprobado, código existente, hipótesis y recomendación. No declares implementado algo que solo está documentado.

## Ubicación recomendada en el repositorio

- Markdown es la fuente primaria para Claude; Word sirve para lectura/compartición.
- Ruta Markdown: docs/architecture/decisions/MAREVIX_DECISIONES_APROBADAS_MULTITENANT_SEGURIDAD.md
- Ruta Word: docs/architecture/decisions/MAREVIX_DECISIONES_APROBADAS_MULTITENANT_SEGURIDAD.docx
- Si las carpetas no existen, crearlas dentro del repositorio. No guardar en apps/web ni en una carpeta sincronizada con producción/QNAP.
- Tras revisión humana, versionar ambos en Git y enlazar desde README de docs o arquitectura principal.
- En cada nueva tarea Claude debe leer primero el Markdown y tratarlo como fuente vigente; no cambiar requisitos ni implementar sin autorización.

## Control de versión

- Versión 1.0; fecha 10 de diciembre de 2026.
- Estado: 12 decisiones aprobadas; implementación pendiente de diagnóstico y autorización.
- Si se aprueba un cambio posterior, actualizar versión, fecha, decisión y registro de cambios; no sobrescribir silenciosamente.
