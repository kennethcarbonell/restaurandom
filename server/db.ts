import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { BUILT_IN_CATEGORIES } from './seed.ts';

export type DB = DatabaseSync;

/** Runs fn inside a transaction (nested calls join the outer one). */
export function transaction<T>(db: DB, fn: () => T): T {
  if (db.isTransaction) return fn();
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/**
 * Schema migrations, applied in order. Each entry runs once; the index of the
 * last applied migration is stored in SQLite's user_version pragma.
 * Never edit an old entry: append a new one instead.
 */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE users (
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE,
    display_name  TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );

  -- user_id NULL = built-in category shared by everyone.
  CREATE TABLE categories (
    id          INTEGER PRIMARY KEY,
    user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('cuisine','style','custom')),
    emoji       TEXT,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE UNIQUE INDEX categories_owner_name ON categories (ifnull(user_id, 0), lower(name));

  CREATE TABLE spots (
    id               INTEGER PRIMARY KEY,
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name             TEXT NOT NULL,
    area             TEXT,
    address          TEXT,
    price            INTEGER CHECK (price BETWEEN 1 AND 4),
    notes            TEXT,
    url              TEXT,
    favorite         INTEGER NOT NULL DEFAULT 0,
    lat              REAL,
    lon              REAL,
    source           TEXT,          -- e.g. 'geoapify', 'photon'; NULL = typed in by hand
    source_id        TEXT,
    created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX spots_user ON spots (user_id);

  CREATE TABLE spot_categories (
    spot_id      INTEGER NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
    category_id  INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (spot_id, category_id)
  );

  CREATE TABLE visits (
    id          INTEGER PRIMARY KEY,
    spot_id     INTEGER NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
    visited_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX visits_spot ON visits (spot_id, visited_at);
  `,
  `
  -- Per-user emoji choice for built-in categories (custom ones store it directly).
  CREATE TABLE category_prefs (
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id  INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    emoji        TEXT,
    PRIMARY KEY (user_id, category_id)
  );
  `,
  `
  -- Per-user search center and radius (NULL = use the server defaults).
  CREATE TABLE user_settings (
    user_id              INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    search_label         TEXT,
    search_lat           REAL,
    search_lon           REAL,
    search_radius_miles  REAL
  );
  `,
  `
  -- Per-user group for built-in categories (NULL = the default group).
  ALTER TABLE category_prefs ADD COLUMN kind TEXT;
  `,
  `
  -- New "Dining" group (kind 'service': sit-down, takeout, ...). SQLite can't
  -- change a CHECK constraint in place, so rebuild categories keeping every id.
  CREATE TABLE categories_new (
    id          INTEGER PRIMARY KEY,
    user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('cuisine','style','service','custom')),
    emoji       TEXT,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  INSERT INTO categories_new (id, user_id, name, kind, emoji, created_at)
    SELECT id, user_id, name, kind, emoji, created_at FROM categories;
  DROP TABLE categories;
  ALTER TABLE categories_new RENAME TO categories;
  CREATE UNIQUE INDEX categories_owner_name ON categories (ifnull(user_id, 0), lower(name));

  -- Sit-down moves from Type to Dining, and the other dining built-ins arrive.
  UPDATE categories SET kind = 'service' WHERE user_id IS NULL AND name = 'Sit-down';
  UPDATE category_prefs SET kind = NULL
    WHERE kind = 'service' AND category_id IN (SELECT id FROM categories WHERE kind = 'service');
  INSERT OR IGNORE INTO categories (user_id, name, kind, emoji) VALUES
    (NULL, 'Sit-down', 'service', '🍽️'),
    (NULL, 'Takeout', 'service', '🛍️'),
    (NULL, 'Delivery', 'service', '🛵'),
    (NULL, 'Drive-thru', 'service', '🚗'),
    (NULL, 'Counter service', 'service', '🧾'),
    (NULL, 'Buffet', 'service', '🍱'),
    (NULL, 'Food truck', 'service', '🚚');

  -- Someone who already made their own "Takeout" etc. keeps it: their spots move
  -- to the built-in one, keeping their emoji and group as their own choice.
  CREATE TEMP TABLE dup AS
    SELECT c.id AS old_id, c.user_id, c.kind, c.emoji, b.id AS new_id, b.emoji AS default_emoji
    FROM categories c
    JOIN categories b ON b.user_id IS NULL AND b.kind = 'service' AND lower(b.name) = lower(c.name)
    WHERE c.user_id IS NOT NULL;
  INSERT OR IGNORE INTO spot_categories (spot_id, category_id)
    SELECT sc.spot_id, d.new_id FROM spot_categories sc JOIN dup d ON d.old_id = sc.category_id;
  INSERT OR REPLACE INTO category_prefs (user_id, category_id, emoji, kind)
    SELECT user_id, new_id,
      CASE WHEN emoji IS NOT NULL AND emoji IS NOT default_emoji THEN emoji END,
      CASE WHEN kind <> 'service' THEN kind END
    FROM dup
    WHERE (emoji IS NOT NULL AND emoji IS NOT default_emoji) OR kind <> 'service';
  DELETE FROM spot_categories WHERE category_id IN (SELECT old_id FROM dup);
  DELETE FROM categories WHERE id IN (SELECT old_id FROM dup);
  DROP TABLE dup;
  `,
  `
  -- Real accounts. Until someone sets a password, the app keeps working as
  -- before (open, or APP_PASSWORD) as user 1, who becomes the admin.
  ALTER TABLE users ADD COLUMN password_hash TEXT;
  ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;
  -- Bumped on password change, which signs out every other device.
  ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0;
  UPDATE users SET is_admin = 1 WHERE id = 1;
  CREATE UNIQUE INDEX users_username ON users (lower(username));

  -- One-time invite links. Only a hash of the token is stored.
  CREATE TABLE invites (
    id          INTEGER PRIMARY KEY,
    token_hash  TEXT NOT NULL UNIQUE,
    created_by  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    expires_at  TEXT NOT NULL,
    used_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    used_at     TEXT
  );
  `,
];

export function openDb(file: string): DB {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  // Uses Node's built-in SQLite, so there are no native modules to compile.
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db);
  seed(db);
  return db;
}

function migrate(db: DB) {
  const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  if (current >= MIGRATIONS.length) return;
  // Table rebuilds need foreign keys off (it can only change outside a
  // transaction), so a dropped table doesn't cascade-delete its references.
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    for (let i = current; i < MIGRATIONS.length; i++) {
      transaction(db, () => {
        db.exec(MIGRATIONS[i]);
        const broken = db.prepare('PRAGMA foreign_key_check').all();
        if (broken.length) throw new Error(`Migration ${i + 1} broke ${broken.length} foreign key(s)`);
        db.exec(`PRAGMA user_version = ${i + 1}`);
      });
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

function seed(db: DB) {
  // User 1 owns everything made before accounts were set up, and is the admin.
  db.prepare(
    `INSERT OR IGNORE INTO users (id, username, display_name, is_admin) VALUES (1, 'me', 'Me', 1)`,
  ).run();

  const insert = db.prepare(
    `INSERT OR IGNORE INTO categories (user_id, name, kind, emoji) VALUES (NULL, ?, ?, ?)`,
  );
  transaction(db, () => {
    for (const c of BUILT_IN_CATEGORIES) insert.run(c.name, c.kind, c.emoji);
  });
}
