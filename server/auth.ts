import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const COOKIE = 'rr_session';
const MAX_AGE_DAYS = 90;

/**
 * Optional shared-password gate. When APP_PASSWORD is empty, everyone is
 * treated as the default user. Sessions are signed cookies, so nothing extra
 * needs storing; the signing secret is kept in the data folder.
 */
export class Auth {
  readonly enabled: boolean;
  private password: string;
  private secret: Buffer;
  readonly cookieName = COOKIE;
  readonly maxAgeSeconds = MAX_AGE_DAYS * 86_400;

  constructor(opts: { password?: string; secret?: string; dataDir: string }) {
    this.password = opts.password ?? '';
    this.enabled = this.password.length > 0;
    this.secret = Buffer.from(opts.secret || loadOrCreateSecret(opts.dataDir));
  }

  checkPassword(attempt: string): boolean {
    const a = createHash('sha256').update(attempt).digest();
    const b = createHash('sha256').update(this.password).digest();
    return timingSafeEqual(a, b);
  }

  issue(userId: number): string {
    const expires = Math.floor(Date.now() / 1000) + this.maxAgeSeconds;
    const payload = `${userId}.${expires}`;
    return `${payload}.${this.sign(payload)}`;
  }

  /** Returns the user id for a valid, unexpired token, else null. */
  verify(token: string | undefined): number | null {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [userId, expires, sig] = parts;
    const expected = Buffer.from(this.sign(`${userId}.${expires}`));
    const given = Buffer.from(sig);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    if (Number(expires) < Date.now() / 1000) return null;
    return Number(userId) || null;
  }

  private sign(payload: string) {
    return createHmac('sha256', this.secret).update(payload).digest('base64url');
  }
}

function loadOrCreateSecret(dataDir: string): string {
  const file = path.join(dataDir, 'session-secret');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  const secret = randomBytes(32).toString('hex');
  try {
    writeFileSync(file, secret, { mode: 0o600 });
  } catch {
    // Read-only or in-memory setups: sessions just won't survive restarts.
  }
  return secret;
}
