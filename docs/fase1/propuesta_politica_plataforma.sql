-- *** SUPERADA: esta propuesta se implemento, con ajustes, en packages/db/migrations/0003_platform_policy_hardening.sql
-- *** (ver docs/fase1/cierre_plataforma_0003.md). Se conserva solo como registro historico; NO se aplica.
-- PROPUESTA (NO APLICADA): exigir tambien en SQL una asignacion vigente de superadministrador.
-- No esta en packages/db/migrations: no se ejecuta con db:migrate. Requiere aprobacion porque cambia el esquema aprobado.
-- Viabilidad demostrada en una base desechable por packages/db/tests/platform_policy_proposal.test.ts.
--
-- Idea: las politicas de marevix_platform dejan de ser USING (true) y pasan a exigir que app.user_id (el usuario del contexto)
-- tenga una asignacion de plataforma `superadmin` y una cuenta global ACTIVE. Asi, incluso una conexion directa con las
-- credenciales de marevix_platform solo lee si declara un superadministrador real.
--
-- Limites que esta propuesta NO resuelve: (a) app.user_id lo declara el codigo que usa la credencial, de modo que quien robe la
-- credencial puede declarar a un superadmin real; sigue siendo necesario separar y proteger la credencial. (b) platform_assignments
-- conserva USING (true) para poder dar de alta al primer superadministrador y para que la funcion pueda leerla.
-- (c) auth.users sigue legible (id, email, nombre, estado) con la credencial de plataforma, por la razon indicada mas abajo.
-- (d) platform_assignments no tiene estado: revocar a un superadmin sin desactivar su cuenta exigiria una columna `status`
-- (cambio de tabla) o el privilegio DELETE.

CREATE FUNCTION app_is_platform_admin() RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT EXISTS (
     SELECT 1 FROM platform_assignments pa
       JOIN roles r ON r.id = pa.role_id AND r.scope = 'PLATFORM' AND r.key = 'superadmin'
       JOIN auth.users u ON u.id = pa.user_id AND u.status = 'ACTIVE'
      WHERE pa.user_id = app_user_id()) $$;
REVOKE ALL ON FUNCTION app_is_platform_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_is_platform_admin() TO marevix_platform;

DO $$
DECLARE t text;
BEGIN
  -- lectura global de contenido y auditoria
  FOREACH t IN ARRAY ARRAY['campaigns','content_batches','content_items','channel_adaptations','change_requests',
                           'change_request_targets','publications','adaptation_versions','approvals','audit_logs'] LOOP
    EXECUTE format('DROP POLICY platform_select ON %I', t);
    EXECUTE format('CREATE POLICY platform_select ON %I FOR SELECT TO marevix_platform USING (app_is_platform_admin())', t);
  END LOOP;
  -- gestion de empresas, membresias y usuarios
  FOREACH t IN ARRAY ARRAY['clients','memberships'] LOOP
    EXECUTE format('DROP POLICY platform_all ON %I', t);
    EXECUTE format('CREATE POLICY platform_all ON %I FOR ALL TO marevix_platform USING (app_is_platform_admin()) WITH CHECK (app_is_platform_admin())', t);
  END LOOP;
END $$;
DROP POLICY platform_insert ON audit_logs;
CREATE POLICY platform_insert ON audit_logs FOR INSERT TO marevix_platform WITH CHECK (app_is_platform_admin());
-- auth.users: la funcion lee esta tabla, asi que su politica de LECTURA no puede depender de la funcion (recursion infinita,
-- hallada al evaluar esta propuesta). Se deja la lectura abierta al rol de plataforma y se exige superadmin para MODIFICAR (status).
DROP POLICY platform_rw ON auth.users;
CREATE POLICY platform_select ON auth.users FOR SELECT TO marevix_platform USING (true);
CREATE POLICY platform_update ON auth.users FOR UPDATE TO marevix_platform
  USING (app_is_platform_admin()) WITH CHECK (app_is_platform_admin());
