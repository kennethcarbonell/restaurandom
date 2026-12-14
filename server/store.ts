import { randomInt } from 'node:crypto';
import type { SQLInputValue } from 'node:sqlite';
import { transaction, type DB } from './db.ts';
import type { CategoryKind } from './seed.ts';

export type Category = {
  id: number;
  name: string;
  kind: CategoryKind;
  emoji: string | null;
  /** For built-ins: the emoji it ships with (emoji may be the user's own pick). */
  defaultEmoji: string | null;
  builtIn: boolean;
  spotCount: number;
};

export type Spot = {
  id: number;
  name: string;
  area: string | null;
  address: string | null;
  price: number | null;
  notes: string | null;
  url: string | null;
  favorite: boolean;
  lat: number | null;
  lon: number | null;
  source: string | null;
  sourceId: string | null;
  categoryIds: number[];
  visitCount: number;
  lastVisitedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SpotInput = {
  name: string;
  area?: string | null;
  address?: string | null;
  price?: number | null;
  notes?: string | null;
  url?: string | null;
  favorite?: boolean;
  lat?: number | null;
  lon?: number | null;
  source?: string | null;
  sourceId?: string | null;
  categoryIds?: number[];
};

export type SpotFilter = {
  q?: string;
  categoryIds?: number[];
  /** 'any' = spot has at least one of the categories; 'all' = has every one. */
  categoryMatch?: 'any' | 'all';
  prices?: number[];
  favoritesOnly?: boolean;
  /** Leave out spots visited within this many days. */
  notVisitedWithinDays?: number;
  excludeIds?: number[];
};

export type SearchLocation = { label: string; lat: number; lon: number };
export type UserSettings = {
  /** null = use the server's default center. */
  searchLocation: SearchLocation | null;
  /** null = use the server's default radius; 0 = no limit. */
  searchRadiusMiles: number | null;
};

export class NotFoundError extends Error {}
export class ConflictError extends Error {}

type SpotRow = {
  id: number;
  name: string;
  area: string | null;
  address: string | null;
  price: number | null;
  notes: string | null;
  url: string | null;
  favorite: number;
  lat: number | null;
  lon: number | null;
  source: string | null;
  source_id: string | null;
  created_at: string;
  updated_at: string;
  category_ids: string | null;
  visit_count: number;
  last_visited_at: string | null;
};

const SPOT_SELECT = `
  SELECT s.*,
    (SELECT group_concat(category_id) FROM spot_categories sc WHERE sc.spot_id = s.id) AS category_ids,
    (SELECT count(*) FROM visits v WHERE v.spot_id = s.id) AS visit_count,
    (SELECT max(visited_at) FROM visits v WHERE v.spot_id = s.id) AS last_visited_at
  FROM spots s
`;

function toSpot(r: SpotRow): Spot {
  return {
    id: r.id,
    name: r.name,
    area: r.area,
    address: r.address,
    price: r.price,
    notes: r.notes,
    url: r.url,
    favorite: r.favorite === 1,
    lat: r.lat,
    lon: r.lon,
    source: r.source,
    sourceId: r.source_id,
    categoryIds: r.category_ids ? r.category_ids.split(',').map(Number) : [],
    visitCount: r.visit_count,
    lastVisitedAt: r.last_visited_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const now = () => new Date().toISOString();

export class Store {
  db: DB;
  constructor(db: DB) {
    this.db = db;
  }

  // ---------- categories ----------

  listCategories(userId: number): Category[] {
    const rows = this.db
      .prepare(
        `SELECT c.id, c.name, coalesce(p.kind, c.kind) AS kind, coalesce(p.emoji, c.emoji) AS emoji, c.emoji AS default_emoji, c.user_id IS NULL AS built_in,
           (SELECT count(*) FROM spot_categories sc JOIN spots s ON s.id = sc.spot_id
             WHERE sc.category_id = c.id AND s.user_id = ?) AS spot_count
         FROM categories c
         LEFT JOIN category_prefs p ON p.category_id = c.id AND p.user_id = ?
         WHERE c.user_id IS NULL OR c.user_id = ?
         ORDER BY CASE coalesce(p.kind, c.kind) WHEN 'cuisine' THEN 0 WHEN 'style' THEN 1 WHEN 'service' THEN 2 ELSE 3 END, c.name COLLATE NOCASE`,
      )
      .all(userId, userId, userId) as {
      id: number;
      name: string;
      kind: CategoryKind;
      emoji: string | null;
      default_emoji: string | null;
      built_in: number;
      spot_count: number;
    }[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind,
      emoji: r.emoji,
      defaultEmoji: r.built_in === 1 ? r.default_emoji : null,
      builtIn: r.built_in === 1,
      spotCount: r.spot_count,
    }));
  }

  private assertCategoryNameFree(userId: number, name: string, exceptId?: number) {
    const clash = this.db
      .prepare(
        `SELECT id FROM categories WHERE (user_id IS NULL OR user_id = ?) AND lower(name) = lower(?) AND id IS NOT ?`,
      )
      .get(userId, name, exceptId ?? null);
    if (clash) throw new ConflictError(`A category named "${name}" already exists`);
  }

  /** kind is the group: 'cuisine', 'style' (shown as "Type"), 'service' (shown as "Dining") or 'custom' (shown as "Other"). */
  createCategory(userId: number, input: { name: string; emoji?: string | null; kind?: CategoryKind }): Category {
    this.assertCategoryNameFree(userId, input.name);
    const { lastInsertRowid } = this.db
      .prepare(`INSERT INTO categories (user_id, name, kind, emoji) VALUES (?, ?, ?, ?)`)
      .run(userId, input.name, input.kind ?? 'custom', input.emoji ?? null);
    return this.listCategories(userId).find((c) => c.id === Number(lastInsertRowid))!;
  }

  private ownCategory(userId: number, id: number) {
    const row = this.db
      .prepare(`SELECT id FROM categories WHERE id = ? AND user_id = ?`)
      .get(id, userId);
    if (!row) throw new NotFoundError('Category not found (built-in categories cannot be changed)');
  }

  /**
   * Custom categories: rename, change emoji or group. Built-in categories: the
   * emoji and group can change, only for this user (emoji null = back to default).
   */
  updateCategory(
    userId: number,
    id: number,
    input: { name?: string; emoji?: string | null; kind?: CategoryKind },
  ): Category {
    const cat = this.db
      .prepare(`SELECT id, user_id, name, kind FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)`)
      .get(id, userId) as { id: number; user_id: number | null; name: string; kind: CategoryKind } | undefined;
    if (!cat) throw new NotFoundError('Category not found');

    if (cat.user_id === null) {
      if (input.name !== undefined && input.name !== cat.name) {
        throw new ConflictError('Built-in categories can’t be renamed. Make your own category instead.');
      }
      // Emoji and group are this user's own choice, kept in category_prefs.
      const setPref = (column: 'emoji' | 'kind', value: string | null) => {
        this.db.prepare(`INSERT OR IGNORE INTO category_prefs (user_id, category_id) VALUES (?, ?)`).run(userId, id);
        this.db.prepare(`UPDATE category_prefs SET ${column} = ? WHERE user_id = ? AND category_id = ?`).run(value, userId, id);
      };
      if (input.kind !== undefined) setPref('kind', input.kind === cat.kind ? null : input.kind);
      if (input.emoji !== undefined) setPref('emoji', input.emoji);
      this.db
        .prepare(`DELETE FROM category_prefs WHERE user_id = ? AND category_id = ? AND emoji IS NULL AND kind IS NULL`)
        .run(userId, id);
      return this.listCategories(userId).find((c) => c.id === id)!;
    }

    if (input.name !== undefined) {
      this.assertCategoryNameFree(userId, input.name, id);
      this.db.prepare(`UPDATE categories SET name = ? WHERE id = ?`).run(input.name, id);
    }
    if (input.emoji !== undefined) {
      this.db.prepare(`UPDATE categories SET emoji = ? WHERE id = ?`).run(input.emoji, id);
    }
    if (input.kind !== undefined) {
      this.db.prepare(`UPDATE categories SET kind = ? WHERE id = ?`).run(input.kind, id);
    }
    return this.listCategories(userId).find((c) => c.id === id)!;
  }

  deleteCategory(userId: number, id: number) {
    this.ownCategory(userId, id);
    this.db.prepare(`DELETE FROM categories WHERE id = ?`).run(id);
  }

  private assertCategoriesUsable(userId: number, ids: number[]) {
    if (!ids.length) return;
    const found = this.db
      .prepare(
        `SELECT count(*) AS n FROM categories WHERE id IN (SELECT value FROM json_each(?))
           AND (user_id IS NULL OR user_id = ?)`,
      )
      .get(JSON.stringify([...new Set(ids)]), userId) as { n: number };
    if (found.n !== new Set(ids).size) throw new NotFoundError('Unknown category');
  }

  private visibleCategoryKinds(userId: number, ids: number[]): { id: number; kind: string }[] {
    return this.db
      .prepare(
        `SELECT c.id, coalesce(p.kind, c.kind) AS kind FROM categories c
           LEFT JOIN category_prefs p ON p.category_id = c.id AND p.user_id = ?
           WHERE c.id IN (SELECT value FROM json_each(?)) AND (c.user_id IS NULL OR c.user_id = ?)`,
      )
      .all(userId, JSON.stringify([...new Set(ids)]), userId) as { id: number; kind: string }[];
  }

  // ---------- spots ----------

  listSpots(userId: number, f: SpotFilter = {}): Spot[] {
    const where: string[] = ['s.user_id = @userId'];
    const params: Record<string, SQLInputValue> = { userId };

    if (f.q?.trim()) {
      // Matches name, area, address, notes, or the name of any of its categories.
      where.push(`(
        s.name LIKE @q ESCAPE '\\' OR s.area LIKE @q ESCAPE '\\' OR s.address LIKE @q ESCAPE '\\'
        OR s.notes LIKE @q ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM spot_categories sc JOIN categories c ON c.id = sc.category_id
                   WHERE sc.spot_id = s.id AND c.name LIKE @q ESCAPE '\\')
      )`);
      params.q = `%${f.q.trim().replace(/[\\%_]/g, (m) => '\\' + m)}%`;
    }
    // Ids of deleted (or someone else's) categories are ignored, so a stale
    // saved filter never empties the list.
    const cats = f.categoryIds?.length ? this.visibleCategoryKinds(userId, f.categoryIds) : [];
    if (cats.length) {
      if (f.categoryMatch === 'all') {
        params.cats = JSON.stringify(cats.map((c) => c.id));
        params.catCount = cats.length;
        where.push(`(SELECT count(*) FROM spot_categories sc WHERE sc.spot_id = s.id
                     AND sc.category_id IN (SELECT value FROM json_each(@cats))) = @catCount`);
      } else {
        // "Any": any of the chosen categories within a group (Cuisine, Type,
        // Dining, Other), and every group that has a choice must match.
        // Mexican + Thai + Takeout = (Mexican or Thai) and Takeout.
        const kinds = [...new Set(cats.map((c) => c.kind))];
        kinds.forEach((kind, i) => {
          params[`cats${i}`] = JSON.stringify(cats.filter((c) => c.kind === kind).map((c) => c.id));
          where.push(`EXISTS (SELECT 1 FROM spot_categories sc WHERE sc.spot_id = s.id
                       AND sc.category_id IN (SELECT value FROM json_each(@cats${i})))`);
        });
      }
    }
    if (f.prices?.length) {
      // Spots without a price set still show up; they are "unknown", not excluded.
      params.prices = JSON.stringify(f.prices);
      where.push(`(s.price IS NULL OR s.price IN (SELECT value FROM json_each(@prices)))`);
    }
    if (f.favoritesOnly) where.push(`s.favorite = 1`);
    if (f.notVisitedWithinDays && f.notVisitedWithinDays > 0) {
      params.since = new Date(Date.now() - f.notVisitedWithinDays * 86_400_000).toISOString();
      where.push(`NOT EXISTS (SELECT 1 FROM visits v WHERE v.spot_id = s.id AND v.visited_at >= @since)`);
    }
    if (f.excludeIds?.length) {
      params.exclude = JSON.stringify(f.excludeIds);
      where.push(`s.id NOT IN (SELECT value FROM json_each(@exclude))`);
    }

    const rows = this.db
      .prepare(`${SPOT_SELECT} WHERE ${where.join(' AND ')} ORDER BY s.favorite DESC, s.name COLLATE NOCASE`)
      .all(params) as SpotRow[];
    return rows.map(toSpot);
  }

  getSpot(userId: number, id: number): Spot {
    const row = this.db
      .prepare(`${SPOT_SELECT} WHERE s.id = ? AND s.user_id = ?`)
      .get(id, userId) as SpotRow | undefined;
    if (!row) throw new NotFoundError('Spot not found');
    return toSpot(row);
  }

  createSpot(userId: number, input: SpotInput): Spot {
    this.assertCategoriesUsable(userId, input.categoryIds ?? []);
    const id = transaction(this.db, () => {
      const { lastInsertRowid } = this.db
        .prepare(
          `INSERT INTO spots (user_id, name, area, address, price, notes, url, favorite, lat, lon, source, source_id)
           VALUES (@userId, @name, @area, @address, @price, @notes, @url, @favorite, @lat, @lon, @source, @sourceId)`,
        )
        .run({
          userId,
          name: input.name,
          area: input.area ?? null,
          address: input.address ?? null,
          price: input.price ?? null,
          notes: input.notes ?? null,
          url: input.url ?? null,
          favorite: input.favorite ? 1 : 0,
          lat: input.lat ?? null,
          lon: input.lon ?? null,
          source: input.source ?? null,
          sourceId: input.sourceId ?? null,
        });
      const id = Number(lastInsertRowid);
      this.setSpotCategories(id, input.categoryIds ?? []);
      return id;
    });
    return this.getSpot(userId, id);
  }

  updateSpot(userId: number, id: number, input: Partial<SpotInput>): Spot {
    this.getSpot(userId, id);
    if (input.categoryIds) this.assertCategoriesUsable(userId, input.categoryIds);
    const columns: Record<keyof Omit<SpotInput, 'categoryIds'>, string> = {
      name: 'name',
      area: 'area',
      address: 'address',
      price: 'price',
      notes: 'notes',
      url: 'url',
      favorite: 'favorite',
      lat: 'lat',
      lon: 'lon',
      source: 'source',
      sourceId: 'source_id',
    };
    transaction(this.db, () => {
      const sets: string[] = [];
      const params: Record<string, SQLInputValue> = { id };
      for (const [key, col] of Object.entries(columns)) {
        const value = input[key as keyof typeof columns];
        if (value === undefined) continue;
        sets.push(`${col} = @${key}`);
        params[key] = typeof value === 'boolean' ? (value ? 1 : 0) : value;
      }
      sets.push(`updated_at = @updatedAt`);
      params.updatedAt = now();
      this.db.prepare(`UPDATE spots SET ${sets.join(', ')} WHERE id = @id`).run(params);
      if (input.categoryIds) this.setSpotCategories(id, input.categoryIds);
    });
    return this.getSpot(userId, id);
  }

  deleteSpot(userId: number, id: number) {
    const { changes } = this.db.prepare(`DELETE FROM spots WHERE id = ? AND user_id = ?`).run(id, userId);
    if (!changes) throw new NotFoundError('Spot not found');
  }

  private setSpotCategories(spotId: number, categoryIds: number[]) {
    this.db.prepare(`DELETE FROM spot_categories WHERE spot_id = ?`).run(spotId);
    const insert = this.db.prepare(`INSERT INTO spot_categories (spot_id, category_id) VALUES (?, ?)`);
    for (const cid of new Set(categoryIds)) insert.run(spotId, cid);
  }

  // ---------- visits ----------

  addVisit(userId: number, spotId: number): Spot {
    this.getSpot(userId, spotId);
    this.db.prepare(`INSERT INTO visits (spot_id, visited_at) VALUES (?, ?)`).run(spotId, now());
    return this.getSpot(userId, spotId);
  }

  /** Removes the most recent visit (for "oops, undo"). */
  undoLastVisit(userId: number, spotId: number): Spot {
    this.getSpot(userId, spotId);
    this.db
      .prepare(
        `DELETE FROM visits WHERE id = (SELECT id FROM visits WHERE spot_id = ? ORDER BY visited_at DESC LIMIT 1)`,
      )
      .run(spotId);
    return this.getSpot(userId, spotId);
  }

  // ---------- settings ----------

  getSettings(userId: number): UserSettings {
    const r = this.db
      .prepare(`SELECT search_label, search_lat, search_lon, search_radius_miles FROM user_settings WHERE user_id = ?`)
      .get(userId) as
      | { search_label: string | null; search_lat: number | null; search_lon: number | null; search_radius_miles: number | null }
      | undefined;
    return {
      searchLocation:
        r && r.search_lat != null && r.search_lon != null
          ? { label: r.search_label ?? `${r.search_lat}, ${r.search_lon}`, lat: r.search_lat, lon: r.search_lon }
          : null,
      searchRadiusMiles: r?.search_radius_miles ?? null,
    };
  }

  /** Fields left undefined keep their value; null resets to the server default. */
  updateSettings(userId: number, input: Partial<UserSettings>): UserSettings {
    const cur = this.getSettings(userId);
    const loc = input.searchLocation === undefined ? cur.searchLocation : input.searchLocation;
    const radius = input.searchRadiusMiles === undefined ? cur.searchRadiusMiles : input.searchRadiusMiles;
    this.db
      .prepare(
        `INSERT INTO user_settings (user_id, search_label, search_lat, search_lon, search_radius_miles)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET search_label = excluded.search_label, search_lat = excluded.search_lat,
           search_lon = excluded.search_lon, search_radius_miles = excluded.search_radius_miles`,
      )
      .run(userId, loc?.label ?? null, loc?.lat ?? null, loc?.lon ?? null, radius);
    return this.getSettings(userId);
  }

  // ---------- randomizer ----------

  /**
   * Picks a random spot matching the filter. `excludeIds` holds spots already
   * shown this round; when every match has been shown, the round starts over.
   * Favorites can be given extra weight.
   */
  pickRandom(
    userId: number,
    f: SpotFilter & { favoriteWeight?: number },
  ): { spot: Spot | null; poolSize: number; remaining: number; roundReset: boolean } {
    const pool = this.listSpots(userId, { ...f, excludeIds: undefined });
    if (!pool.length) return { spot: null, poolSize: 0, remaining: 0, roundReset: false };

    const excluded = new Set(f.excludeIds ?? []);
    let candidates = pool.filter((s) => !excluded.has(s.id));
    let roundReset = false;
    if (!candidates.length) {
      candidates = pool;
      roundReset = true;
    }

    const weightOf = (s: Spot) => (s.favorite ? Math.max(1, Math.round(f.favoriteWeight ?? 1)) : 1);
    const total = candidates.reduce((sum, s) => sum + weightOf(s), 0);
    let ticket = randomInt(total);
    let spot = candidates[0];
    for (const s of candidates) {
      ticket -= weightOf(s);
      if (ticket < 0) {
        spot = s;
        break;
      }
    }
    return { spot, poolSize: pool.length, remaining: candidates.length - 1, roundReset };
  }
}
