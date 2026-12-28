CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY,
 email TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 password_salt TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','venue_owner','admin')),
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS app_state (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 state_key TEXT NOT NULL,
 value_json TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(user_id,state_key)
);
CREATE TABLE IF NOT EXISTS favorites (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 venue_id TEXT NOT NULL,
 created_at TEXT NOT NULL,
 PRIMARY KEY(user_id,venue_id)
);
CREATE TABLE IF NOT EXISTS collections (
 id TEXT NOT NULL,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 venue_ids_json TEXT NOT NULL DEFAULT '[]',
 created_at TEXT NOT NULL,
 PRIMARY KEY(user_id,id)
);
CREATE TABLE IF NOT EXISTS swipe_votes (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 venue_id TEXT NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('like','pass')),
 updated_at TEXT NOT NULL,
 PRIMARY KEY(user_id,venue_id)
);
CREATE TABLE IF NOT EXISTS venues (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 category TEXT NOT NULL CHECK(category IN ('cafe','bar','restaurant')),
 neighborhood TEXT NOT NULL,
 address TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 1000),
 latitude REAL,
 longitude REAL,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending_review','published')),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_venues_public ON venues(status,category,neighborhood);
CREATE INDEX IF NOT EXISTS idx_venues_owner ON venues(owner_id,status);
CREATE TABLE IF NOT EXISTS reservations (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 venue_id TEXT NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
 start_at TEXT NOT NULL,
 party_size INTEGER NOT NULL CHECK(party_size BETWEEN 1 AND 12),
 notes TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','rejected','cancelled')),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reservations_venue_time ON reservations(venue_id,start_at,status);
CREATE INDEX IF NOT EXISTS idx_reservations_user ON reservations(user_id,created_at);
CREATE TABLE IF NOT EXISTS reviews (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 venue_id TEXT NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
 rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
 comment TEXT NOT NULL,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(user_id,venue_id)
);
CREATE INDEX IF NOT EXISTS idx_reviews_venue ON reviews(venue_id,created_at);
