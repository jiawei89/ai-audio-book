-- AI Audio Book: initial schema. Applied with:
--   npx wrangler d1 migrations apply DB --env preview --remote
--   npx wrangler d1 migrations apply DB --env production --remote
-- The auth kit (lib/shipsite-auth.mjs) creates and owns its own tables
-- (shipsite_auth_attempts, shipsite_auth_identities, shipsite_sessions) the
-- first time it runs; they are not created here.

-- Aggregate visitor events (POST /api/_site/events). One row per accepted
-- event; sid is the consented-session id and is stored only when present
-- (aggregate mode stores NULL).
CREATE TABLE IF NOT EXISTS shipsite_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts_ms INTEGER NOT NULL,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name_ts ON shipsite_events(name, ts_ms);

-- Contact form messages (POST /api/_site/contact).
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at_ms INTEGER NOT NULL,
  email TEXT NOT NULL,
  name TEXT,
  message TEXT NOT NULL,
  page TEXT,
  ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX IF NOT EXISTS idx_shipsite_contact_created ON shipsite_contact_messages(created_at_ms);

-- Orders, one row per checkout attempt, bound to the buyer session before the
-- redirect. Granting stays keyed by provider order id (idempotent).
CREATE TABLE IF NOT EXISTS shipsite_pay_orders (
  id TEXT PRIMARY KEY,
  user_sub TEXT,
  tier TEXT NOT NULL,
  period TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  provider TEXT NOT NULL DEFAULT 'stripe',
  mode TEXT NOT NULL,
  provider_order_id TEXT UNIQUE,
  provider_session_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER
);
CREATE INDEX IF NOT EXISTS idx_shipsite_pay_orders_user ON shipsite_pay_orders(user_sub, created_at_ms);

-- Entitlements granted by verified payment (or later by the owner).
CREATE TABLE IF NOT EXISTS shipsite_entitlements (
  user_sub TEXT NOT NULL,
  tier TEXT NOT NULL,
  period TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  current_period_end_ms INTEGER,
  source TEXT NOT NULL DEFAULT 'stripe',
  provider_order_id TEXT,
  updated_at_ms INTEGER,
  PRIMARY KEY (user_sub, tier)
);

-- The kit reads the active plan from here (tier, current_period_end,
-- client_ref, status).
CREATE TABLE IF NOT EXISTS shipsite_plans (
  client_ref TEXT NOT NULL,
  tier TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  current_period_end_ms INTEGER,
  updated_at_ms INTEGER,
  PRIMARY KEY (client_ref)
);

-- Cloud narration usage per signed-in account per billing month
-- (POST /api/tts/generate bills into this; GET /api/tts/usage reads it).
CREATE TABLE IF NOT EXISTS shipsite_metered_usage (
  user_sub TEXT NOT NULL,
  month TEXT NOT NULL,              -- 'YYYY-MM', UTC
  audio_seconds INTEGER NOT NULL DEFAULT 0,
  minutes_charged REAL NOT NULL DEFAULT 0,
  jobs INTEGER NOT NULL DEFAULT 0,
  updated_at_ms INTEGER,
  PRIMARY KEY (user_sub, month)
);
