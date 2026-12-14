CREATE TABLE IF NOT EXISTS workspace_files (
    id text PRIMARY KEY,
    owner_id bigint REFERENCES auth_users(id) ON DELETE SET NULL,
    kind text NOT NULL CHECK (kind IN ('upload', 'efficacy')),
    name text NOT NULL,
    size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
    sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS workspace_files_owner_idx ON workspace_files (owner_id);

CREATE TABLE IF NOT EXISTS workspace_efficacy_runs (
    input_file_id text PRIMARY KEY REFERENCES workspace_files(id),
    scene_id text NOT NULL,
    result jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS workspace_efficacy_scene_idx
    ON workspace_efficacy_runs (scene_id, created_at DESC, input_file_id DESC);

CREATE TABLE IF NOT EXISTS workspace_setup_drafts (
    user_id bigint PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
    configuration jsonb NOT NULL
);
