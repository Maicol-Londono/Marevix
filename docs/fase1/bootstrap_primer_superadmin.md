# Bootstrap del primer superadministrador

## Problema
Tras la migracion 0003, `marevix_platform` ya **no puede** escribir en `platform_assignments` (sin INSERT/UPDATE/DELETE) y solo ve su propia fila.
`marevix_owner` tampoco puede: la tabla tiene `FORCE ROW LEVEL SECURITY` y no existe una politica de escritura para el. Tiene que haber, entonces, una
forma explicita de dar de alta al primero (y de retirar a cualquiera) sin dejar un bypass permanente en la aplicacion.

## Mecanismo adoptado
`packages/db/scripts/superadmin.ts`, ejecutado **a mano** por el operador con el usuario administrador local de PostgreSQL (`PG_ADMIN_*`), que ya existe
para crear roles y bases y que no pertenece a ningun rol de MAREVIX:

```
npm run db:superadmin -- grant  <correo>
npm run db:superadmin -- revoke <correo>
```

| Condicion pedida | Como se cumple |
|---|---|
| Sin bypass permanente para la aplicacion | Ni la web, ni `marevix_app`, ni `marevix_platform`, ni `marevix_owner` pueden escribir asignaciones (probado en T3 y T9). Solo el superusuario local, fuera de la aplicacion |
| Sin autoasignacion por `marevix_platform` | Privilegios INSERT/UPDATE revocados + politica solo de lectura de la propia fila (T3) |
| Sin BYPASSRLS para roles ordinarios | Los cuatro roles siguen NOBYPASSRLS (T8). El administrador local es superusuario de PostgreSQL, no un rol de MAREVIX |
| `marevix_app` no es administrador de PostgreSQL | Sin cambios; sigue sin privilegios de escritura sobre asignaciones (T8) |
| Explicito, documentado y limitado | Comando con accion y correo; solo asigna `superadmin` a un usuario **existente** con cuenta ACTIVE; idempotente; rechaza hosts no locales (`connectionConfig`); deja una fila en `audit_logs` (`platform.superadmin_granted` / `platform.superadmin_revoked`, `client_id` NULL) |

El script tambien crea, si faltan, los cinco roles de catalogo del sistema (`superadmin`, `client_admin`, `editor`, `approver`, `viewer`); hoy ninguna migracion los siembra.

## Revocacion sin desactivar la cuenta
`revoke` borra la fila de `platform_assignments`: el usuario conserva su cuenta y sus membresias de empresa, pierde el acceso global (probado en T9).
No se agregaron columnas. Una columna `status`/`ended_at` queda como mejora futura si se quiere conservar el historial en la propia tabla (hoy el historial queda en `audit_logs`).

## Lo que este mecanismo no cubre
* Quien tenga la **credencial del administrador local** puede asignar superadmins (es el mecanismo, y esa credencial es de maxima confianza: no debe estar en el servidor web ni en CI).
* El usuario debe existir antes (invitacion en la etapa 4, o `npm run dev:access` en desarrollo).
