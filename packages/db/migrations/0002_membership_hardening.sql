-- MIGRACION 0002: cierre de la escalada de privilegios en membresias (cierre de seguridad de Fase 1).
-- No edita la 0001. Se aplica con marevix_owner.
--
-- Problema (demostrado en SQL de la 0001): marevix_app tenia INSERT en memberships y UPDATE (role_id, status), y las
-- politicas solo exigian ser miembro de la empresa activa, sin mirar el rol de quien escribe. Un "viewer" podia crear
-- membresias para cualquier usuario existente o subirse a client_admin.
--
-- Decision (simple): la app ordinaria deja de crear membresias y de cambiar roles. Solo puede DESACTIVAR membresias
-- (decision D17), unicamente si es client_admin activo de esa empresa, y nunca la propia. Crear membresias, cambiar roles
-- y reactivar queda reservado a marevix_platform (o, mas adelante, al flujo de invitacion con aceptacion del usuario, etapa 4).

-- 1. Privilegios: fuera INSERT y UPDATE de role_id.
REVOKE INSERT ON memberships FROM marevix_app;
REVOKE UPDATE (role_id, status) ON memberships FROM marevix_app;
GRANT UPDATE (status) ON memberships TO marevix_app;

-- 2. Politicas.
DROP POLICY app_insert ON memberships;

-- Quien llama es client_admin ACTIVO de la empresa activa (y la empresa esta activa).
CREATE FUNCTION app_is_client_admin(cid uuid) RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT app_is_member(cid)
      AND EXISTS (SELECT 1
                    FROM memberships m
                    JOIN roles r ON r.id = m.role_id AND r.scope = 'CLIENT'
                   WHERE m.client_id = cid
                     AND m.user_id = app_user_id()
                     AND m.status = 'ACTIVE'
                     AND r.key = 'client_admin') $$;
REVOKE ALL ON FUNCTION app_is_client_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_is_client_admin(uuid) TO marevix_app;

DROP POLICY app_update ON memberships;
CREATE POLICY app_update ON memberships FOR UPDATE TO marevix_app
  USING (client_id = app_client_id()
         AND app_is_client_admin(client_id)
         AND user_id <> app_user_id()          -- no puede desactivarse a si mismo (evita dejar la empresa sin admin)
         AND status = 'ACTIVE')                -- solo filas activas
  WITH CHECK (client_id = app_client_id()
              AND status = 'INACTIVE');         -- el unico cambio permitido es ACTIVE -> INACTIVE
