-- MAREVIX Fase 0: ESQUEMA PROPUESTO v2 (PostgreSQL)
-- BORRADOR PARA REVISION. NO EJECUTAR contra ninguna base existente.
-- Solo debe aplicarse, tras aprobacion, en una base nueva y local de desarrollo.
--
-- Cambios respecto a v1 (ajustes 1 a 5 de la revision):
--  1. RLS en TODAS las tablas con client_id, con politicas por operacion (SELECT/INSERT/UPDATE),
--     FORCE ROW LEVEL SECURITY, roles de base de datos separados y sin DELETE para la app.
--  2. change_requests apunta a la VERSION exacta de la adaptacion que se pide cambiar (FK compuestas).
--  3. Pieza conceptual diaria (content_items) + adaptaciones por canal (channel_adaptations)
--     + versiones por adaptacion (adaptation_versions).
--  4. Aprobado y publicado son hechos distintos: approvals (por version) y publications (aparte).
--  5. Pruebas de integridad y aislamiento: ver MAREVIX_Fase0_pruebas_esquema.mjs.
--
-- Las tablas del esquema "auth" son una FORMA PROVISIONAL de las que generaria Better Auth
-- (decision D4 pendiente); su forma final la fija el generador de esa libreria.

-- =====================================================================================
-- 0. ROLES DE BASE DE DATOS (nivel servidor; se crean fuera de las migraciones)
-- =====================================================================================
--  marevix_owner    dueno del esquema; solo migraciones. Nunca lo usa la aplicacion.
--  marevix_app      trafico normal; sujeto a RLS por empresa activa.
--  marevix_platform operaciones de superadministrador; lectura global de contenido.
--  marevix_auth     la libreria de autenticacion; solo ve el esquema auth.
-- Ninguno es superusuario ni tiene BYPASSRLS.
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['marevix_owner','marevix_app','marevix_platform','marevix_auth'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOBYPASSRLS', r);
    END IF;
  END LOOP;
END $$;

-- =====================================================================================
-- 1. TIPOS
-- =====================================================================================
CREATE TYPE role_scope AS ENUM ('PLATFORM', 'CLIENT');
CREATE TYPE record_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE campaign_status AS ENUM ('DRAFT', 'ACTIVE', 'CLOSED');
CREATE TYPE review_status AS ENUM (
  'PENDING_REVIEW',          -- Pendiente de revision
  'APPROVED',                -- Aprobado (NO significa publicado)
  'CHANGES_REQUESTED',       -- Correccion solicitada
  'IN_CORRECTION',           -- En proceso de correccion
  'POST_CORRECTION_REVIEW'   -- Revision posterior a correccion
);
CREATE TYPE publication_status AS ENUM ('SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'FAILED', 'CANCELLED');
CREATE TYPE change_request_type AS ENUM ('ITEM', 'BATCH');
CREATE TYPE change_request_status AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED');

-- =====================================================================================
-- 2. IDENTIDAD (esquema auth, provisional) Y CATALOGOS GLOBALES
-- =====================================================================================
CREATE SCHEMA auth;

CREATE TABLE auth.users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text NOT NULL,
  name           text NOT NULL,
  email_verified boolean NOT NULL DEFAULT false,
  status         record_status NOT NULL DEFAULT 'ACTIVE',   -- estado GLOBAL; lo cambia la plataforma
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_uq ON auth.users (lower(email));

CREATE TABLE auth.accounts (            -- aqui vive el hash de la contrasena; la app no tiene acceso
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_id   text NOT NULL,
  account_id    text NOT NULL,
  password_hash text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, account_id)
);

CREATE TABLE auth.sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token      text NOT NULL UNIQUE,
  ip         inet,
  user_agent text,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
  -- active_client_id se agrega mas abajo (necesita la tabla clients)
);
CREATE INDEX sessions_user_idx ON auth.sessions (user_id);

CREATE TABLE auth.verifications (       -- tokens de verificacion y de recuperacion de contrasena
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  value      text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key         text NOT NULL UNIQUE,
  name        text NOT NULL,
  scope       role_scope NOT NULL,
  is_system   boolean NOT NULL DEFAULT true,
  description text,
  UNIQUE (id, scope)
);

CREATE TABLE permissions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key         text NOT NULL UNIQUE,
  scope       role_scope NOT NULL,
  description text
);

CREATE TABLE role_permissions (
  role_id       uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE channels (
  code   text PRIMARY KEY,
  name   text NOT NULL,
  status record_status NOT NULL DEFAULT 'ACTIVE'
);

-- Transiciones legales de revision (catalogo; extensible sin tocar codigo)
CREATE TABLE review_transitions (
  from_status review_status NOT NULL,
  to_status   review_status NOT NULL,
  PRIMARY KEY (from_status, to_status)
);
INSERT INTO review_transitions VALUES
  ('PENDING_REVIEW',         'APPROVED'),
  ('PENDING_REVIEW',         'CHANGES_REQUESTED'),
  ('CHANGES_REQUESTED',      'IN_CORRECTION'),
  ('IN_CORRECTION',          'POST_CORRECTION_REVIEW'),
  ('POST_CORRECTION_REVIEW', 'APPROVED'),
  ('POST_CORRECTION_REVIEW', 'CHANGES_REQUESTED'),
  ('APPROVED',               'PENDING_REVIEW'),      -- exige nueva version
  ('APPROVED',               'CHANGES_REQUESTED');   -- solo si no hay publicacion activa (D18)

-- =====================================================================================
-- 3. EMPRESAS Y MEMBRESIAS
-- =====================================================================================
CREATE TABLE clients (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL UNIQUE,
  trade_name  text NOT NULL,
  legal_name  text NOT NULL,
  status      record_status NOT NULL DEFAULT 'ACTIVE',
  timezone    text NOT NULL DEFAULT 'America/Bogota',
  settings    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE auth.sessions ADD COLUMN active_client_id uuid REFERENCES clients(id);

CREATE TABLE platform_assignments (      -- superadministradores
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id    uuid NOT NULL,
  role_scope role_scope NOT NULL DEFAULT 'PLATFORM' CHECK (role_scope = 'PLATFORM'),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (role_id, role_scope) REFERENCES roles (id, scope)
);

CREATE TABLE memberships (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id  uuid NOT NULL REFERENCES clients(id),
  role_id    uuid NOT NULL,
  role_scope role_scope NOT NULL DEFAULT 'CLIENT' CHECK (role_scope = 'CLIENT'),
  status     record_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_id),
  FOREIGN KEY (role_id, role_scope) REFERENCES roles (id, scope)
);
CREATE INDEX memberships_client_idx ON memberships (client_id, user_id, status);

-- =====================================================================================
-- 4. CONTENIDO: lote -> pieza conceptual diaria -> adaptaciones por canal -> versiones
-- =====================================================================================
CREATE TABLE campaigns (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id  uuid NOT NULL REFERENCES clients(id),
  name       text NOT NULL,
  objective  text,
  status     campaign_status NOT NULL DEFAULT 'DRAFT',
  starts_on  date,
  ends_on    date,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, id),
  CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on)
);
CREATE INDEX campaigns_client_status_idx ON campaigns (client_id, status);

CREATE TABLE content_batches (            -- semana lunes a domingo; su estado se DERIVA (vista)
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id   uuid NOT NULL,
  campaign_id uuid NOT NULL,
  week_start  date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, id),
  UNIQUE (client_id, id, week_start),
  UNIQUE (campaign_id, week_start),
  FOREIGN KEY (client_id, campaign_id) REFERENCES campaigns (client_id, id)
);

CREATE TABLE content_items (              -- PIEZA CONCEPTUAL DIARIA: la idea del dia, no el archivo por red
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id        uuid NOT NULL,
  batch_id         uuid NOT NULL,
  batch_week_start date NOT NULL,
  publish_date     date NOT NULL,
  title            text NOT NULL,
  concept          text,
  created_by       uuid REFERENCES auth.users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, id),
  UNIQUE (id, batch_id),
  UNIQUE (batch_id, publish_date),         -- una pieza conceptual por dia y lote
  FOREIGN KEY (client_id, batch_id, batch_week_start)
    REFERENCES content_batches (client_id, id, week_start),
  CHECK (publish_date >= batch_week_start AND publish_date < batch_week_start + 7)
);
CREATE INDEX content_items_client_date_idx ON content_items (client_id, publish_date);

CREATE TABLE channel_adaptations (        -- lo que se revisa y se aprueba: la pieza adaptada a UN canal
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id          uuid NOT NULL,
  batch_id           uuid NOT NULL,
  item_id            uuid NOT NULL,
  channel_code       text NOT NULL REFERENCES channels(code),
  review_status      review_status NOT NULL DEFAULT 'PENDING_REVIEW',
  current_version_id uuid,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, id),
  UNIQUE (id, batch_id),
  UNIQUE (item_id, channel_code),
  FOREIGN KEY (client_id, item_id) REFERENCES content_items (client_id, id),
  FOREIGN KEY (item_id, batch_id)  REFERENCES content_items (id, batch_id)
);
CREATE INDEX channel_adaptations_client_status_idx ON channel_adaptations (client_id, review_status);
CREATE INDEX channel_adaptations_batch_idx ON channel_adaptations (batch_id);

CREATE TABLE adaptation_versions (        -- inmutable; cada correccion crea una version nueva
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id       uuid NOT NULL,
  adaptation_id   uuid NOT NULL,
  version_no      int  NOT NULL CHECK (version_no >= 1),
  image_key       text,                    -- clave de almacenamiento, no URL publica
  copy_text       text,
  created_by      uuid REFERENCES auth.users(id),
  created_by_kind text NOT NULL DEFAULT 'USER' CHECK (created_by_kind IN ('USER', 'SYSTEM', 'AI')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (adaptation_id, id),
  UNIQUE (adaptation_id, version_no),
  CHECK ((created_by_kind = 'USER') = (created_by IS NOT NULL)),
  FOREIGN KEY (client_id, adaptation_id) REFERENCES channel_adaptations (client_id, id)
);

ALTER TABLE channel_adaptations
  ADD FOREIGN KEY (id, current_version_id) REFERENCES adaptation_versions (adaptation_id, id);

CREATE TABLE approvals (                  -- APROBADO: decision humana sobre una version exacta
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id     uuid NOT NULL,
  adaptation_id uuid NOT NULL,
  version_id    uuid NOT NULL,
  approved_by   uuid NOT NULL REFERENCES auth.users(id),
  notes         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (adaptation_id, version_id),
  UNIQUE (id, adaptation_id, version_id),
  FOREIGN KEY (adaptation_id, version_id) REFERENCES adaptation_versions (adaptation_id, id),
  FOREIGN KEY (client_id, adaptation_id)  REFERENCES channel_adaptations (client_id, id)
);

CREATE TABLE publications (               -- PUBLICADO: hecho externo, distinto de la aprobacion
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id        uuid NOT NULL,
  adaptation_id    uuid NOT NULL,
  version_id       uuid NOT NULL,
  approval_id      uuid NOT NULL,
  status           publication_status NOT NULL DEFAULT 'SCHEDULED',
  scheduled_for    timestamptz NOT NULL,
  published_at     timestamptz,
  external_post_id text,
  error            text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'PUBLISHED') = (published_at IS NOT NULL)),
  FOREIGN KEY (approval_id, adaptation_id, version_id)
    REFERENCES approvals (id, adaptation_id, version_id),   -- solo se publica lo aprobado, esa version
  FOREIGN KEY (client_id, adaptation_id) REFERENCES channel_adaptations (client_id, id)
);
CREATE UNIQUE INDEX publications_active_uq ON publications (adaptation_id, version_id)
  WHERE status IN ('SCHEDULED', 'PUBLISHING', 'PUBLISHED');
CREATE INDEX publications_client_status_idx ON publications (client_id, status, scheduled_for);

CREATE TABLE change_requests (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id             uuid NOT NULL,
  batch_id              uuid NOT NULL,
  type                  change_request_type NOT NULL,
  item_adaptation_id    uuid,              -- solo ITEM: adaptacion afectada
  item_version_id       uuid,              -- solo ITEM: version exacta que se pide cambiar
  requested_by          uuid NOT NULL REFERENCES auth.users(id),
  notes                 text NOT NULL CHECK (length(btrim(notes)) > 0),
  status                change_request_status NOT NULL DEFAULT 'OPEN',
  resolved_by           uuid REFERENCES auth.users(id),
  resolved_at           timestamptz,
  resolution_version_id uuid,              -- solo ITEM: version que atendio la solicitud
  created_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, id),
  UNIQUE (id, batch_id),
  UNIQUE (client_id, id, type),
  CHECK ((type = 'ITEM') = (item_adaptation_id IS NOT NULL)),
  CHECK ((item_adaptation_id IS NULL) = (item_version_id IS NULL)),
  CHECK (item_adaptation_id IS NOT NULL OR resolution_version_id IS NULL),
  CHECK ((status = 'RESOLVED') = (resolved_at IS NOT NULL)),
  FOREIGN KEY (client_id, batch_id)              REFERENCES content_batches (client_id, id),
  FOREIGN KEY (client_id, item_adaptation_id)    REFERENCES channel_adaptations (client_id, id),
  FOREIGN KEY (item_adaptation_id, batch_id)     REFERENCES channel_adaptations (id, batch_id),
  FOREIGN KEY (item_adaptation_id, item_version_id)       REFERENCES adaptation_versions (adaptation_id, id),
  FOREIGN KEY (item_adaptation_id, resolution_version_id) REFERENCES adaptation_versions (adaptation_id, id)
);
CREATE INDEX change_requests_client_status_idx ON change_requests (client_id, status);
CREATE INDEX change_requests_item_idx ON change_requests (item_adaptation_id);

CREATE TABLE change_request_targets (     -- solo solicitudes de LOTE: foto de que version de cada adaptacion
  request_id            uuid NOT NULL,
  client_id             uuid NOT NULL,
  batch_id              uuid NOT NULL,
  request_type          change_request_type NOT NULL DEFAULT 'BATCH' CHECK (request_type = 'BATCH'),
  adaptation_id         uuid NOT NULL,
  version_id            uuid NOT NULL,
  resolution_version_id uuid,
  PRIMARY KEY (request_id, adaptation_id),
  FOREIGN KEY (client_id, request_id, request_type) REFERENCES change_requests (client_id, id, type),
  FOREIGN KEY (request_id, batch_id)         REFERENCES change_requests (id, batch_id),
  FOREIGN KEY (client_id, adaptation_id)     REFERENCES channel_adaptations (client_id, id),
  FOREIGN KEY (adaptation_id, batch_id)      REFERENCES channel_adaptations (id, batch_id),
  FOREIGN KEY (adaptation_id, version_id)    REFERENCES adaptation_versions (adaptation_id, id),
  FOREIGN KEY (adaptation_id, resolution_version_id) REFERENCES adaptation_versions (adaptation_id, id)
);

CREATE TABLE audit_logs (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  client_id     uuid REFERENCES clients(id),       -- NULL = accion de plataforma
  actor_user_id uuid REFERENCES auth.users(id),
  action        text NOT NULL,
  entity_type   text NOT NULL,
  entity_id     uuid,
  metadata      jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip            inet,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_client_time_idx ON audit_logs (client_id, created_at DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, entity_id);

-- =====================================================================================
-- 5. REGLAS DE INTEGRIDAD QUE SQL DECLARATIVO NO PUEDE EXPRESAR (disparadores)
-- =====================================================================================
CREATE FUNCTION block_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% es de solo anexar', TG_TABLE_NAME;
END;
$$;
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION block_mutation();
CREATE TRIGGER adaptation_versions_append_only BEFORE UPDATE OR DELETE ON adaptation_versions
  FOR EACH ROW EXECUTE FUNCTION block_mutation();
CREATE TRIGGER approvals_append_only BEFORE UPDATE OR DELETE ON approvals
  FOR EACH ROW EXECUTE FUNCTION block_mutation();

-- Maquina de estados de la adaptacion
CREATE FUNCTION adaptation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  version_changed boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.review_status <> 'PENDING_REVIEW' THEN
      RAISE EXCEPTION 'una adaptacion nace en PENDING_REVIEW';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.client_id <> OLD.client_id OR NEW.batch_id <> OLD.batch_id
     OR NEW.item_id <> OLD.item_id OR NEW.channel_code <> OLD.channel_code THEN
    RAISE EXCEPTION 'cliente, lote, pieza y canal de una adaptacion no cambian';
  END IF;

  version_changed := NEW.current_version_id IS DISTINCT FROM OLD.current_version_id;

  IF NEW.review_status = OLD.review_status THEN
    IF version_changed AND OLD.review_status <> 'PENDING_REVIEW' THEN
      RAISE EXCEPTION 'la version solo cambia en PENDING_REVIEW o junto con una transicion valida (estado %)', OLD.review_status;
    END IF;
    RETURN NEW;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM review_transitions t
                 WHERE t.from_status = OLD.review_status AND t.to_status = NEW.review_status) THEN
    RAISE EXCEPTION 'transicion no permitida: % -> %', OLD.review_status, NEW.review_status;
  END IF;

  IF NEW.review_status = 'APPROVED' THEN
    IF version_changed OR NOT EXISTS (SELECT 1 FROM approvals a
         WHERE a.adaptation_id = NEW.id AND a.version_id = NEW.current_version_id) THEN
      RAISE EXCEPTION 'APPROVED exige una aprobacion de la version actual';
    END IF;
  ELSIF NEW.review_status = 'CHANGES_REQUESTED' THEN
    IF version_changed THEN
      RAISE EXCEPTION 'solicitar cambios no cambia la version';
    END IF;
    IF NOT EXISTS (
         SELECT 1 FROM change_requests cr
          WHERE cr.status = 'OPEN' AND cr.item_adaptation_id = NEW.id
            AND cr.item_version_id = NEW.current_version_id
         UNION ALL
         SELECT 1 FROM change_request_targets t JOIN change_requests cr ON cr.id = t.request_id
          WHERE cr.status = 'OPEN' AND t.adaptation_id = NEW.id
            AND t.version_id = NEW.current_version_id) THEN
      RAISE EXCEPTION 'CHANGES_REQUESTED exige una solicitud abierta sobre la version actual';
    END IF;
    IF OLD.review_status = 'APPROVED' AND EXISTS (
         SELECT 1 FROM publications p
          WHERE p.adaptation_id = NEW.id AND p.version_id = OLD.current_version_id
            AND p.status IN ('SCHEDULED', 'PUBLISHING', 'PUBLISHED')) THEN
      RAISE EXCEPTION 'la version aprobada ya tiene publicacion activa';
    END IF;
  ELSIF NEW.review_status = 'IN_CORRECTION' THEN
    IF version_changed THEN
      RAISE EXCEPTION 'IN_CORRECTION no cambia la version';
    END IF;
  ELSIF NEW.review_status IN ('POST_CORRECTION_REVIEW', 'PENDING_REVIEW') THEN
    IF NOT version_changed OR NEW.current_version_id IS NULL THEN
      RAISE EXCEPTION '% exige una version nueva', NEW.review_status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER adaptation_guard_trg BEFORE INSERT OR UPDATE ON channel_adaptations
  FOR EACH ROW EXECUTE FUNCTION adaptation_guard();

-- Aprobacion: version actual, estado revisable y el autor no puede aprobar su propia version (D10)
CREATE FUNCTION approval_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  st review_status;
  cur uuid;
  author uuid;
BEGIN
  SELECT a.review_status, a.current_version_id INTO st, cur
    FROM channel_adaptations a WHERE a.id = NEW.adaptation_id;
  IF st NOT IN ('PENDING_REVIEW', 'POST_CORRECTION_REVIEW') THEN
    RAISE EXCEPTION 'no se puede aprobar una adaptacion en estado %', st;
  END IF;
  IF NEW.version_id IS DISTINCT FROM cur THEN
    RAISE EXCEPTION 'solo se aprueba la version actual';
  END IF;
  SELECT v.created_by INTO author FROM adaptation_versions v WHERE v.id = NEW.version_id;
  IF author IS NOT NULL AND author = NEW.approved_by THEN
    RAISE EXCEPTION 'el autor de la version no puede aprobarla';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER approval_guard_trg BEFORE INSERT ON approvals
  FOR EACH ROW EXECUTE FUNCTION approval_guard();

-- Solicitud de cambios: la version pedida debe ser la actual y la adaptacion debe poder recibir cambios
CREATE FUNCTION change_request_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  st review_status;
  cur uuid;
BEGIN
  IF NEW.type = 'ITEM' THEN
    SELECT a.review_status, a.current_version_id INTO st, cur
      FROM channel_adaptations a WHERE a.id = NEW.item_adaptation_id;
    IF st NOT IN ('PENDING_REVIEW', 'POST_CORRECTION_REVIEW', 'APPROVED') THEN
      RAISE EXCEPTION 'la adaptacion en estado % no admite solicitudes', st;
    END IF;
    IF NEW.item_version_id IS DISTINCT FROM cur THEN
      RAISE EXCEPTION 'la solicitud debe apuntar a la version actual (otra persona pudo cambiarla)';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER change_request_guard_trg BEFORE INSERT ON change_requests
  FOR EACH ROW EXECUTE FUNCTION change_request_guard();

CREATE FUNCTION change_request_target_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  st review_status;
  cur uuid;
BEGIN
  SELECT a.review_status, a.current_version_id INTO st, cur
    FROM channel_adaptations a WHERE a.id = NEW.adaptation_id;
  IF st NOT IN ('PENDING_REVIEW', 'POST_CORRECTION_REVIEW', 'APPROVED') THEN
    RAISE EXCEPTION 'la adaptacion en estado % no admite solicitudes', st;
  END IF;
  IF NEW.version_id IS DISTINCT FROM cur THEN
    RAISE EXCEPTION 'el objetivo debe ser la version actual de la adaptacion';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER change_request_target_guard_trg BEFORE INSERT ON change_request_targets
  FOR EACH ROW EXECUTE FUNCTION change_request_target_guard();

-- Publicacion: solo la version actual y aprobada
CREATE FUNCTION publication_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  st review_status;
  cur uuid;
BEGIN
  SELECT a.review_status, a.current_version_id INTO st, cur
    FROM channel_adaptations a WHERE a.id = NEW.adaptation_id;
  IF st <> 'APPROVED' OR NEW.version_id IS DISTINCT FROM cur THEN
    RAISE EXCEPTION 'solo se publica la version actual mientras la adaptacion esta APPROVED';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER publication_guard_trg BEFORE INSERT ON publications
  FOR EACH ROW EXECUTE FUNCTION publication_guard();

-- =====================================================================================
-- 6. DERIVADOS: estado del lote (no se almacena)
-- =====================================================================================
CREATE VIEW content_batch_status WITH (security_invoker = true) AS
SELECT b.client_id,
       b.id AS batch_id,
       count(DISTINCT a.id) AS adaptations_total,
       count(DISTINCT a.id) FILTER (WHERE a.review_status = 'APPROVED') AS adaptations_approved,
       count(DISTINCT a.id) FILTER (WHERE a.review_status IN ('CHANGES_REQUESTED', 'IN_CORRECTION')) AS adaptations_in_changes,
       count(DISTINCT p.adaptation_id) AS adaptations_published,
       CASE
         WHEN count(DISTINCT a.id) = 0 THEN 'EMPTY'
         WHEN count(DISTINCT a.id) FILTER (WHERE a.review_status = 'APPROVED') = count(DISTINCT a.id) THEN 'APPROVED'
         WHEN count(DISTINCT a.id) FILTER (WHERE a.review_status IN ('CHANGES_REQUESTED', 'IN_CORRECTION')) > 0 THEN 'CHANGES_PENDING'
         ELSE 'IN_REVIEW'
       END AS batch_status
  FROM content_batches b
  LEFT JOIN channel_adaptations a ON a.batch_id = b.id
  LEFT JOIN publications p ON p.adaptation_id = a.id AND p.version_id = a.current_version_id
                          AND p.status = 'PUBLISHED'
 GROUP BY b.client_id, b.id;

-- =====================================================================================
-- 7. AISLAMIENTO POR FILA (RLS)
-- =====================================================================================
-- La aplicacion fija por TRANSACCION: set_config('app.client_id', <uuid>, true) y
-- set_config('app.user_id', <uuid>, true). Con "true" el valor muere al terminar la transaccion,
-- de modo que una conexion reutilizada nunca hereda la empresa anterior.
-- Si falta el contexto, las politicas no devuelven filas (falla cerrada).
CREATE FUNCTION app_client_id() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.client_id', true), '')::uuid $$;

CREATE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

-- El usuario del contexto es miembro ACTIVO de la empresa del contexto y la empresa esta ACTIVA.
-- Corre con los derechos de quien llama: las politicas de memberships y clients se le aplican.
CREATE FUNCTION app_is_member(cid uuid) RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT cid IS NOT NULL
      AND cid = app_client_id()
      AND EXISTS (SELECT 1 FROM memberships m
                   WHERE m.client_id = cid AND m.user_id = app_user_id() AND m.status = 'ACTIVE')
      AND EXISTS (SELECT 1 FROM clients c WHERE c.id = cid AND c.status = 'ACTIVE') $$;

-- Tablas de contenido con client_id
DO $$
DECLARE
  t text;
  mutable_tables text[] := ARRAY['campaigns','content_batches','content_items','channel_adaptations',
                                 'change_requests','change_request_targets','publications'];
  append_tables  text[] := ARRAY['adaptation_versions','approvals'];
BEGIN
  FOREACH t IN ARRAY mutable_tables || append_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY app_select ON %I FOR SELECT TO marevix_app USING (app_is_member(client_id))', t);
    EXECUTE format('CREATE POLICY app_insert ON %I FOR INSERT TO marevix_app WITH CHECK (app_is_member(client_id))', t);
    EXECUTE format('CREATE POLICY platform_select ON %I FOR SELECT TO marevix_platform USING (true)', t);
  END LOOP;
  FOREACH t IN ARRAY mutable_tables LOOP
    EXECUTE format('CREATE POLICY app_update ON %I FOR UPDATE TO marevix_app USING (app_is_member(client_id)) WITH CHECK (app_is_member(client_id))', t);
  END LOOP;
  -- Sin politica de UPDATE ni DELETE en las de solo anexar, y sin DELETE en ninguna: baja logica.
END $$;

-- audit_logs: la app solo anexa lo de su empresa y lo lee; la plataforma anexa (client_id NULL) y lee todo
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY app_select ON audit_logs FOR SELECT TO marevix_app USING (app_is_member(client_id));
CREATE POLICY app_insert ON audit_logs FOR INSERT TO marevix_app WITH CHECK (app_is_member(client_id));
CREATE POLICY platform_select ON audit_logs FOR SELECT TO marevix_platform USING (true);
CREATE POLICY platform_insert ON audit_logs FOR INSERT TO marevix_platform WITH CHECK (true);

-- clients: ver la propia empresa y las empresas donde se es miembro (selector); editar solo ajustes
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients FORCE ROW LEVEL SECURITY;
CREATE POLICY app_select ON clients FOR SELECT TO marevix_app USING (
  EXISTS (SELECT 1 FROM memberships m
           WHERE m.client_id = clients.id AND m.user_id = app_user_id() AND m.status = 'ACTIVE'));
CREATE POLICY app_update ON clients FOR UPDATE TO marevix_app
  USING (app_is_member(id)) WITH CHECK (app_is_member(id));
CREATE POLICY platform_all ON clients FOR ALL TO marevix_platform USING (true) WITH CHECK (true);

-- memberships: ver las propias o las de la empresa activa; gestionar solo las de la empresa activa
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY app_select ON memberships FOR SELECT TO marevix_app
  USING (user_id = app_user_id() OR client_id = app_client_id());
CREATE POLICY app_insert ON memberships FOR INSERT TO marevix_app
  WITH CHECK (client_id = app_client_id());
CREATE POLICY app_update ON memberships FOR UPDATE TO marevix_app
  USING (client_id = app_client_id()) WITH CHECK (client_id = app_client_id());
CREATE POLICY platform_all ON memberships FOR ALL TO marevix_platform USING (true) WITH CHECK (true);

-- platform_assignments: cada quien ve la suya; la gestiona la plataforma
ALTER TABLE platform_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_assignments FORCE ROW LEVEL SECURITY;
CREATE POLICY app_select ON platform_assignments FOR SELECT TO marevix_app USING (user_id = app_user_id());
CREATE POLICY platform_all ON platform_assignments FOR ALL TO marevix_platform USING (true) WITH CHECK (true);

-- auth.users: la app ve solo a si mismo y a los miembros de su empresa activa, y solo 4 columnas
ALTER TABLE auth.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth.users FORCE ROW LEVEL SECURITY;
CREATE POLICY app_select ON auth.users FOR SELECT TO marevix_app USING (
  id = app_user_id()
  OR EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = users.id AND m.client_id = app_client_id()));
CREATE POLICY platform_rw ON auth.users FOR ALL TO marevix_platform USING (true) WITH CHECK (true);
CREATE POLICY auth_all ON auth.users FOR ALL TO marevix_auth USING (true) WITH CHECK (true);

-- =====================================================================================
-- 8. PRIVILEGIOS (minimo necesario; ningun DELETE para la app)
-- =====================================================================================
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public, auth TO marevix_app, marevix_platform;
GRANT USAGE ON SCHEMA auth TO marevix_auth;
GRANT USAGE ON SCHEMA public TO marevix_auth;

GRANT SELECT ON roles, permissions, role_permissions, channels, review_transitions
  TO marevix_app, marevix_platform;
GRANT EXECUTE ON FUNCTION app_client_id(), app_user_id(), app_is_member(uuid)
  TO marevix_app, marevix_platform;

-- app
GRANT SELECT ON clients, memberships, platform_assignments, content_batch_status TO marevix_app;
GRANT UPDATE (settings, timezone, updated_at) ON clients TO marevix_app;     -- no puede cambiar estado ni nombre legal
GRANT INSERT ON memberships TO marevix_app;
GRANT UPDATE (role_id, status) ON memberships TO marevix_app;
GRANT SELECT (id, email, name, status) ON auth.users TO marevix_app;
GRANT SELECT, INSERT, UPDATE ON campaigns, content_batches, content_items, channel_adaptations,
                                change_requests, change_request_targets, publications TO marevix_app;
GRANT SELECT, INSERT ON adaptation_versions, approvals, audit_logs TO marevix_app;

-- plataforma: lectura global de contenido; gestion de empresas, membresias y usuarios; auditoria
GRANT SELECT ON campaigns, content_batches, content_items, channel_adaptations, adaptation_versions,
                approvals, publications, change_requests, change_request_targets, audit_logs,
                content_batch_status TO marevix_platform;
GRANT SELECT, INSERT, UPDATE ON clients, memberships, platform_assignments TO marevix_platform;
GRANT INSERT ON audit_logs TO marevix_platform;
GRANT SELECT, UPDATE (status) ON auth.users TO marevix_platform;

-- autenticacion: todo el esquema auth, nada del contenido
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.users, auth.accounts, auth.sessions, auth.verifications TO marevix_auth;
