import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { Accounts } from './accounts.ts';
import type { Auth } from './auth.ts';
import { ConflictError, NotFoundError, type Store } from './store.ts';
import type { PlaceSearchProvider } from './search/index.ts';
import { milesToMeters, nearestFirst } from './search/area.ts';

type Env = { Variables: { userId: number } };

const DEFAULT_USER_ID = 1;

const passwordInput = z.string().min(8, 'Password needs at least 8 characters').max(200);
const displayNameInput = z.string().trim().min(1, 'Name is required').max(40);
const newAccountInput = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{2,32}$/, 'Username: 2 to 32 letters, numbers, dots, dashes or underscores'),
  displayName: displayNameInput,
  password: passwordInput,
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

const spotInput = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  area: optionalText(120),
  address: optionalText(300),
  price: z.number().int().min(1).max(4).nullish(),
  notes: optionalText(2000),
  url: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null)),
  favorite: z.boolean().optional(),
  lat: z.number().min(-90).max(90).nullish(),
  lon: z.number().min(-180).max(180).nullish(),
  source: optionalText(40),
  // Geoapify place ids are long hex strings (often 150-250 characters).
  sourceId: optionalText(1000),
  categoryIds: z.array(z.number().int().positive()).max(30).optional(),
});

const FIELD_NAMES: Record<string, string> = {
  name: 'Name', area: 'Area', address: 'Address', notes: 'Notes', url: 'Link', label: 'Location', emoji: 'Emoji',
};

/** A plain-language message for the first validation problem, e.g. "Notes is too long (max 2000 characters)". */
function friendlyIssue(issue: z.core.$ZodIssue | undefined): string {
  if (!issue) return 'Invalid input';
  const field = [...issue.path].reverse().find((p) => typeof p === 'string') as string | undefined;
  const name = (field && FIELD_NAMES[field]) ?? (field ? field.replace(/([A-Z])/g, ' $1').toLowerCase() : 'A field');
  if (issue.code === 'too_big' && issue.origin === 'string') return `${name} is too long (max ${issue.maximum} characters)`;
  if (issue.code === 'too_small' && issue.origin === 'string' && Number(issue.minimum) <= 1) return `${name} is required`;
  if (issue.message && !/^(Invalid|Too|expected)/i.test(issue.message)) return issue.message;
  return `${name}: ${issue.message}`;
}

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
const isSingleEmoji = (v: string) =>
  [...graphemes.segment(v)].length === 1 && /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(v);

const categoryInput = z.object({
  name: z.string().trim().min(1, 'Name is required').max(40),
  emoji: optionalText(32).refine((v) => v === null || isSingleEmoji(v), 'Pick a single emoji'),
  /** The group: cuisine, style ("Type"), service ("Dining") or custom ("Other"). */
  kind: z.enum(['cuisine', 'style', 'service', 'custom']).optional(),
});

const pickInput = z.object({
  categoryIds: z.array(z.number().int().positive()).optional(),
  categoryMatch: z.enum(['any', 'all']).optional(),
  prices: z.array(z.number().int().min(1).max(4)).optional(),
  favoritesOnly: z.boolean().optional(),
  notVisitedWithinDays: z.number().int().min(0).max(365).optional(),
  excludeIds: z.array(z.number().int().positive()).max(5000).optional(),
  favoriteWeight: z.number().int().min(1).max(5).optional(),
});

const idParam = (raw: string) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HTTPException(404, { message: 'Not found' });
  return id;
};

const intList = (raw: string | undefined) =>
  raw
    ? raw
        .split(',')
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0)
    : undefined;

export function createApp(deps: {
  store: Store;
  accounts?: Accounts;
  auth: Auth;
  places: PlaceSearchProvider | null;
  /** Server-default search center (SEARCH_BIAS); users can set their own. */
  searchBias?: { lat: number; lon: number };
  searchBiasLabel?: string;
  /** Server-default radius in miles around the center (0/undefined = no limit). */
  searchRadiusMiles?: number;
}) {
  const { store, auth, places } = deps;
  const accounts = deps.accounts ?? new Accounts(store.db);
  const api = new Hono<Env>();

  api.onError((err, c) => {
    if (err instanceof z.ZodError) {
      return c.json({ error: friendlyIssue(err.issues[0]), issues: err.issues }, 400);
    }
    if (err instanceof NotFoundError) return c.json({ error: err.message }, 404);
    if (err instanceof ConflictError) return c.json({ error: err.message }, 409);
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    console.error(err);
    return c.json({ error: 'Something went wrong' }, 500);
  });

  const body = async <T extends z.ZodType>(c: { req: { json: () => Promise<unknown> } }, schema: T) => {
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      throw new HTTPException(400, { message: 'Expected a JSON body' });
    }
    return schema.parse(raw) as z.infer<T>;
  };

  // ---------- public ----------

  api.get('/health', (c) => c.json({ ok: true }));

  /**
   * Who is signed in. Before accounts are set up the app works as before:
   * open, or behind APP_PASSWORD, as user 1. After setup everyone signs in
   * with their own username and password.
   */
  const currentUserId = (c: Context): number | null => {
    const token = auth.verify(getCookie(c, auth.cookieName));
    if (accounts.enabled()) {
      if (!token) return null;
      return accounts.sessionVersion(token.userId) === token.version ? token.userId : null;
    }
    if (!auth.enabled) return DEFAULT_USER_ID;
    return token ? DEFAULT_USER_ID : null;
  };

  const signIn = (c: Context, userId: number, version: number) =>
    setCookie(c, auth.cookieName, auth.issue(userId, version), {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: auth.maxAgeSeconds,
      secure: new URL(c.req.url).protocol === 'https:' || c.req.header('x-forwarded-proto') === 'https',
    });

  const slowDown = () => new Promise((r) => setTimeout(r, 400)); // slows down password guessing

  api.get('/session', (c) => {
    const userId = currentUserId(c);
    const accountsOn = accounts.enabled();
    return c.json({
      authRequired: accountsOn || auth.enabled,
      accounts: accountsOn,
      signedIn: userId !== null,
      user: userId !== null ? accounts.get(userId) : null,
      placesSearch: places ? { provider: places.id, label: places.label, attribution: places.attribution } : null,
    });
  });

  api.post('/login', async (c) => {
    if (accounts.enabled()) {
      const { username, password } = await body(c, z.object({ username: z.string().max(100), password: z.string().max(500) }));
      const found = await accounts.login(username, password);
      if (!found) {
        await slowDown();
        return c.json({ error: 'Wrong username or password' }, 401);
      }
      signIn(c, found.user.id, found.version);
      return c.json({ ok: true });
    }
    if (!auth.enabled) return c.json({ ok: true });
    const { password } = await body(c, z.object({ password: z.string().max(500) }));
    if (!auth.checkPassword(password)) {
      await slowDown();
      return c.json({ error: 'Wrong password' }, 401);
    }
    signIn(c, DEFAULT_USER_ID, 0);
    return c.json({ ok: true });
  });

  api.post('/logout', (c) => {
    deleteCookie(c, auth.cookieName, { path: '/' });
    return c.json({ ok: true });
  });

  // Invite links work signed out.
  api.get('/invites/:token', (c) => {
    const found = accounts.checkInvite(c.req.param('token'));
    return found ? c.json(found) : c.json({ error: 'This invite link was already used or has expired. Ask for a new one.' }, 404);
  });
  api.post('/invites/:token/accept', async (c) => {
    const input = await body(c, newAccountInput);
    const { user, version } = await accounts.acceptInvite(c.req.param('token'), input);
    signIn(c, user.id, version);
    return c.json(user, 201);
  });

  // ---------- signed in ----------

  api.use('*', async (c, next) => {
    const userId = currentUserId(c);
    if (userId === null) return c.json({ error: 'Sign in required' }, 401);
    c.set('userId', userId);
    await next();
  });

  // Account
  api.post('/account/setup', async (c) => {
    const { user, version } = await accounts.setup(await body(c, newAccountInput));
    signIn(c, user.id, version);
    return c.json(user);
  });
  api.patch('/account', async (c) => {
    const input = await body(
      c,
      z.object({
        displayName: displayNameInput.optional(),
        currentPassword: z.string().max(500).optional(),
        newPassword: passwordInput.optional(),
      }),
    );
    const { user, version } = await accounts.update(c.var.userId, input);
    if (input.newPassword) signIn(c, user.id, version); // this device stays signed in
    return c.json(user);
  });

  // People (admin only)
  const admin = (c: Context<Env>) => {
    if (!accounts.get(c.var.userId).isAdmin) throw new HTTPException(403, { message: 'Only the admin can do that' });
  };
  api.get('/users', (c) => {
    admin(c);
    return c.json(accounts.people());
  });
  api.delete('/users/:id', (c) => {
    admin(c);
    accounts.remove(idParam(c.req.param('id')), c.var.userId);
    return c.body(null, 204);
  });
  api.get('/invites', (c) => {
    admin(c);
    return c.json(accounts.invites());
  });
  api.post('/invites', (c) => {
    admin(c);
    if (!accounts.enabled()) throw new ConflictError('Set up your own account first');
    return c.json(accounts.createInvite(c.var.userId), 201);
  });
  api.delete('/invites/:id', (c) => {
    admin(c);
    accounts.revokeInvite(idParam(c.req.param('id')));
    return c.body(null, 204);
  });

  // Categories
  api.get('/categories', (c) => c.json(store.listCategories(c.var.userId)));
  api.post('/categories', async (c) =>
    c.json(store.createCategory(c.var.userId, await body(c, categoryInput)), 201),
  );
  api.patch('/categories/:id', async (c) =>
    c.json(store.updateCategory(c.var.userId, idParam(c.req.param('id')), await body(c, categoryInput.partial()))),
  );
  api.delete('/categories/:id', (c) => {
    store.deleteCategory(c.var.userId, idParam(c.req.param('id')));
    return c.body(null, 204);
  });

  // Spots
  api.get('/spots', (c) =>
    c.json(
      store.listSpots(c.var.userId, {
        q: c.req.query('q'),
        categoryIds: intList(c.req.query('categories')),
        categoryMatch: c.req.query('match') === 'all' ? 'all' : 'any',
        prices: intList(c.req.query('prices')),
        favoritesOnly: c.req.query('favorites') === '1',
      }),
    ),
  );
  api.post('/spots', async (c) => c.json(store.createSpot(c.var.userId, await body(c, spotInput)), 201));
  api.get('/spots/:id', (c) => c.json(store.getSpot(c.var.userId, idParam(c.req.param('id')))));
  api.patch('/spots/:id', async (c) =>
    c.json(store.updateSpot(c.var.userId, idParam(c.req.param('id')), await body(c, spotInput.partial()))),
  );
  api.delete('/spots/:id', (c) => {
    store.deleteSpot(c.var.userId, idParam(c.req.param('id')));
    return c.body(null, 204);
  });
  api.post('/spots/:id/visits', (c) => c.json(store.addVisit(c.var.userId, idParam(c.req.param('id'))), 201));
  api.delete('/spots/:id/visits/latest', (c) =>
    c.json(store.undoLastVisit(c.var.userId, idParam(c.req.param('id')))),
  );

  // Randomizer
  api.post('/pick', async (c) => c.json(store.pickRandom(c.var.userId, await body(c, pickInput))));

  // External place search (optional)
  // Search location: the user's own, else the server default.
  const searchArea = (userId: number) => {
    const settings = store.getSettings(userId);
    const center = settings.searchLocation ?? deps.searchBias;
    const radius = settings.searchRadiusMiles ?? deps.searchRadiusMiles ?? 0;
    return { center, radius: center && radius > 0 ? radius : undefined };
  };

  const settingsBody = (userId: number) => ({
    ...store.getSettings(userId),
    defaults: {
      searchLocation: deps.searchBias ? { label: deps.searchBiasLabel ?? 'Server default', ...deps.searchBias } : null,
      searchRadiusMiles: deps.searchRadiusMiles ?? 0,
    },
  });

  api.get('/settings', (c) => c.json(settingsBody(c.var.userId)));
  api.patch('/settings', async (c) => {
    const input = await body(
      c,
      z.object({
        searchLocation: z
          .object({
            // Long addresses are shortened rather than refused.
            label: z.string().trim().min(1).transform((v) => (v.length > 300 ? `${v.slice(0, 299)}…` : v)),
            lat: z.number().min(-90).max(90),
            lon: z.number().min(-180).max(180),
          })
          .nullable()
          .optional(),
        searchRadiusMiles: z.number().min(0).max(500).nullable().optional(),
      }),
    );
    store.updateSettings(c.var.userId, input);
    return c.json(settingsBody(c.var.userId));
  });

  // Look up a city, ZIP or address to use as the search location.
  api.get('/places/geocode', async (c) => {
    if (!places?.geocode) return c.json({ error: 'Location lookup needs online search to be set up' }, 501);
    const text = (c.req.query('q') ?? '').trim();
    if (text.length < 2) return c.json({ results: [] });
    try {
      const results = await places.geocode(text.slice(0, 200), searchArea(c.var.userId).center, AbortSignal.timeout(8000));
      return c.json({ results });
    } catch (err) {
      console.error('Location lookup failed:', err);
      return c.json({ error: 'Location lookup failed, try again in a bit' }, 502);
    }
  });

  api.get('/places/search', async (c) => {
    if (!places) return c.json({ error: 'Online search is not set up on this server' }, 501);
    const text = (c.req.query('q') ?? '').trim();
    if (text.length < 2) return c.json({ results: [], attribution: places.attribution });
    const { center, radius } = searchArea(c.var.userId);
    try {
      const found = await places.search(
        {
          text: text.slice(0, 120),
          near: center,
          radiusMeters: radius ? milesToMeters(radius) : undefined,
          limit: 10,
        },
        AbortSignal.timeout(10_000),
      );
      // Merged answers from several lookups: keep the nearest 25.
      const results = nearestFirst(found, center, radius).slice(0, 25);
      return c.json({ results, attribution: places.attribution });
    } catch (err) {
      console.error('Place search failed:', err);
      return c.json({ error: `${places.label} search failed, try again in a bit` }, 502);
    }
  });

  api.notFound((c) => c.json({ error: 'Not found' }, 404));

  const app = new Hono();
  app.route('/api', api);
  return app;
}
