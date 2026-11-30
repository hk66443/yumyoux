CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'user')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('user', 'guest')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mailboxes (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_enc text NOT NULL,
  client_id text NOT NULL,
  refresh_token_enc text NOT NULL,
  graph_access_token_enc text,
  graph_access_expires_at timestamptz,
  imap_access_token_enc text,
  imap_access_expires_at timestamptz,
  status text NOT NULL DEFAULT 'untested' CHECK (status IN ('untested', 'ok', 'auth_failed', 'api_error')),
  status_detail text,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS domains (
  id uuid PRIMARY KEY,
  name text NOT NULL UNIQUE,
  mailbox_id uuid REFERENCES mailboxes(id),
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_domains (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  domain_id uuid NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, domain_id)
);

CREATE TABLE IF NOT EXISTS guest_domains (
  domain_id uuid PRIMARY KEY REFERENCES domains(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sender_rules (
  id uuid PRIMARY KEY,
  value text NOT NULL UNIQUE,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  window_minutes int NOT NULL DEFAULT 5,
  message_limit int NOT NULL DEFAULT 2,
  guest_enabled boolean NOT NULL DEFAULT false,
  guest_password_enc text,
  auth_lock_epoch bigint NOT NULL DEFAULT 0,
  github_repo text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid,
  actor_name text,
  ip text,
  action text NOT NULL,
  target text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS query_logs (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid,
  actor_name text NOT NULL,
  ip text,
  address text NOT NULL,
  outcome text NOT NULL,
  count int NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS audit_logs_at_idx ON audit_logs (at DESC);
CREATE INDEX IF NOT EXISTS query_logs_at_idx ON query_logs (at DESC);

INSERT INTO app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS github_repo text NOT NULL DEFAULT '';

ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS admin_base text NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS history_keep_hours int NOT NULL DEFAULT 24;
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS audit_keep_days int NOT NULL DEFAULT 180;
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS query_keep_days int NOT NULL DEFAULT 30;
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS server_log_hours int NOT NULL DEFAULT 24;

CREATE TABLE IF NOT EXISTS inbox_history (
  id uuid PRIMARY KEY,
  owner_key text NOT NULL,
  address text NOT NULL,
  domain_name text NOT NULL,
  prefix text NOT NULL DEFAULT '',
  mode text NOT NULL,
  count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inbox_history_owner_idx ON inbox_history (owner_key, created_at DESC);

ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS site_name text NOT NULL DEFAULT '魔法少女';
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS site_avatar text NOT NULL DEFAULT '';
