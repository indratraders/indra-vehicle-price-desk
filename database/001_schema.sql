CREATE TABLE IF NOT EXISTS vehicles (
  id serial PRIMARY KEY,
  make text NOT NULL,
  model text NOT NULL,
  model_code text NOT NULL,
  drive_type text NOT NULL,
  grade text NOT NULL,
  fuel text NOT NULL,
  color text NOT NULL,
  km integer NOT NULL DEFAULT 0 CHECK (km >= 0),
  year integer NOT NULL CHECK (year BETWEEN 1900 AND 2200),
  price integer NOT NULL CHECK (price >= 0),
  discount integer NOT NULL DEFAULT 0 CHECK (discount >= 0),
  special_price integer CHECK (special_price IS NULL OR special_price >= 0),
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  km_min integer NOT NULL DEFAULT 0 CHECK (km_min >= 0),
  km_max integer NOT NULL DEFAULT 0 CHECK (km_max >= km_min),
  discount_note text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS login_attempts (
  key text PRIMARY KEY,
  failures integer NOT NULL DEFAULT 0,
  window_started_at bigint NOT NULL,
  blocked_until bigint NOT NULL DEFAULT 0,
  updated_at bigint NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id serial PRIMARY KEY,
  action text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  vehicle_label text NOT NULL,
  actor text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id integer NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  username text NOT NULL,
  read_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id, username)
);

CREATE TABLE IF NOT EXISTS app_metadata (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS vehicles_make_model_idx ON vehicles (make, model);
CREATE INDEX IF NOT EXISTS vehicles_year_idx ON vehicles (year);
CREATE INDEX IF NOT EXISTS notifications_created_idx ON notifications (created_at DESC);
CREATE INDEX IF NOT EXISTS login_attempts_updated_idx ON login_attempts (updated_at);
