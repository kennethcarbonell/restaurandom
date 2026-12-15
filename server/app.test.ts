import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from './app.ts';
import { Auth } from './auth.ts';
import { openDb } from './db.ts';
import { photonProvider } from './search/photon.ts';
import { geoapifyProvider } from './search/geoapify.ts';
import { withCache } from './search/cache.ts';
import { providerFromEnv } from './search/index.ts';
import type { PlaceSearchProvider } from './search/index.ts';
import { markPartial, type PlaceResult } from './search/types.ts';
import { Store } from './store.ts';

function setup(
  opts: {
    password?: string;
    places?: PlaceSearchProvider | null;
    searchBias?: { lat: number; lon: number };
    searchRadiusMiles?: number;
  } = {},
) {
  const store = new Store(openDb(':memory:'));
  const auth = new Auth({ password: opts.password, secret: 'test-secret', dataDir: '/nonexistent' });
  const app = createApp({
    store,
    auth,
    places: opts.places ?? null,
    searchBias: opts.searchBias,
    searchRadiusMiles: opts.searchRadiusMiles,
  });
  const call = async (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(`/api${url}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
  };
  return { call, store };
}

test('built-in categories are seeded', async () => {
  const { call } = setup();
  const { body } = await call('GET', '/categories');
  assert.ok(body.length >= 20);
  assert.ok(body.some((c: { name: string }) => c.name === 'Vietnamese'));
});

test('create, search, update and delete a spot', async () => {
  const { call } = setup();
  const cats = (await call('GET', '/categories')).body;
  const viet = cats.find((c: { name: string }) => c.name === 'Vietnamese').id;

  const created = await call('POST', '/spots', {
    name: 'Pho Ha Noi',
    area: 'Little Saigon',
    price: 1,
    categoryIds: [viet],
    url: 'example.com',
  });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body.categoryIds, [viet]);
  assert.equal(created.body.url, 'https://example.com');

  await call('POST', '/spots', { name: 'Taco Bell' });

  assert.equal((await call('GET', '/spots?q=saigon')).body.length, 1);
  assert.equal((await call('GET', '/spots?q=vietnam')).body.length, 1, 'matches category names');
  assert.equal((await call('GET', `/spots?categories=${viet}`)).body.length, 1);
  assert.equal((await call('GET', '/spots?q=%25')).body.length, 0, 'LIKE wildcards are escaped');

  const updated = await call('PATCH', `/spots/${created.body.id}`, { favorite: true, price: null });
  assert.equal(updated.body.favorite, true);
  assert.equal(updated.body.price, null);
  assert.equal(updated.body.name, 'Pho Ha Noi');

  assert.equal((await call('DELETE', `/spots/${created.body.id}`)).status, 204);
  assert.equal((await call('GET', `/spots/${created.body.id}`)).status, 404);
});

test('validation errors are readable', async () => {
  const { call } = setup();
  const res = await call('POST', '/spots', { name: '  ' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Name is required');
  assert.equal((await call('POST', '/spots', { name: 'x', categoryIds: [99999] })).status, 404);
});

test('custom categories: create, rename, no duplicates, built-ins locked', async () => {
  const { call } = setup();
  const created = await call('POST', '/categories', { name: 'Date night', emoji: '💕' });
  assert.equal(created.status, 201);
  assert.equal(created.body.kind, 'custom');
  assert.equal((await call('POST', '/categories', { name: 'date NIGHT' })).status, 409);
  assert.equal((await call('POST', '/categories', { name: 'mexican' })).status, 409);

  const renamed = await call('PATCH', `/categories/${created.body.id}`, { name: 'Late night' });
  assert.equal(renamed.body.name, 'Late night');

  const builtIn = (await call('GET', '/categories')).body.find((c: { builtIn: boolean }) => c.builtIn);
  assert.equal((await call('DELETE', `/categories/${builtIn.id}`)).status, 404);
  assert.equal((await call('DELETE', `/categories/${created.body.id}`)).status, 204);
});

test('randomizer cycles through every match before repeating', async () => {
  const { call } = setup();
  for (const name of ['A', 'B', 'C']) await call('POST', '/spots', { name });
  const seen: number[] = [];
  for (let i = 0; i < 3; i++) {
    const { body } = await call('POST', '/pick', { excludeIds: seen });
    assert.equal(body.roundReset, false);
    assert.ok(!seen.includes(body.spot.id));
    seen.push(body.spot.id);
  }
  const again = await call('POST', '/pick', { excludeIds: seen });
  assert.equal(again.body.roundReset, true);
  assert.equal(again.body.poolSize, 3);
});

test('randomizer filters by price and recent visits', async () => {
  const { call } = setup();
  const cheap = (await call('POST', '/spots', { name: 'Cheap', price: 1 })).body;
  await call('POST', '/spots', { name: 'Fancy', price: 4 });
  const noPrice = (await call('POST', '/spots', { name: 'Unknown' })).body;

  for (let i = 0; i < 10; i++) {
    const { body } = await call('POST', '/pick', { prices: [1, 2] });
    assert.notEqual(body.spot.name, 'Fancy');
  }

  await call('POST', `/spots/${cheap.id}/visits`);
  const { body } = await call('POST', '/pick', { prices: [1], notVisitedWithinDays: 7 });
  assert.equal(body.poolSize, 1);
  assert.equal(body.spot.id, noPrice.id);

  const visited = await call('GET', `/spots/${cheap.id}`);
  assert.equal(visited.body.visitCount, 1);
  const undone = await call('DELETE', `/spots/${cheap.id}/visits/latest`);
  assert.equal(undone.body.visitCount, 0);
});

test('empty list picks nothing', async () => {
  const { call } = setup();
  const { body } = await call('POST', '/pick', {});
  assert.equal(body.spot, null);
  assert.equal(body.poolSize, 0);
});

test('password gate', async () => {
  const { call } = setup({ password: 'tacos' });
  assert.equal((await call('GET', '/spots')).status, 401);
  assert.equal((await call('GET', '/session')).body.signedIn, false);
  assert.equal((await call('POST', '/login', { password: 'nope' })).status, 401);

  const ok = await call('POST', '/login', { password: 'tacos' });
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get('set-cookie')!.split(';')[0];
  assert.equal((await call('GET', '/spots', undefined, { cookie })).status, 200);
  assert.equal((await call('GET', '/spots', undefined, { cookie: cookie + 'x' })).status, 401);
});

test('place search is off by default and maps provider results when on', async () => {
  assert.equal((await setup().call('GET', '/places/search?q=pho')).status, 501);

  const fakeFetch = (async () =>
    new Response(
      JSON.stringify({
        features: [
          {
            geometry: { coordinates: [-121.85, 37.33] },
            properties: {
              osm_type: 'N', osm_id: 42, osm_value: 'restaurant', name: 'Pho Ha Noi',
              housenumber: '1', street: 'Story Rd', city: 'San Jose', state: 'California', district: 'East San Jose',
            },
          },
        ],
      }),
    )) as typeof fetch;
  const { call } = setup({ places: photonProvider('https://photon.example', fakeFetch) });
  const { body } = await call('GET', '/places/search?q=pho');
  assert.equal(body.results[0].name, 'Pho Ha Noi');
  assert.equal(body.results[0].address, '1 Story Rd, San Jose, California');
  assert.equal(body.results[0].lat, 37.33);
  assert.match(body.attribution, /OpenStreetMap/);
});

test('geoapify: asks Places and autocomplete together, merges, keeps key server-side', async () => {
  const urls: URL[] = [];
  const fakeFetch = (async (input: URL) => {
    urls.push(input);
    if (input.pathname === '/v2/places') {
      return new Response(
        JSON.stringify({
          features: [
            {
              properties: {
                place_id: 'abc', name: 'Pho Ha Noi', address_line2: '1 Story Rd, San Jose, CA 95122',
                suburb: 'Little Saigon', lat: 37.33, lon: -121.85,
                categories: ['catering', 'catering.restaurant', 'catering.restaurant.vietnamese'],
                datasource: { raw: { cuisine: 'vietnamese;noodle', website: 'https://pho.example' } },
              },
            },
          ],
        }),
      );
    }
    return new Response(
      JSON.stringify({
        results: [
          { place_id: 'abc', name: 'Pho Ha Noi', lat: 37.33, lon: -121.85 }, // duplicate of the Places hit
          { place_id: 'z', name: 'Pho Kim Long', city: 'San Jose', lat: 37.4, lon: -121.9 },
        ],
      }),
    );
  }) as typeof fetch;

  const provider = withCache(geoapifyProvider('secret-key', fakeFetch));
  const { call } = setup({ places: provider, searchBias: { lat: 37.3382, lon: -121.8863 } });

  const { body } = await call('GET', '/places/search?q=pho');
  assert.deepEqual(body.results.map((r: { name: string }) => r.name), ['Pho Ha Noi', 'Pho Kim Long']);
  assert.equal(body.results[0].area, 'Little Saigon');
  assert.deepEqual(body.results[0].cuisines, ['vietnamese', 'noodle']);
  assert.equal(body.results[0].url, 'https://pho.example');
  assert.match(body.attribution, /Geoapify/);
  assert.ok(!JSON.stringify(body).includes('secret-key'));
  // "pho" is a cuisine word, so Places is asked by category instead of by (slow) name.
  assert.deepEqual(urls.map((u) => u.pathname).sort(), ['/v1/geocode/autocomplete', '/v2/places']);
  assert.equal(urls.find((u) => u.pathname === '/v2/places')!.searchParams.get('categories'), 'catering.restaurant.vietnamese');
  assert.equal(urls.find((u) => u.pathname === '/v2/places')!.searchParams.get('name'), null);

  await call('GET', '/places/search?q=PHO');
  assert.equal(urls.length, 2, 'second identical search is served from cache');

  // Any other search asks Places by name, in the "catering" category.
  await call('GET', '/places/search?q=in-n-out');
  assert.equal(urls.find((u) => u.searchParams.get('name') === 'in-n-out')!.searchParams.get('categories'), 'catering');
});

test('geoapify: a cuisine word also searches by category, so nearby places without it in their name show up', async () => {
  const sanJose = { lat: 37.3382, lon: -121.8863 };
  const feature = (id: string, name: string, lat: number, lon: number) => ({ properties: { place_id: id, name, lat, lon } });
  const fakeFetch = (async (input: URL) => {
    if (input.pathname === '/v2/places') {
      assert.equal(input.searchParams.get('categories'), 'catering.restaurant.ramen,catering.fast_food.ramen');
      assert.ok(input.searchParams.get('bias')?.startsWith('proximity:'));
      return new Response(JSON.stringify({ features: [feature('ore', 'Orenchi', 37.36, -121.99), feature('ht', 'Hukuya', 37.33, -121.89)] }));
    }
    return new Response(
      JSON.stringify({
        results: [
          { place_id: 'oak', name: 'Ramen Shop', lat: 37.83, lon: -122.25 },
          { place_id: 'nagi', name: 'Ramen Nagi', lat: 37.3236, lon: -121.9475 },
        ],
      }),
    );
  }) as typeof fetch;
  const { call } = setup({ places: geoapifyProvider('k', fakeFetch), searchBias: sanJose, searchRadiusMiles: 50 });
  const { body } = await call('GET', '/places/search?q=Ramen');
  assert.deepEqual(body.results.map((r: { name: string }) => r.name), ['Hukuya', 'Ramen Nagi', 'Orenchi', 'Ramen Shop']);
});

test('geoapify: slow Places is skipped, autocomplete results still come back', async () => {
  const fakeFetch = ((input: URL, init?: RequestInit) => {
    if (input.pathname === '/v2/places') {
      // Never answers; only the abort ends it.
      return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)));
    }
    return Promise.resolve(new Response(JSON.stringify({ results: [{ place_id: 'i', name: 'In-N-Out Burger', lat: 37.33, lon: -121.9 }] })));
  }) as typeof fetch;
  const { call } = setup({
    places: geoapifyProvider('k', fakeFetch, { placesTimeoutMs: 50 }),
    searchBias: { lat: 37.3382, lon: -121.8863 },
    searchRadiusMiles: 50,
  });
  const started = Date.now();
  // AbortSignal.timeout timers don't keep Node running on their own (the real server does).
  const keepAlive = setInterval(() => {}, 1000);
  const { status, body } = await call('GET', '/places/search?q=in-n-out');
  clearInterval(keepAlive);
  assert.equal(status, 200);
  assert.equal(body.results[0].name, 'In-N-Out Burger');
  assert.ok(Date.now() - started < 2000);
});

test('geoapify: a stalled category search is cut off; the rest still comes back quickly', async () => {
  const fakeFetch = ((input: URL, init?: RequestInit) => {
    if (input.pathname === '/v2/places') {
      return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)));
    }
    assert.equal(input.searchParams.get('limit'), '20');
    return Promise.resolve(new Response(JSON.stringify({ results: [{ place_id: 'k', name: 'Kokoro Ramen', lat: 37.43, lon: -121.9 }] })));
  }) as typeof fetch;
  const { call } = setup({
    places: geoapifyProvider('k', fakeFetch, { placesTimeoutMs: 50, categoryTimeoutMs: 80 }),
    searchBias: { lat: 37.3382, lon: -121.8863 },
    searchRadiusMiles: 50,
  });
  const started = Date.now();
  const keepAlive = setInterval(() => {}, 1000);
  const { status, body } = await call('GET', '/places/search?q=ramen');
  clearInterval(keepAlive);
  assert.equal(status, 200);
  assert.equal(body.results[0].name, 'Kokoro Ramen');
  assert.ok(Date.now() - started < 2000);
});

test('saving a searched spot keeps its long Geoapify place id; too-long fields get a plain message', async () => {
  const { call } = setup();
  const placeId = '51' + 'a'.repeat(230);
  const ok = await call('POST', '/spots', { name: 'Kokoro Ramen', source: 'geoapify', sourceId: placeId });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.sourceId, placeId);
  const bad = await call('POST', '/spots', { name: 'X', notes: 'n'.repeat(2001) });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error, 'Notes is too long (max 2000 characters)');
});

test('search cache: empty or cut-short answers are not kept', async () => {
  let calls = 0;
  let answer: PlaceResult[] = [];
  const provider = withCache({
    id: 'fake', label: 'Fake', attribution: '',
    search: async () => (calls++, answer),
    geocode: async () => [],
  });
  const q = { text: 'ramen' };
  await provider.search(q);
  await provider.search(q);
  assert.equal(calls, 2, 'empty answer is asked again');
  answer = markPartial([{ id: 'a', name: 'A', address: null, area: null, lat: null, lon: null, kinds: [], cuisines: [], url: null }]);
  await provider.search(q);
  await provider.search(q);
  assert.equal(calls, 4, 'partial answer is asked again');
  answer = [{ id: 'a', name: 'A', address: null, area: null, lat: null, lon: null, kinds: [], cuisines: [], url: null }];
  await provider.search(q);
  await provider.search(q);
  assert.equal(calls, 5, 'a full answer is cached');
});

test('geoapify: a 400 with the area filter is retried without it', async () => {
  const urls: URL[] = [];
  const fakeFetch = (async (input: URL) => {
    urls.push(input);
    if (input.searchParams.get('filter')) return new Response(JSON.stringify({ message: 'bad filter' }), { status: 400 });
    if (input.pathname === '/v2/places') return new Response(JSON.stringify({ features: [] }));
    return new Response(JSON.stringify({ results: [{ place_id: 'x', name: 'Ramen Nagi', lat: 37.33, lon: -121.9 }] }));
  }) as typeof fetch;
  const { call } = setup({
    places: geoapifyProvider('k', fakeFetch),
    searchBias: { lat: 37.3382, lon: -121.8863 },
    searchRadiusMiles: 50,
  });
  const { body } = await call('GET', '/places/search?q=ramen');
  assert.equal(body.results[0].name, 'Ramen Nagi');
  // Places by category ("ramen") and autocomplete are each retried once.
  assert.equal(urls.filter((u) => !u.searchParams.get('filter')).length, 2);
});

test('search provider from env', () => {
  assert.equal(providerFromEnv({}), null, 'geoapify without a key is off');
  assert.equal(providerFromEnv({ SEARCH_PROVIDER: 'geoapify', GEOAPIFY_API_KEY: 'k' })?.id, 'geoapify');
  assert.equal(providerFromEnv({ SEARCH_PROVIDER: 'photon', PHOTON_URL: 'http://photon:2322' })?.id, 'photon');
  assert.equal(providerFromEnv({ SEARCH_PROVIDER: 'none', GEOAPIFY_API_KEY: 'k' }), null);
});

test('emoji: one emoji only, and built-ins can take your own emoji', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/categories', { name: 'Late night', emoji: '🌙' })).status, 201);
  assert.equal((await call('POST', '/categories', { name: 'Flags', emoji: '🇵🇭' })).status, 201);
  assert.equal((await call('POST', '/categories', { name: 'Family', emoji: '👨‍👩‍👧' })).status, 201);
  assert.equal((await call('POST', '/categories', { name: 'Number one', emoji: '1️⃣' })).status, 201);
  assert.equal((await call('POST', '/categories', { name: 'Thumbs', emoji: '👍🏽' })).status, 201);
  assert.equal((await call('POST', '/categories', { name: 'Two', emoji: '🍕🍕' })).body.error, 'Pick a single emoji');
  assert.equal((await call('POST', '/categories', { name: 'Text', emoji: 'ab' })).status, 400);

  const thai = (await call('GET', '/categories')).body.find((c: { name: string }) => c.name === 'Thai');
  const changed = await call('PATCH', `/categories/${thai.id}`, { emoji: '🍛' });
  assert.equal(changed.body.emoji, '🍛');
  assert.equal(changed.body.defaultEmoji, thai.emoji);
  assert.equal((await call('PATCH', `/categories/${thai.id}`, { name: 'Siamese' })).status, 409);

  const reset = await call('PATCH', `/categories/${thai.id}`, { emoji: null });
  assert.equal(reset.body.emoji, thai.emoji);
});

test('online search: 50-mile circle around the center, nearest first', async () => {
  const sanJose = { lat: 37.3382, lon: -121.8863 };
  const urls: URL[] = [];
  const feature = (name: string, lat: number, lon: number) => ({ properties: { place_id: name, name, lat, lon } });
  const fakeFetch = (async (input: URL) => {
    urls.push(input);
    return new Response(
      JSON.stringify({
        features: [
          feature('Oakland spot', 37.8044, -122.2712), // ~38 mi
          feature('Sacramento spot', 38.5816, -121.4944), // ~88 mi, outside
          feature('Santa Clara spot', 37.3541, -121.9552), // ~4 mi
        ],
      }),
    );
  }) as typeof fetch;

  const { call } = setup({ places: geoapifyProvider('k', fakeFetch), searchBias: sanJose, searchRadiusMiles: 50 });
  const { body } = await call('GET', '/places/search?q=spot');

  assert.equal(urls[0].searchParams.get('filter'), 'circle:-121.8863,37.3382,80467');
  assert.equal(urls[0].searchParams.get('bias'), 'proximity:-121.8863,37.3382');
  assert.deepEqual(
    body.results.map((r: { name: string }) => r.name),
    ['Santa Clara spot', 'Oakland spot'],
  );
  assert.ok(body.results[0].distanceMiles > 3 && body.results[0].distanceMiles < 5);
  assert.ok(body.results[1].distanceMiles > 30 && body.results[1].distanceMiles < 45);

  // Radius 0 = no limit, still nearest first.
  const open = setup({ places: geoapifyProvider('k', fakeFetch), searchBias: sanJose, searchRadiusMiles: 0 });
  const all = (await open.call('GET', '/places/search?q=spot')).body.results;
  assert.equal(all.length, 3);
  assert.equal(all[2].name, 'Sacramento spot');
  assert.equal(urls.at(-1)!.searchParams.get('filter'), null);
});

test('your own search location and radius drive search and distances', async () => {
  const urls: URL[] = [];
  const fakeFetch = (async (input: URL) => {
    urls.push(input);
    if (input.pathname === '/v2/places') return new Response(JSON.stringify({ features: [] }));
    if (input.searchParams.get('type') === 'amenity') {
      return new Response(
        JSON.stringify({
          results: [
            { place_id: 'sf', name: 'SF spot', lat: 37.7749, lon: -122.4194 },
            { place_id: 'sj', name: 'SJ spot', lat: 37.3382, lon: -121.8863 },
          ],
        }),
      );
    }
    return new Response(JSON.stringify({ results: [{ formatted: 'San Francisco, CA, United States', lat: 37.7749, lon: -122.4194 }] }));
  }) as typeof fetch;
  const { call } = setup({
    places: geoapifyProvider('k', fakeFetch),
    searchBias: { lat: 37.3382, lon: -121.8863 },
    searchRadiusMiles: 50,
  });

  const defaults = (await call('GET', '/settings')).body;
  assert.equal(defaults.searchLocation, null);
  assert.equal(defaults.defaults.searchRadiusMiles, 50);

  const found = (await call('GET', '/places/geocode?q=san%20francisco')).body.results;
  assert.equal(found[0].label, 'San Francisco, CA, United States');

  const saved = await call('PATCH', '/settings', { searchLocation: found[0], searchRadiusMiles: 10 });
  assert.equal(saved.body.searchLocation.label, 'San Francisco, CA, United States');
  assert.equal(saved.body.searchRadiusMiles, 10);

  const { body } = await call('GET', '/places/search?q=spot');
  assert.deepEqual(body.results.map((r: { name: string }) => r.name), ['SF spot'], 'SJ is ~42 mi away, outside 10 mi');
  assert.equal(body.results[0].distanceMiles, 0);
  assert.equal(urls.at(-1)!.searchParams.get('filter'), 'circle:-122.4194,37.7749,16093');

  const reset = await call('PATCH', '/settings', { searchLocation: null, searchRadiusMiles: null });
  assert.equal(reset.body.searchLocation, null);
  assert.equal(reset.body.searchRadiusMiles, null);
});

test('your categories can go in a group (Cuisine, Type, Dining, Other)', async () => {
  const { call } = setup();
  const peru = await call('POST', '/categories', { name: 'Peruvian', emoji: '🇵🇪', kind: 'cuisine' });
  assert.equal(peru.body.kind, 'cuisine');
  assert.equal(peru.body.builtIn, false);
  const other = await call('POST', '/categories', { name: 'Date night' });
  assert.equal(other.body.kind, 'custom');
  const moved = await call('PATCH', `/categories/${other.body.id}`, { kind: 'style' });
  assert.equal(moved.body.kind, 'style');
  assert.equal((await call('POST', '/categories', { name: 'X', kind: 'nope' })).status, 400);

  const list = (await call('GET', '/categories')).body as { name: string; kind: string; builtIn: boolean }[];
  const cuisines = list.filter((c) => c.kind === 'cuisine').map((c) => c.name);
  assert.ok(cuisines.indexOf('Peruvian') > cuisines.indexOf('Mexican'), 'sorted by name within the group');

  // Built-ins can move to another group for you, keeping a custom emoji, and move back.
  const noodles = list.find((c) => c.name === 'Noodles') as unknown as { id: number; kind: string; emoji: string };
  assert.equal(noodles.kind, 'style');
  await call('PATCH', `/categories/${noodles.id}`, { emoji: '🍥' });
  const toCuisine = await call('PATCH', `/categories/${noodles.id}`, { kind: 'cuisine' });
  assert.equal(toCuisine.status, 200);
  assert.equal(toCuisine.body.kind, 'cuisine');
  assert.equal(toCuisine.body.emoji, '🍥');
  await call('PATCH', `/categories/${noodles.id}`, { emoji: null });
  const after = (await call('GET', '/categories')).body.find((c: { id: number }) => c.id === noodles.id);
  assert.equal(after.kind, 'cuisine', 'resetting the emoji keeps the group');
  assert.equal(after.emoji, noodles.emoji);
  const back = await call('PATCH', `/categories/${noodles.id}`, { kind: 'style' });
  assert.equal(back.body.kind, 'style');
  const thai = list.find((c) => c.name === 'Thai') as unknown as { id: number };
  assert.equal((await call('PATCH', `/categories/${thai.id}`, { name: 'Siam' })).status, 409, 'built-ins still can’t be renamed');
});

test('the Dining group: Sit-down, Takeout and friends, filterable like any category', async () => {
  const { call } = setup();
  const list = (await call('GET', '/categories')).body as { id: number; name: string; kind: string }[];
  const dining = list.filter((c) => c.kind === 'service').map((c) => c.name);
  for (const name of ['Sit-down', 'Takeout', 'Delivery', 'Drive-thru', 'Food truck']) assert.ok(dining.includes(name), name);
  const kinds = list.map((c) => c.kind);
  assert.ok(kinds.lastIndexOf('style') < kinds.indexOf('service'), 'Dining comes after Type');

  const takeout = list.find((c) => c.name === 'Takeout')!;
  const mine = await call('POST', '/categories', { name: 'Patio', kind: 'service' });
  assert.equal(mine.body.kind, 'service');
  await call('POST', '/spots', { name: 'Pho Ha', categoryIds: [takeout.id] });
  await call('POST', '/spots', { name: 'Steakhouse', categoryIds: [] });
  const filtered = (await call('GET', `/spots?categories=${takeout.id}`)).body;
  assert.deepEqual(filtered.map((s: { name: string }) => s.name), ['Pho Ha']);
});

test('migrating an older database adds Dining without losing anything', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { MIGRATIONS } = await import('./db.ts');
  const file = join(mkdtempSync(join(tmpdir(), 'rr-')), 'old.db');

  // A database as the previous release left it (4 migrations, old built-ins).
  const old = new DatabaseSync(file);
  old.exec('PRAGMA foreign_keys = ON');
  for (const m of MIGRATIONS.slice(0, 4)) old.exec(m);
  old.exec(`PRAGMA user_version = 4;
    INSERT INTO users (id, username, display_name) VALUES (1, 'me', 'Me');
    INSERT INTO categories (id, user_id, name, kind, emoji) VALUES
      (1, NULL, 'Mexican', 'cuisine', '🌮'), (2, NULL, 'Sit-down', 'style', '🍽️'),
      (3, 1, 'takeout', 'custom', '🥡'), (4, 1, 'Date night', 'custom', NULL);
    INSERT INTO category_prefs (user_id, category_id, emoji) VALUES (1, 2, '🪑');
    INSERT INTO spots (id, user_id, name) VALUES (1, 1, 'Taqueria'), (2, 1, 'Bistro');
    INSERT INTO spot_categories VALUES (1, 1), (1, 3), (2, 2), (2, 4);
    INSERT INTO visits (spot_id) VALUES (1);`);
  old.close();

  const store = new Store(openDb(file));
  const cats = store.listCategories(1);
  const by = (name: string) => cats.find((c) => c.name.toLowerCase() === name.toLowerCase())!;
  assert.equal(by('Sit-down').kind, 'service');
  assert.equal(by('Sit-down').emoji, '🪑', 'emoji choice kept');
  assert.equal(by('Takeout').builtIn, true, 'own "takeout" merged into the built-in');
  assert.equal(by('Takeout').kind, 'custom', 'and stays in the group it was in');
  assert.equal(by('Takeout').emoji, '🥡');
  assert.equal(cats.filter((c) => c.name.toLowerCase() === 'takeout').length, 1);
  assert.ok(by('Date night'));

  const spots = store.listSpots(1);
  const taq = spots.find((s) => s.name === 'Taqueria')!;
  assert.deepEqual([...taq.categoryIds].sort(), [by('Mexican').id, by('Takeout').id].sort());
  const bistro = spots.find((s) => s.name === 'Bistro')!;
  assert.deepEqual([...bistro.categoryIds].sort(), [2, 4]);
  assert.equal((store.db.prepare('SELECT count(*) AS n FROM visits').get() as { n: number }).n, 1);
  assert.equal((store.db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys, 1);
  assert.deepEqual(store.db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('category filters: any within a group, all across groups; deleted ids are ignored', async () => {
  const { call } = setup();
  const list = (await call('GET', '/categories')).body as { id: number; name: string }[];
  const id = (name: string) => list.find((c) => c.name === name)!.id;
  await call('POST', '/spots', { name: 'Taqueria', categoryIds: [id('Mexican'), id('Takeout')] });
  await call('POST', '/spots', { name: 'Cantina', categoryIds: [id('Mexican'), id('Sit-down')] });
  await call('POST', '/spots', { name: 'Thai Express', categoryIds: [id('Thai'), id('Takeout')] });
  await call('POST', '/spots', { name: 'Burger Barn', categoryIds: [id('Takeout')] });
  const names = async (ids: number[], match = 'any') =>
    ((await call('GET', `/spots?categories=${ids.join(',')}&match=${match}`)).body as { name: string }[])
      .map((s) => s.name)
      .sort();

  assert.deepEqual(await names([id('Mexican'), id('Thai')]), ['Cantina', 'Taqueria', 'Thai Express']);
  assert.deepEqual(await names([id('Mexican'), id('Thai'), id('Takeout')]), ['Taqueria', 'Thai Express']);
  assert.deepEqual(await names([id('Mexican'), id('Takeout')], 'all'), ['Taqueria']);

  const gone = (await call('POST', '/categories', { name: 'Brunch', kind: 'custom' })).body.id;
  await call('DELETE', `/categories/${gone}`);
  assert.deepEqual(await names([gone]), ['Burger Barn', 'Cantina', 'Taqueria', 'Thai Express'], 'only a deleted id = no filter');
  assert.deepEqual(await names([gone, id('Thai')]), ['Thai Express']);
  const pick = await call('POST', '/pick', { categoryIds: [gone] });
  assert.ok(pick.body.spot, 'a stale saved filter still picks');
});

test('accounts: set up, invite someone, separate lists, password change signs out other devices', async () => {
  const { call } = setup({ password: 'tacos' });
  const legacy = (await call('POST', '/login', { password: 'tacos' })).headers.get('set-cookie')!.split(';')[0];
  const asLegacy = { cookie: legacy };
  await call('POST', '/spots', { name: 'Old Favorite' }, asLegacy);
  assert.equal((await call('GET', '/session', undefined, asLegacy)).body.accounts, false);
  assert.equal((await call('POST', '/invites', undefined, asLegacy)).status, 409, 'no invites before setup');

  // Setup: the existing data stays with the first account; old sessions end.
  assert.equal((await call('POST', '/account/setup', { username: 'Ken', displayName: 'Ken', password: 'short' }, asLegacy)).status, 400);
  const setupRes = await call('POST', '/account/setup', { username: 'Ken', displayName: 'Ken', password: 'burrito-night' }, asLegacy);
  assert.equal(setupRes.status, 200);
  assert.equal(setupRes.body.username, 'ken');
  assert.equal(setupRes.body.isAdmin, true);
  const ken = { cookie: setupRes.headers.get('set-cookie')!.split(';')[0] };
  assert.equal((await call('GET', '/spots', undefined, asLegacy)).status, 401, 'shared-password session ended');
  assert.equal((await call('POST', '/login', { password: 'tacos' })).status, 400, 'shared password no longer works');
  assert.equal((await call('POST', '/login', { username: 'ken', password: 'nope-nope' })).status, 401);
  assert.equal((await call('POST', '/login', { username: 'KEN', password: 'burrito-night' })).status, 200);
  assert.deepEqual((await call('GET', '/spots', undefined, ken)).body.map((s: { name: string }) => s.name), ['Old Favorite']);
  assert.equal((await call('POST', '/account/setup', { username: 'x1', displayName: 'X', password: 'whatever123' }, ken)).status, 409);

  // Invite: one use only.
  const inv = await call('POST', '/invites', undefined, ken);
  assert.equal(inv.status, 201);
  const token = inv.body.token as string;
  assert.equal((await call('GET', `/invites/${token}`)).body.invitedBy, 'Ken');
  assert.equal((await call('GET', '/invites', undefined, ken)).body.length, 1);
  assert.equal((await call('POST', `/invites/${token}/accept`, { username: 'ken', displayName: 'Imposter', password: 'longenough' })).status, 409);
  const joined = await call('POST', `/invites/${token}/accept`, { username: 'sam', displayName: 'Sam', password: 'pho-for-days' });
  assert.equal(joined.status, 201);
  assert.equal(joined.body.isAdmin, false);
  const sam = { cookie: joined.headers.get('set-cookie')!.split(';')[0] };
  assert.equal((await call('GET', `/invites/${token}`)).status, 404, 'used up');
  assert.equal((await call('POST', `/invites/${token}/accept`, { username: 'pat', displayName: 'Pat', password: 'longenough' })).status, 404);

  // Each person has their own list; admin-only routes are admin-only.
  assert.deepEqual((await call('GET', '/spots', undefined, sam)).body, []);
  await call('POST', '/spots', { name: 'Sam’s Pho' }, sam);
  assert.equal((await call('GET', '/spots', undefined, ken)).body.length, 1);
  assert.equal((await call('GET', '/users', undefined, sam)).status, 403);
  assert.equal((await call('POST', '/invites', undefined, sam)).status, 403);
  const people = (await call('GET', '/users', undefined, ken)).body;
  assert.equal(people.length, 2);
  assert.deepEqual(
    people.map((p: { spotCount: number }) => p.spotCount),
    [1, 1],
    'each account shows its own spot count',
  );

  // Password change: wrong current password refused; other devices signed out, this one stays.
  const samPhone = { cookie: (await call('POST', '/login', { username: 'sam', password: 'pho-for-days' })).headers.get('set-cookie')!.split(';')[0] };
  assert.equal((await call('PATCH', '/account', { currentPassword: 'wrong', newPassword: 'new-password' }, sam)).status, 409);
  const changed = await call('PATCH', '/account', { currentPassword: 'pho-for-days', newPassword: 'new-password' }, sam);
  assert.equal(changed.status, 200);
  const samNow = { cookie: changed.headers.get('set-cookie')!.split(';')[0] };
  assert.equal((await call('GET', '/spots', undefined, samPhone)).status, 401);
  assert.equal((await call('GET', '/spots', undefined, samNow)).status, 200);

  // Removing someone removes their data too, and revoked invites stop working.
  const samId = joined.body.id;
  assert.equal((await call('DELETE', `/users/${setupRes.body.id}`, undefined, ken)).status, 409, 'not yourself');
  assert.equal((await call('DELETE', `/users/${samId}`, undefined, ken)).status, 204);
  assert.equal((await call('GET', '/spots', undefined, samNow)).status, 401);
  const inv2 = await call('POST', '/invites', undefined, ken);
  await call('DELETE', `/invites/${inv2.body.invite.id}`, undefined, ken);
  assert.equal((await call('GET', `/invites/${inv2.body.token}`)).status, 404);
});

test('accounts with no APP_PASSWORD: open until set up', async () => {
  const { call } = setup();
  assert.equal((await call('GET', '/session')).body.signedIn, true);
  assert.equal((await call('GET', '/session')).body.user.isAdmin, true);
  await call('POST', '/account/setup', { username: 'ken', displayName: 'Ken', password: 'burrito-night' });
  assert.equal((await call('GET', '/session')).body.signedIn, false);
  assert.equal((await call('GET', '/spots')).status, 401);
});
