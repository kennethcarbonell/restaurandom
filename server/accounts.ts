import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { transaction, type DB } from './db.ts';
import { ConflictError, NotFoundError } from './store.ts';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const INVITE_DAYS = 7;

export type User = {
  id: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
  createdAt: string;
};

export type Invite = { id: number; createdAt: string; expiresAt: string; createdBy: string };

type UserRow = {
  id: number;
  username: string;
  display_name: string;
  is_admin: number;
  created_at: string;
  password_hash: string | null;
  session_version: number;
};

const toUser = (r: UserRow): User => ({
  id: r.id,
  username: r.username,
  displayName: r.display_name,
  isAdmin: r.is_admin === 1,
  createdAt: r.created_at,
});

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 32);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

const DUMMY_HASH = `scrypt$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(32).toString('base64')}`;

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  // Hash even for unknown users, so response time doesn't reveal which usernames exist.
  const [scheme, salt, hash] = (stored ?? DUMMY_HASH).split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length || 32);
  return stored !== null && expected.length === actual.length && timingSafeEqual(expected, actual);
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const now = () => new Date().toISOString();

/** Accounts and invite links. */
export class Accounts {
  db: DB;
  constructor(db: DB) {
    this.db = db;
  }

  /** True once anyone has set a password; from then on everyone signs in with their own. */
  enabled(): boolean {
    return !!this.db.prepare(`SELECT 1 FROM users WHERE password_hash IS NOT NULL LIMIT 1`).get();
  }

  private row(id: number) {
    return this.db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as UserRow | undefined;
  }

  get(id: number): User {
    const r = this.row(id);
    if (!r) throw new NotFoundError('User not found');
    return toUser(r);
  }

  /** The user's current session version, or null if the user is gone. */
  sessionVersion(id: number): number | null {
    return this.row(id)?.session_version ?? null;
  }

  list(): User[] {
    return (this.db.prepare(`SELECT * FROM users ORDER BY id`).all() as UserRow[]).map(toUser);
  }

  /** Everyone, with how many spots each has saved (for the admin's Settings page). */
  people(): (User & { spotCount: number })[] {
    const rows = this.db
      .prepare(
        `SELECT u.*, (SELECT COUNT(*) FROM spots s WHERE s.user_id = u.id) AS spot_count FROM users u ORDER BY u.id`,
      )
      .all() as (UserRow & { spot_count: number })[];
    return rows.map((r) => ({ ...toUser(r), spotCount: Number(r.spot_count) }));
  }

  /** The user for a correct username and password, else null. */
  async login(username: string, password: string): Promise<{ user: User; version: number } | null> {
    const r = this.db.prepare(`SELECT * FROM users WHERE lower(username) = lower(?)`).get(username.trim()) as
      | UserRow
      | undefined;
    const ok = await verifyPassword(password, r?.password_hash ?? null);
    return ok && r ? { user: toUser(r), version: r.session_version } : null;
  }

  private assertUsernameFree(username: string, exceptId = 0) {
    const taken = this.db
      .prepare(`SELECT 1 FROM users WHERE lower(username) = lower(?) AND id <> ?`)
      .get(username, exceptId);
    if (taken) throw new ConflictError('That username is taken');
  }

  /** First-time setup: user 1, who owns the existing spots, gets a username and password. */
  async setup(input: { username: string; displayName: string; password: string }): Promise<{ user: User; version: number }> {
    if (this.enabled()) throw new ConflictError('Accounts are already set up');
    this.assertUsernameFree(input.username, 1);
    const hash = await hashPassword(input.password);
    // Bumping the session version signs out every old shared-password session.
    this.db
      .prepare(
        `UPDATE users SET username = ?, display_name = ?, password_hash = ?, is_admin = 1,
           session_version = session_version + 1 WHERE id = 1`,
      )
      .run(input.username, input.displayName, hash);
    return { user: this.get(1), version: this.row(1)!.session_version };
  }

  async update(
    id: number,
    input: { displayName?: string; currentPassword?: string; newPassword?: string },
  ): Promise<{ user: User; version: number }> {
    const r = this.row(id);
    if (!r) throw new NotFoundError('User not found');
    if (input.newPassword) {
      if (!(await verifyPassword(input.currentPassword ?? '', r.password_hash))) {
        throw new ConflictError('Current password is wrong');
      }
      const hash = await hashPassword(input.newPassword);
      this.db
        .prepare(`UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?`)
        .run(hash, id);
    }
    if (input.displayName) this.db.prepare(`UPDATE users SET display_name = ? WHERE id = ?`).run(input.displayName, id);
    return { user: this.get(id), version: this.row(id)!.session_version };
  }

  /** Removes an account with all of its spots, visits, own categories and settings. */
  remove(id: number, byId: number) {
    if (id === byId) throw new ConflictError('You can’t remove your own account');
    if (id === 1) throw new ConflictError('The first account can’t be removed');
    this.get(id);
    this.db.prepare(`DELETE FROM users WHERE id = ?`).run(id); // the rest cascades
  }

  createInvite(byId: number): { token: string; invite: Invite } {
    const token = randomBytes(24).toString('base64url');
    const expires = new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString();
    const { lastInsertRowid } = this.db
      .prepare(`INSERT INTO invites (token_hash, created_by, expires_at) VALUES (?, ?, ?)`)
      .run(sha256(token), byId, expires);
    return { token, invite: this.invites().find((i) => i.id === Number(lastInsertRowid))! };
  }

  /** Invites that can still be used, newest first. */
  invites(): Invite[] {
    const rows = this.db
      .prepare(
        `SELECT i.id, i.created_at, i.expires_at, u.display_name FROM invites i JOIN users u ON u.id = i.created_by
         WHERE i.used_at IS NULL AND i.expires_at > ? ORDER BY i.id DESC`,
      )
      .all(now()) as { id: number; created_at: string; expires_at: string; display_name: string }[];
    return rows.map((r) => ({ id: r.id, createdAt: r.created_at, expiresAt: r.expires_at, createdBy: r.display_name }));
  }

  revokeInvite(id: number) {
    this.db.prepare(`UPDATE invites SET expires_at = ? WHERE id = ? AND used_at IS NULL`).run(now(), id);
  }

  /** Who sent a still-valid invite, or null when the link is used, expired or unknown. */
  checkInvite(token: string): { invitedBy: string } | null {
    const r = this.db
      .prepare(
        `SELECT u.display_name FROM invites i JOIN users u ON u.id = i.created_by
         WHERE i.token_hash = ? AND i.used_at IS NULL AND i.expires_at > ?`,
      )
      .get(sha256(token), now()) as { display_name: string } | undefined;
    return r ? { invitedBy: r.display_name } : null;
  }

  async acceptInvite(
    token: string,
    input: { username: string; displayName: string; password: string },
  ): Promise<{ user: User; version: number }> {
    const hash = await hashPassword(input.password);
    return transaction(this.db, () => {
      const inv = this.db
        .prepare(`SELECT id FROM invites WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`)
        .get(sha256(token), now()) as { id: number } | undefined;
      if (!inv) throw new NotFoundError('This invite link was already used or has expired. Ask for a new one.');
      this.assertUsernameFree(input.username);
      const { lastInsertRowid } = this.db
        .prepare(`INSERT INTO users (username, display_name, password_hash) VALUES (?, ?, ?)`)
        .run(input.username, input.displayName, hash);
      const id = Number(lastInsertRowid);
      this.db.prepare(`UPDATE invites SET used_by = ?, used_at = ? WHERE id = ?`).run(id, now(), inv.id);
      return { user: this.get(id), version: 0 };
    });
  }
}
