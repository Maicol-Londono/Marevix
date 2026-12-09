-- MAREVIX Fase 0: ESQUEMA PROPUESTO (PostgreSQL)
-- BORRADOR PARA REVISION. NO EJECUTAR contra ninguna base existente.
-- Solo debe aplicarse, tras aprobacion, en una base nueva y local de desarrollo.

-- ---------------------------------------------------------------- tipos
CREATE TYPE role_scope AS ENUM ('PLATFORM', 'CLIENT');
CREATE TYPE record_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE campaign_status AS ENUM ('DRAFT', 'ACTIVE', 'CLOSED');
CREATE TYPE content_status AS ENUM (
  'PENDING_REVIEW',          -- Pendiente de revision
  'APPROVED',                -- Aprobado
  'CHANGES_REQUESTED',       -- Correccion solicitada
  'IN_CORRECTION',           -- En proceso de correccion
  'POST_CORRECTION_REVIEW'   -- Revision posterior a correccion
);
CREATE TYPE change_request_type AS ENUM ('ITEM', 'BATCH');
CREATE TYPE change_request_status AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED');

-- ---------------------------------------------------------------- identidad y tenancy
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

CREATE TABLE roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key         text NOT NULL UNIQUE,          -- superadmin, client_admin, editor, approver, viewer
  name        text NOT NULL,
  scope       role_scope NOT NULL,
  is_system   boolean NOT NULL DEFAULT true, -- los de sistema no se borran
  description text
);

CREATE TABLE permissions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key         text NOT NULL UNIQUE,          -- p. ej. content:approve, users:manage
  scope       role_scope NOT NULL,
  description text
);

CREATE TABLE role_permissions (
  role_id       uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE users (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email            text NOT NULL,
  password_hash    text,                      -- NULL = invitado sin contrasena aun
  full_name        text NOT NULL,
  status           record_status NOT NULL DEFAULT 'ACTIVE',
  platform_role_id uuid REFERENCES roles(id), -- solo roles de ambito PLATFORM (validar en app/trigger)
  last_login_at    timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email));

CREATE TABLE memberships (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id  uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  role_id    uuid NOT NULL REFERENCES roles(id),   -- solo roles de ambito CLIENT (validar)
  status     record_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_id)
);
CREATE INDEX memberships_client_idx ON memberships (client_id);

CREATE TABLE user_sessions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash       bytea NOT NULL UNIQUE,          -- se guarda el hash, nunca el token
  active_client_id uuid REFERENCES clients(id),
  ip               inet,
  user_agent       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_seen_at     timestamptz NOT NULL DEFAULT now(),
  expires_at       timestamptz NOT NULL,
  revoked_at       timestamptz
);
CREATE INDEX user_sessions_user_active_idx ON user_sessions (user_id) WHERE revoked_at IS NULL;

-- Preparacion para recuperacion de contrasena (sin envio de correo en Fase 0)
CREATE TABLE password_reset_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- catalogo
CREATE TABLE channels (
  code   text PRIMARY KEY,                         -- INSTAGRAM, FACEBOOK, LINKEDIN...
  name   text NOT NULL,
  status record_status NOT NULL DEFAULT 'ACTIVE'
);

-- ---------------------------------------------------------------- contenido (todo con client_id)
CREATE TABLE campaigns (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id  uuid NOT NULL REFERENCES clients(id),
  name       text NOT NULL,
  objective  text,
  status     campaign_status NOT NULL DEFAULT 'DRAFT',
  starts_on  date,
  ends_on    date,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, id),                          -- habilita FK compuestas
  CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on)
);
CREATE INDEX campaigns_client_status_idx ON campaigns (client_id, status);

CREATE TABLE content_batches (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id   uuid NOT NULL,
  campaign_id uuid NOT NULL,
  week_start  date NOT NULL CHECK (extract(isodow FROM week_start) = 1),  -- lunes
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, id),
  UNIQUE (campaign_id, week_start),
  FOREIGN KEY (client_id, campaign_id) REFERENCES campaigns (client_id, id)
);
-- El estado del lote NO se guarda: se deriva de sus piezas.

CREATE TABLE content_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id       uuid NOT NULL,
  batch_id        uuid NOT NULL,
  channel_code    text NOT NULL REFERENCES channels(code),
  publish_date    date NOT NULL,                   -- debe caer dentro de la semana del lote (app/trigger)
  status          content_status NOT NULL DEFAULT 'PENDING_REVIEW',
  current_version int NOT NULL DEFAULT 1,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, id),
  UNIQUE (batch_id, publish_date, channel_code),
  FOREIGN KEY (client_id, batch_id) REFERENCES content_batches (client_id, id)
);
CREATE INDEX content_items_client_date_idx   ON content_items (client_id, publish_date);
CREATE INDEX content_items_client_status_idx ON content_items (client_id, status);

-- Entidad ADICIONAL propuesta (decision D8): versiones de imagen/copy por pieza
CREATE TABLE content_item_versions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id       uuid NOT NULL,
  content_item_id uuid NOT NULL,
  version_no      int  NOT NULL,
  image_key       text,                            -- clave en almacenamiento, no URL publica
  copy_text       text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, id),
  UNIQUE (content_item_id, version_no),
  FOREIGN KEY (client_id, content_item_id) REFERENCES content_items (client_id, id)
);

CREATE TABLE change_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id         uuid NOT NULL,
  batch_id          uuid NOT NULL,
  content_item_id   uuid,                          -- NULL cuando afecta a todo el lote
  target_version_id uuid,                          -- imagen/version seleccionada (solo ITEM)
  type              change_request_type NOT NULL,
  requested_by      uuid NOT NULL REFERENCES users(id),
  notes             text NOT NULL CHECK (length(btrim(notes)) > 0),
  status            change_request_status NOT NULL DEFAULT 'OPEN',
  resolved_by       uuid REFERENCES users(id),
  resolved_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK ((type = 'ITEM') = (content_item_id IS NOT NULL)),
  CHECK (type = 'ITEM' OR target_version_id IS NULL),
  FOREIGN KEY (client_id, batch_id)           REFERENCES content_batches (client_id, id),
  FOREIGN KEY (client_id, content_item_id)    REFERENCES content_items (client_id, id),
  FOREIGN KEY (client_id, target_version_id)  REFERENCES content_item_versions (client_id, id)
);
CREATE INDEX change_requests_client_status_idx ON change_requests (client_id, status);
CREATE INDEX change_requests_item_idx          ON change_requests (content_item_id);

-- ---------------------------------------------------------------- auditoria (solo anexar)
CREATE TABLE audit_logs (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  client_id     uuid REFERENCES clients(id),       -- NULL = accion de plataforma
  actor_user_id uuid REFERENCES users(id),
  action        text NOT NULL,                     -- p. ej. content.approve, user.deactivate
  entity_type   text NOT NULL,
  entity_id     uuid,
  metadata      jsonb NOT NULL DEFAULT '{}'::jsonb, -- sin secretos ni datos personales innecesarios
  ip            inet,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_client_time_idx ON audit_logs (client_id, created_at DESC);
CREATE INDEX audit_logs_entity_idx      ON audit_logs (entity_type, entity_id);

CREATE FUNCTION audit_logs_block_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs es de solo anexar';
END;
$$;
CREATE TRIGGER audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_block_mutation();

-- ---------------------------------------------------------------- aislamiento por fila (ejemplo)
-- Segunda barrera ademas del filtro en la capa de servicio. Se repetiria en cada tabla con client_id.
-- La app fija por transaccion: SET LOCAL app.client_id = '<uuid>'; SET LOCAL app.is_superadmin = 'true'|'false'.
ALTER TABLE content_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON content_items
  USING (
    client_id = nullif(current_setting('app.client_id', true), '')::uuid
    OR current_setting('app.is_superadmin', true) = 'true'
  );
