-- MIGRACION 0004 (MVP): roles de empresa aplicados en SQL, brief de campana y catalogos minimos.
-- Aditiva y reversible a mano (no borra datos). Se aplica con marevix_owner. No edita 0001-0003.
--
-- Por que (hallazgo de la Etapa A, G11): las politicas de escritura de contenido solo exigian ser miembro de la
-- empresa, asi que un "viewer" podia crear campanas, versiones y aprobaciones, y cualquier miembro podia crear
-- versiones con autor AI/SYSTEM o aprobar a nombre de otro. Para el MVP se aplica una autorizacion minima por rol.
--
-- Matriz del MVP (CLIENT):
--   client_admin : todo lo de la empresa
--   editor       : crea campanas y solicita generacion; crea versiones propias (USER)
--   approver     : revisa: aprueba o solicita cambios
--   viewer       : solo lectura
-- Las versiones con autor AI/SYSTEM NO las puede crear la app ordinaria: solo el rol tecnico de integracion (0005).

-- 1. Roles del sistema y canales iniciales (idempotente).
INSERT INTO roles (key, name, scope, description) VALUES
  ('superadmin',   'Superadministrador',      'PLATFORM', 'Administra la plataforma completa'),
  ('client_admin', 'Administrador de empresa','CLIENT',   'Administra la empresa y revisa contenido'),
  ('editor',       'Editor',                  'CLIENT',   'Crea campanas y solicita generacion de contenido'),
  ('approver',     'Aprobador',               'CLIENT',   'Revisa, aprueba o solicita cambios'),
  ('viewer',       'Lector',                  'CLIENT',   'Solo consulta')
ON CONFLICT (key) DO NOTHING;

INSERT INTO channels (code, name) VALUES
  ('instagram', 'Instagram'), ('linkedin', 'LinkedIn'), ('facebook', 'Facebook')
ON CONFLICT (code) DO NOTHING;

-- 2. Brief de la campana (JSON validado por el servicio; las columnas dedicadas quedan para la fase de marcas y conocimiento).
ALTER TABLE campaigns
  ADD COLUMN brief jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(brief) = 'object');

-- 3. El usuario del contexto es miembro ACTIVO de la empresa activa con alguno de esos roles.
CREATE FUNCTION app_has_role(cid uuid, keys text[]) RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT app_is_member(cid)
      AND EXISTS (SELECT 1
                    FROM memberships m
                    JOIN roles r ON r.id = m.role_id AND r.scope = 'CLIENT'
                   WHERE m.client_id = cid
                     AND m.user_id = app_user_id()
                     AND m.status = 'ACTIVE'
                     AND r.key = ANY (keys)) $$;
REVOKE ALL ON FUNCTION app_has_role(uuid, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_has_role(uuid, text[]) TO marevix_app;

-- 4. Politicas de escritura por rol (la lectura sigue siendo para todo miembro).
DO $$
DECLARE
  t text;
BEGIN
  -- Crear/editar el plan: client_admin y editor.
  FOREACH t IN ARRAY ARRAY['campaigns', 'content_batches', 'content_items'] LOOP
    EXECUTE format('DROP POLICY app_insert ON %I', t);
    EXECUTE format('DROP POLICY app_update ON %I', t);
    EXECUTE format($f$CREATE POLICY app_insert ON %I FOR INSERT TO marevix_app
      WITH CHECK (app_has_role(client_id, ARRAY['client_admin','editor']))$f$, t);
    EXECUTE format($f$CREATE POLICY app_update ON %I FOR UPDATE TO marevix_app
      USING (app_has_role(client_id, ARRAY['client_admin','editor']))
      WITH CHECK (app_has_role(client_id, ARRAY['client_admin','editor']))$f$, t);
  END LOOP;
END $$;

-- Adaptaciones: las crea client_admin/editor; el estado de revision lo mueven tambien los aprobadores.
DROP POLICY app_insert ON channel_adaptations;
DROP POLICY app_update ON channel_adaptations;
CREATE POLICY app_insert ON channel_adaptations FOR INSERT TO marevix_app
  WITH CHECK (app_has_role(client_id, ARRAY['client_admin','editor']));
CREATE POLICY app_update ON channel_adaptations FOR UPDATE TO marevix_app
  USING (app_has_role(client_id, ARRAY['client_admin','editor','approver']))
  WITH CHECK (app_has_role(client_id, ARRAY['client_admin','editor','approver']));

-- Versiones: un usuario solo crea versiones propias (USER); AI y SYSTEM quedan para el rol tecnico (0005).
DROP POLICY app_insert ON adaptation_versions;
CREATE POLICY app_insert ON adaptation_versions FOR INSERT TO marevix_app
  WITH CHECK (app_has_role(client_id, ARRAY['client_admin','editor'])
              AND created_by_kind = 'USER' AND created_by = app_user_id());

-- Aprobaciones: solo client_admin y approver, y a nombre propio.
DROP POLICY app_insert ON approvals;
CREATE POLICY app_insert ON approvals FOR INSERT TO marevix_app
  WITH CHECK (app_has_role(client_id, ARRAY['client_admin','approver']) AND approved_by = app_user_id());

-- Solicitudes de cambio: quien revisa las crea (a nombre propio); client_admin, approver y editor las atienden.
DROP POLICY app_insert ON change_requests;
DROP POLICY app_update ON change_requests;
CREATE POLICY app_insert ON change_requests FOR INSERT TO marevix_app
  WITH CHECK (app_has_role(client_id, ARRAY['client_admin','approver']) AND requested_by = app_user_id());
CREATE POLICY app_update ON change_requests FOR UPDATE TO marevix_app
  USING (app_has_role(client_id, ARRAY['client_admin','approver','editor']))
  WITH CHECK (app_has_role(client_id, ARRAY['client_admin','approver','editor']));

DROP POLICY app_insert ON change_request_targets;
DROP POLICY app_update ON change_request_targets;
CREATE POLICY app_insert ON change_request_targets FOR INSERT TO marevix_app
  WITH CHECK (app_has_role(client_id, ARRAY['client_admin','approver']));
CREATE POLICY app_update ON change_request_targets FOR UPDATE TO marevix_app
  USING (app_has_role(client_id, ARRAY['client_admin','approver','editor']))
  WITH CHECK (app_has_role(client_id, ARRAY['client_admin','approver','editor']));

-- Publicaciones (fuera del MVP; se programan tras aprobar): client_admin y approver.
DROP POLICY app_insert ON publications;
DROP POLICY app_update ON publications;
CREATE POLICY app_insert ON publications FOR INSERT TO marevix_app WITH CHECK (app_has_role(client_id, ARRAY['client_admin','approver']));
CREATE POLICY app_update ON publications FOR UPDATE TO marevix_app
  USING (app_has_role(client_id, ARRAY['client_admin','approver'])) WITH CHECK (app_has_role(client_id, ARRAY['client_admin','approver']));

-- Auditoria: el actor declarado debe ser el usuario del contexto (o ninguno).
DROP POLICY app_insert ON audit_logs;
CREATE POLICY app_insert ON audit_logs FOR INSERT TO marevix_app
  WITH CHECK (app_is_member(client_id) AND (actor_user_id IS NULL OR actor_user_id = app_user_id()));
