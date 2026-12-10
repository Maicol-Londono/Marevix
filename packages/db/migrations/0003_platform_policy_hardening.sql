-- MIGRACION 0003: endurecimiento de la politica de plataforma (auditoria del 2026-12-10, informe A).
-- No edita 0001 ni 0002. Se aplica con marevix_owner (scripts/migrate.ts).
--
-- Problemas demostrados contra 0001+0002 (con la credencial marevix_platform, cualquier usuario declarado, o ninguno):
--   * leia todo el contenido global y escribia en clients, memberships y auth.users.status;
--   * podia insertarse a si mismo como superadmin en platform_assignments y luego actuar como tal;
--   * enumeraba los superadmin en platform_assignments y leia todo auth.users (correo, nombre, estado).
--
-- Que cambia:
--   1. Nueva funcion app_is_platform_admin(): el usuario declarado (app.user_id) tiene asignacion `superadmin` y cuenta ACTIVE.
--      SECURITY INVOKER (no hace falta definer), search_path fijo (pg_catalog) y todas las referencias calificadas.
--   2. Las politicas de marevix_platform dejan de ser USING (true): exigen app_is_platform_admin().
--   3. platform_assignments: marevix_platform pierde INSERT y UPDATE (no hay autoasignacion) y solo ve SU propia fila
--      (no hay enumeracion). El alta/baja de superadmin la hace el operador con el usuario administrador local
--      (scripts/superadmin.ts); ver docs/fase1/bootstrap_primer_superadmin.md.
--   4. auth.users: marevix_platform ve su propia fila, o todas si tiene una asignacion de plataforma. La politica NO llama a
--      app_is_platform_admin() porque esa funcion lee auth.users (eso causaba recursion infinita); solo lee platform_assignments,
--      que tiene una politica de lectura propia y no depende de auth.users: sin recursion.
--
-- Lo que NO resuelve (riesgos residuales, documentados en docs/fase1/cierre_plataforma_0003.md):
--   * app.user_id lo declara quien usa la credencial: quien robe MAREVIX_PLATFORM_PASSWORD y conozca el uuid de un superadmin
--     activo puede declararlo. Eso solo se cierra con separacion y proteccion de la credencial (la web ordinaria no la tiene).
--   * un superadmin con cuenta inactiva conserva la asignacion y por tanto sigue viendo la lista de usuarios (no el contenido).

-- 1. Funcion auxiliar
CREATE FUNCTION public.app_is_platform_admin() RETURNS boolean
  LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS
$$ SELECT EXISTS (
     SELECT 1
       FROM public.platform_assignments pa
       JOIN public.roles r ON r.id = pa.role_id AND r.scope = 'PLATFORM' AND r.key = 'superadmin'
       JOIN auth.users u ON u.id = pa.user_id AND u.status = 'ACTIVE'
      WHERE pa.user_id = public.app_user_id()) $$;
REVOKE ALL ON FUNCTION public.app_is_platform_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_is_platform_admin() TO marevix_platform;

-- 2. Politicas de plataforma condicionadas a superadmin activo
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['campaigns','content_batches','content_items','channel_adaptations','change_requests',
                           'change_request_targets','publications','adaptation_versions','approvals','audit_logs'] LOOP
    EXECUTE format('DROP POLICY platform_select ON public.%I', t);
    EXECUTE format('CREATE POLICY platform_select ON public.%I FOR SELECT TO marevix_platform USING (public.app_is_platform_admin())', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['clients','memberships'] LOOP
    EXECUTE format('DROP POLICY platform_all ON public.%I', t);
    EXECUTE format('CREATE POLICY platform_all ON public.%I FOR ALL TO marevix_platform USING (public.app_is_platform_admin()) WITH CHECK (public.app_is_platform_admin())', t);
  END LOOP;
END $$;
DROP POLICY platform_insert ON public.audit_logs;
CREATE POLICY platform_insert ON public.audit_logs FOR INSERT TO marevix_platform WITH CHECK (public.app_is_platform_admin());

-- 3. platform_assignments: sin escritura y sin enumeracion
REVOKE INSERT, UPDATE ON public.platform_assignments FROM marevix_platform;
DROP POLICY platform_all ON public.platform_assignments;
CREATE POLICY platform_select ON public.platform_assignments FOR SELECT TO marevix_platform
  USING (user_id = public.app_user_id());

-- 4. auth.users: lo estrictamente necesario
DROP POLICY platform_rw ON auth.users;
CREATE POLICY platform_select ON auth.users FOR SELECT TO marevix_platform USING (
  id = public.app_user_id()
  OR EXISTS (SELECT 1 FROM public.platform_assignments pa WHERE pa.user_id = public.app_user_id()));
CREATE POLICY platform_update ON auth.users FOR UPDATE TO marevix_platform
  USING (public.app_is_platform_admin()) WITH CHECK (public.app_is_platform_admin());
