CREATE TABLE IF NOT EXISTS auth_users (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username text COLLATE "C" NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9._-]{1,32}$'),
    display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 32),
    role text NOT NULL CHECK (role IN ('admin', 'researcher')),
    active boolean NOT NULL DEFAULT true,
    password_hash text NOT NULL,
    must_change_password boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash bytea PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions (user_id);
CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx ON auth_sessions (expires_at);

CREATE TABLE IF NOT EXISTS auth_audit_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    action text NOT NULL,
    actor_id bigint NOT NULL,
    actor_username text NOT NULL,
    target_id bigint NOT NULL,
    target_username text NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_login_attempts (
    username text PRIMARY KEY,
    attempts integer NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_login_attempts_expiry_idx ON auth_login_attempts (expires_at);

ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS pending_approval boolean NOT NULL DEFAULT false
    CHECK (NOT (pending_approval AND active));

-- Keep account IDs, sessions and data when merging the former read-only role.
UPDATE auth_users SET role = 'researcher' WHERE role = 'viewer';

ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS is_test_account boolean NOT NULL DEFAULT false;

-- Backfill accounts provisioned by older versions of the local development command.
UPDATE auth_users SET is_test_account = true
WHERE NOT is_test_account AND id IN (
    SELECT target_id FROM auth_audit_log WHERE action = 'local_developer_provisioned'
);

CREATE TABLE IF NOT EXISTS auth_registration_attempts (
    client_ip inet PRIMARY KEY,
    attempts integer NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_registration_attempts_expiry_idx ON auth_registration_attempts (expires_at);
