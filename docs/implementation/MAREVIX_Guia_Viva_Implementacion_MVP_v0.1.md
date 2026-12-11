# MAREVIX — Guía viva de implementación del MVP

**Versión:** 0.1  
**Fecha:** 2026-12-10  
**Estado:** Documento de trabajo. El alcance funcional del MVP está acordado; la arquitectura detallada, los contratos y el plan de implementación requieren revisión y aprobación del equipo.

---

## 1. Propósito y uso de esta guía

Este documento es el punto central de seguimiento para la implementación del MVP de MAREVIX. Debe orientar al equipo y a Claude sobre el objetivo, el alcance, la evidencia disponible, las decisiones pendientes, las fases, los criterios de aceptación y el estado actual.

No reemplaza los diagnósticos técnicos ni las especificaciones detalladas: los referencia y mantiene su estado.

### Regla de mantenimiento

Al cerrar una fase, actualizar esta guía con el estado real, evidencias, decisiones aprobadas, bloqueos y siguiente paso. No marcar una tarea como completada solo porque exista código; debe verificarse contra sus criterios de aceptación.

## 2. Contexto y principios

- MAREVIX es un desarrollo desde cero de una plataforma SaaS multi-tenant de generación y gestión de contenido con IA.
- ECOLIA es el primer cliente, no la arquitectura ni el modelo exclusivo del producto.
- La base técnica documentada incluye Next.js, TypeScript estricto, PostgreSQL, Prisma 7 y Better Auth.
- La seguridad multi-tenant, autorización, auditoría y aislamiento de datos son requisitos del producto, no tareas cosméticas.
- La aprobación humana es obligatoria antes de cualquier publicación futura. La publicación automática queda fuera del MVP.
- Los exports, workflows y prototipos existentes son evidencia/referencia; no implican por sí solos una decisión de integración o arquitectura.
- Claude investiga, inspecciona, diagnostica y propone alternativas. El equipo humano toma decisiones de producto y arquitectura.
- No ejecutar workflows ni realizar escrituras, migraciones, cambios de configuración o acciones externas sin autorización explícita.

## 3. Objetivo del MVP

Validar un recorrido funcional completo en el que una persona autenticada solicita una campaña en MAREVIX, n8n genera textos e imágenes, MAREVIX recibe y persiste los resultados, los presenta en una interfaz real, y el usuario puede pedir cambios sobre una publicación para generar una nueva versión conservando el historial.

### 3.1 Recorrido objetivo

1. Usuario inicia sesión y opera dentro de un tenant y marca autorizados.
2. Crea una solicitud de campaña desde MAREVIX con un brief validado.
3. MAREVIX registra la solicitud y la envía al mecanismo de integración aprobado para n8n.
4. n8n procesa el brief y genera planificación, textos e imágenes.
5. La respuesta se correlaciona con la solicitud original y se valida.
6. MAREVIX persiste campaña, publicaciones, estados, trazabilidad y referencias a activos.
7. La interfaz muestra el resultado real, incluyendo estados completos, parciales o fallidos.
8. El usuario solicita una modificación de una publicación concreta, indicando instrucciones y versión base.
9. La solicitud se procesa y devuelve una nueva versión sin sobrescribir la anterior.
10. El usuario revisa las versiones y mantiene el contenido sujeto a aprobación humana.

## 4. Alcance y exclusiones

| Capacidad | MVP | Fuera del MVP / futuro |
|---|---|---|
| Solicitar campaña desde MAREVIX | Incluido | |
| Integración MAREVIX ↔ n8n | Incluido | Mecanismo final pendiente de decisión |
| Generación de textos e imágenes | Incluido | Mejoras de calidad/validación posteriores |
| Persistencia y visualización real | Incluido | Analítica avanzada |
| Solicitud de modificación y regeneración | Incluido | Edición audiovisual avanzada |
| Versionado e historial | Incluido | Comparación visual sofisticada opcional |
| Autorización, aislamiento y auditoría | Gate obligatorio | No se pospone por ser MVP |
| Video con Remotion | No incluido | Capacidad futura separada |
| Video generativo por IA | No incluido | Futuro por evaluar |
| Publicación automática en redes | No incluido | Futuro por evaluar |
| Integración TRESSER/ERP | No incluido | Fuera del alcance actual |

## 5. Estado de conocimiento y hallazgos

La siguiente tabla resume la evidencia disponible a la fecha. Debe contrastarse con el código vigente antes de implementar.

| Área | Estado conocido | Implicación / cautela |
|---|---|---|
| MAREVIX UI | Login real; dashboard combina métricas reales y contenido demo. Campañas/contenido/aprobación usan datos demostrativos. | Conectar pantallas a servicios y persistencia real; no confundir prototipo visual con flujo operativo. |
| Backend de contenido | No hay aún servicios de negocio completos para generar, persistir y gestionar campañas/contenido desde UI. | Construir recorrido vertical; inventariar archivos y contratos antes de cambios. |
| SQL | Existe modelo de campañas, lotes, piezas, adaptaciones, versiones, aprobaciones y publicaciones; algunos triggers imponen transiciones. | Revisar integridad del modelo y pruebas, incluyendo posible riesgo D18 antes de habilitar nuevas versiones. |
| n8n | Workflow exportado genera plan y una imagen por publicación; hoy se inicia manualmente y opera con archivos locales. | No existe integración HTTP confirmada. Requiere entrada/salida y correlación formal. |
| Contrato | Brief actual tiene campos ECOLIA y salida tipo manifest; MAREVIX usa IDs/modelo y estados distintos. | Diseñar mapping/contrato sin acoplar MAREVIX a rutas o slugs del prototipo. |
| RBAC | Diagnóstico previo reporta permisos incompletos y riesgos en operaciones de contenido. | Bloqueo de seguridad antes de habilitar generación/modificación real. |
| Remotion | Existe pipeline local CLI que convierte imagen + texto + logo en video vertical fijo de 12 s; no es IA generativa. | Fuera del MVP inicial. Mantener como capacidad futura, no añadir dependencias ahora. |
| Compatibilidad Remotion | En las 8 piezas de dos campañas revisadas, 3 pasaron validación y 5 fallaron por título/CTA. | Dato de muestra, no tasa general. No truncar automáticamente sin decisión de producto. |
| Inspección n8n UI | Segundo diagnóstico no pudo abrir n8n mediante navegador en el entorno de Claude. | La inspección visual/historial queda pendiente; no afirmar que se completó. |

## 6. Fases de implementación propuestas

Secuencia de trabajo propuesta para revisión humana. No implica aprobación de diseño detallado.

### Fase 0 — Cerrar diagnóstico y decisiones de dominio

- Contrastar informes con el estado actual del repositorio y export de n8n.
- Definir entidades/campos mínimos del brief y correspondencia con MAREVIX.
- Resolver significado de campaña, lote, publicación, adaptación y calendario para el MVP.
- Decidir el mecanismo de comunicación y el modelo de respuesta/error.
- Acordar RBAC mínimo, identidad de solicitud, trazabilidad e idempotencia.

**Salida:** decisiones registradas y contrato preliminar aprobado.

### Fase 1 — Gates de seguridad y base de datos

- Revisar y cerrar bloqueos de autorización/RBAC para generación y modificación.
- Revisar tenant/brand enforcement, credenciales de servicio y validación de callbacks.
- Resolver o probar el riesgo de transición D18 y reglas de versiones/publicación.
- Definir migraciones necesarias y estrategia de almacenamiento de activos.

**Salida:** pruebas de seguridad e integridad aceptadas antes de habilitar operaciones de contenido.

### Fase 2 — Solicitud y comunicación MAREVIX → n8n

- Crear servicio backend para validar usuario, tenant, marca y brief.
- Persistir solicitud y su estado antes de iniciar procesamiento.
- Implementar mecanismo de integración aprobado con autenticación y correlación request/run.
- Adaptar n8n para recibir contrato estable, no depender de rutas o archivos manuales como interfaz de integración.

**Salida:** una solicitud autorizada llega a n8n y puede seguirse de forma trazable.

### Fase 3 — Recepción, persistencia y galería real

- Validar la respuesta y los activos recibidos.
- Persistir campaña, piezas, metadatos, estados y referencias a archivos de forma tenant-safe.
- Definir almacenamiento accesible y controlado para imágenes; no exponer rutas locales absolutas.
- Reemplazar datos demo de la pantalla de campaña/contenido por consultas reales.
- Mostrar generación completa, parcial, error y estados de contenido.

**Salida:** usuario puede ver una campaña real generada por n8n dentro de MAREVIX.

### Fase 4 — Solicitud de modificación y versionado

- Permitir seleccionar pieza y versión base.
- Guardar la instrucción del usuario y actor en una change request/audit trail.
- Enviar operación de modificación al generador con IDs y versión base.
- Persistir nueva versión sin sobrescribir la anterior.
- Mostrar historial y estado de revisión; invalidar/recalcular derivados si corresponde.

**Salida:** el usuario modifica una pieza, recibe nueva versión y conserva historial verificable.

### Fase 5 — Endurecimiento y demo de aceptación

- Pruebas multi-tenant negativas, permisos por rol, callbacks inválidos y usuarios/tenants suspendidos.
- Pruebas de duplicados, timeout, generación parcial, error, reintento y recuperación.
- Pruebas de versión base obsoleta y modificación concurrente.
- Prueba end-to-end del recorrido objetivo con datos controlados.
- Documentar límites conocidos y preparar demo reproducible.

**Salida:** MVP aceptado por criterios funcionales y de seguridad.

## 7. Criterios de aceptación del MVP

- [ ] Un usuario autenticado con permiso puede crear una solicitud dentro de su tenant y marca.
- [ ] Un usuario sin permiso, de otro tenant o de un tenant suspendido no puede generar ni consultar contenido.
- [ ] La solicitud queda registrada con actor, tenant, marca, estado e identificador de correlación.
- [ ] n8n recibe un contrato validado y no necesita conocer credenciales internas de MAREVIX.
- [ ] Una respuesta completa, parcial o fallida se registra con estado y error comprensible.
- [ ] Los resultados y archivos se guardan en almacenamiento controlado y solo son accesibles al tenant autorizado.
- [ ] La interfaz muestra datos reales, no fixtures/demo, y permite abrir/ver cada publicación y su imagen.
- [ ] Una modificación identifica publicación y versión base, registra instrucción y actor, y produce una nueva versión.
- [ ] La versión anterior se conserva y puede consultarse; no se sobrescribe silenciosamente.
- [ ] Todas las acciones relevantes tienen auditoría suficiente sin registrar secretos.
- [ ] El flujo no publica automáticamente en redes sociales.
- [ ] El MVP no requiere ni invoca Remotion o generación de video.

## 8. Decisiones pendientes

1. Mecanismo de integración MAREVIX–n8n: webhook/callback, cola u otra alternativa.
2. Modelo síncrono o asíncrono, límites de timeout y cómo consulta UI el estado.
3. Contrato definitivo de solicitud, resultado, error y modificación.
4. Qué campos del brief son genéricos de MAREVIX y cuáles pertenecen a una marca/canal.
5. Modelo de calendario: fechas requeridas, opcionales o asignadas por usuario/sistema.
6. Mapeo de salida plana n8n a campaña/lote/publicación/adaptación en SQL.
7. RBAC mínimo por rol para crear, modificar, revisar y aprobar contenido.
8. Almacenamiento de imágenes, retención, nombres/keys y acceso controlado.
9. Política de idempotencia, reintentos, duplicados y recuperación de ejecuciones.
10. Reglas de modificación: qué campos se regeneran y qué activos se conservan.
11. Tratamiento de una versión aprobada/publicada cuando se crea una nueva versión.
12. Video Remotion: capacidad futura; mecanismo de integración y modelo de activo se decidirán en una fase posterior.

## 9. Riesgos y bloqueos

| Riesgo | Control / criterio |
|---|---|
| RBAC incompleto | No habilitar generación/modificación real hasta que backend autorice explícitamente cada operación. |
| Aislamiento tenant | No confiar en tenantId enviado por cliente o n8n; validar contexto desde sesión y persistencia. |
| Credenciales de integración | Separar secretos y roles de servicio; evitar credenciales de plataforma en procesos web o payloads. |
| Respuesta/callback falsificado | Autenticación, firma o mecanismo equivalente, validación de correlación y estado de solicitud. |
| Versionado/trigger SQL | Revisar las transiciones y el posible riesgo D18 antes de habilitar cambios de versión. |
| Acoplamiento a archivos locales | Rutas Windows y carpetas compartidas no deben convertirse en contrato entre sistemas. |
| Generación parcial y fallos | Diseñar estado técnico separado de estado de campaña y estado de aprobación. |
| Duplicación/concurrencia | Definir idempotencia, exclusión o reconciliación para solicitudes repetidas y ejecuciones simultáneas. |
| Almacenamiento de activos | Evitar enlaces públicos o paths expuestos; validar tenant y metadatos de cada archivo. |
| Scope creep | Video, publicación social, ERP y capacidades avanzadas quedan fuera hasta aceptación del MVP. |

## 10. Estado de seguimiento

| Área / fase | Estado | Evidencia / artefacto | Siguiente acción |
|---|---|---|---|
| Diagnóstico inicial MAREVIX/n8n | Realizado; requiere contraste | Informe técnico de Claude + auditoría n8n | Validar hallazgos en repositorio actual |
| Diagnóstico Remotion/video | Realizado; video fuera del MVP | Segundo informe Claude | Archivar como capacidad futura |
| Alcance MVP | Acordado a nivel funcional | Esta guía v0.1 | Cerrar decisiones de dominio/contrato |
| Contrato integración | Pendiente | Informes previos contienen propuesta preliminar | Revisar y aprobar contrato |
| Seguridad/RBAC gate | Pendiente de cierre | Diagnóstico MAREVIX | Definir y probar permisos |
| Implementación | No iniciada en esta guía | Sin cambios autorizados aquí | Planificar tareas tras aprobación |

## 11. Instrucciones de trabajo para Claude

- Antes de cada tarea, leer esta guía y los documentos técnicos que la fase referencia.
- Verificar el estado actual del código; no asumir que un informe anterior describe el repositorio vigente.
- Trabajar solo dentro de las rutas expresamente autorizadas por el equipo.
- En diagnóstico, no modificar archivos ni ejecutar workflows. En implementación, actuar solo con autorización específica de fase/tarea.
- No acceder a producción, QNAP o Qsync ni sincronizar archivos.
- No tomar decisiones de producto o arquitectura. Presentar alternativas y pedir aprobación cuando corresponda.
- Separar hechos verificados, inferencias, propuestas y decisiones aprobadas.
- Al terminar una tarea, informar archivos afectados, cambios, pruebas, limitaciones y estado de criterios de aceptación.
- Actualizar esta guía únicamente con autorización del equipo o entregando una propuesta de actualización para revisión.
- No marcar una fase como completada si sus criterios de aceptación no fueron probados.

## 12. Documentos relacionados

- `MAREVIX_Arquitectura_Funcional_Consolidada_v0.3.docx` — arquitectura funcional consolidada y correcciones de diagnóstico.
- `MAREVIX_Siguiente_Fase_Decisiones_y_Contratos_v0.1.docx` — decisiones abiertas, contratos y gates.
- `MAREVIX_MVP_Integracion_n8n_Contrato_y_Alcance_v0.1.docx` — alcance funcional inicial del MVP.
- `MAREVIX_AUDITORIA_N8N_ECOLIA.md` — auditoría del workflow existente.
- `MAREVIX_MAPA_EXTRACCION_FUNCIONAL_GENERACION.md` — mapa de responsabilidades y extracción.
- Segundo informe de Claude sobre Remotion/video — evidencia del pipeline local y límites; video queda fuera del MVP inicial.

## 13. Historial de versiones

| Versión | Fecha | Cambios |
|---|---|---|
| 0.1 | 2026-12-10 | Primera guía viva: alcance MVP, estado conocido, fases, aceptación, riesgos, decisiones y reglas para Claude. |
