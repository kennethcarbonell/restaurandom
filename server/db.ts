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
const MIGRATIONS: string[] = [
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
  for (let i = current; i < MIGRATIONS.length; i++) {
    transaction(db, () => {
      db.exec(MIGRATIONS[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
    });
  }
}

function seed(db: DB) {
  // Single default user for now. Every row is already scoped by user_id,
  // so real accounts can be added later without reshaping the data.
  db.prepare(
    `INSERT OR IGNORE INTO users (id, username, display_name) VALUES (1, 'me', 'Me')`,
  ).run();

  const insert = db.prepare(
    `INSERT OR IGNORE INTO categories (user_id, name, kind, emoji) VALUES (NULL, ?, ?, ?)`,
  );
  transaction(db, () => {
    for (const c of BUILT_IN_CATEGORIES) insert.run(c.name, c.kind, c.emoji);
  });
}
