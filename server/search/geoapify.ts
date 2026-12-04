import { markPartial, type GeoLocation, type PlaceQuery, type PlaceResult, type PlaceSearchProvider } from './types.ts';

type GeoProps = {
  place_id: string;
  name?: string;
  formatted?: string;
  address_line1?: string;
  address_line2?: string;
  suburb?: string;
  district?: string;
  city?: string;
  lat?: number;
  lon?: number;
  categories?: string[];
  category?: string;
  website?: string;
  catering?: { cuisine?: string };
  datasource?: { raw?: { cuisine?: string; website?: string; 'contact:website'?: string } };
};

const BASE = 'https://api.geoapify.com';

// Geoapify food categories that a search word can stand for
// (https://apidocs.geoapify.com/docs/places/#categories).
const RESTAURANT = `afghan african american arab argentinian asian austrian balkan barbecue bavarian beef_bowl belgian bolivian
  brazilian burger caribbean chicken chili chinese croatian cuban curry czech danish dumpling ethiopian european filipino
  fish fish_and_chips french friture georgian german greek hawaiian hungarian indian indonesian international irish italian
  jamaican japanese kebab korean latin_american lebanese malay malaysian mediterranean mexican moroccan nepalese noodle
  oriental pakistani persian peruvian pita pizza portuguese ramen regional russian sandwich seafood soup spanish steak_house
  sushi swedish syrian tacos taiwanese tapas tex-mex thai turkish ukrainian uzbek vietnamese western wings`.split(/\s+/);
const FAST_FOOD = 'burger fish_and_chips hot_dog kebab noodle pita pizza ramen salad sandwich soup tacos tapas wings'.split(' ');
const CAFE = 'bubble_tea cake coffee coffee_shop crepe dessert donut frozen_yogurt ice_cream tea waffle'.split(' ');
const ALIASES: Record<string, string> = {
  bbq: 'barbecue', taco: 'tacos', burgers: 'burger', noodles: 'noodle', dumplings: 'dumpling', sandwiches: 'sandwich',
  steak: 'steak_house', steakhouse: 'steak_house', boba: 'bubble_tea', 'milk tea': 'bubble_tea', donuts: 'donut',
  doughnut: 'donut', doughnuts: 'donut', crepes: 'crepe', waffles: 'waffle', 'hot dog': 'hot_dog', 'hot dogs': 'hot_dog',
  'ice cream': 'ice_cream', froyo: 'frozen_yogurt', cafe: 'coffee_shop', pho: 'vietnamese', 'dim sum': 'chinese',
  'tex mex': 'tex-mex', 'fried chicken': 'chicken', curries: 'curry', kebabs: 'kebab', pizzas: 'pizza', 'fish and chips': 'fish_and_chips',
};

/**
 * When the search is a cuisine or food type ("ramen", "thai", "boba"), the
 * Geoapify categories for it. Name search alone misses most of those places:
 * a ramen shop is rarely called "… Ramen".
 */
export function foodCategories(text: string): string[] {
  const t = text.trim().toLowerCase().replace(/\s+/g, ' ');
  const key = (ALIASES[t] ?? t).replace(/ /g, '_');
  const out = [
    ...(RESTAURANT.includes(key) ? [`catering.restaurant.${key}`] : []),
    ...(FAST_FOOD.includes(key) ? [`catering.fast_food.${key}`] : []),
    ...(CAFE.includes(key) ? [`catering.cafe.${key}`] : []),
  ];
  if (key === 'coffee_shop' || key === 'coffee') out.push('catering.cafe.coffee', 'catering.cafe.coffee_shop');
  return [...new Set(out)];
}

/** An error from Geoapify, with its status and message (never the API key). */
export class GeoapifyError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Geoapify (https://apidocs.geoapify.com), free tier 3,000 credits/day.
 *
 * Each search asks these at once and merges the answers:
 * - Places API by category when the search is a cuisine or food type,
 *   otherwise Places API by name (category "catering"), and
 * - geocoding autocomplete for points of interest, which handles partial
 *   and misspelled names better.
 * Places is often slow, so it gets a short time limit and is skipped when it
 * runs over. If a request is refused while an area filter is set, it is
 * retried without the filter; the server still drops far-away results and
 * sorts by distance.
 */
export function geoapifyProvider(
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
  opts: { placesTimeoutMs?: number; categoryTimeoutMs?: number } = {},
): PlaceSearchProvider {
  // The Places API can take 10-20 s for name searches over a wide area, while
  // autocomplete answers in 1-2 s. Places only gets this long; if it's slower,
  // the autocomplete results are used on their own.
  const placesTimeoutMs = opts.placesTimeoutMs ?? 3500;
  // Category searches are usually quick but can stall too; never let one hold up the whole search.
  const categoryTimeoutMs = opts.categoryTimeoutMs ?? 5000;
  const get = async (path: string, params: Record<string, string>, signal?: AbortSignal) => {
    const url = new URL(path, BASE);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set('apiKey', apiKey);
    const res = await fetchImpl(url, { signal });
    if (!res.ok) {
      const body = (await res.text().catch(() => '')).slice(0, 300);
      let detail = body;
      try {
        const j = JSON.parse(body) as { message?: string; error?: string };
        detail = j.message ?? j.error ?? body;
      } catch {
        // not JSON
      }
      const shown = { ...params };
      console.error(`Geoapify ${path} returned ${res.status}: ${detail} params=${JSON.stringify(shown)}`);
      if (res.status === 401 || res.status === 403) throw new GeoapifyError(res.status, 'Geoapify rejected the API key');
      if (res.status === 429) throw new GeoapifyError(res.status, 'Geoapify daily limit reached');
      throw new GeoapifyError(res.status, `Geoapify returned ${res.status}`);
    }
    return res.json();
  };

  /** Runs a request; on a 400 with an area filter, tries again without the filter. */
  const getWithFallback = async (path: string, params: Record<string, string>, signal?: AbortSignal) => {
    try {
      return await get(path, params, signal);
    } catch (err) {
      if (err instanceof GeoapifyError && err.status === 400 && params.filter) {
        const { filter: _dropped, ...rest } = params;
        if (path === '/v2/places' && !rest.bias) throw err;
        return get(path, rest, signal);
      }
      throw err;
    }
  };

  return {
    id: 'geoapify',
    label: 'Geoapify',
    attribution: 'Powered by Geoapify · © OpenStreetMap contributors',
    async search(q: PlaceQuery, signal?: AbortSignal): Promise<PlaceResult[]> {
      const capped = (ms: number) => (signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms));
      const limit = String(q.limit ?? 10);
      // bias=proximity ranks nearest first; filter=circle keeps results inside the radius.
      const area: Record<string, string> = {};
      if (q.near) area.bias = `proximity:${q.near.lon},${q.near.lat}`;
      if (q.near && q.radiusMeters) area.filter = `circle:${q.near.lon},${q.near.lat},${Math.round(q.radiusMeters)}`;

      // A cuisine/type word also gets a category search, which is fast and
      // finds places whatever they're called.
      const cats = q.near ? foodCategories(q.text) : [];

      const [places, byCategory, auto] = await Promise.allSettled([
        // Name search on Places is slow (often 7-20 s). For a cuisine word the
        // category search covers it, so only run it for other searches.
        q.near && !cats.length
          ? getWithFallback(
              '/v2/places',
              { categories: 'catering', name: q.text, limit, ...area },
              capped(placesTimeoutMs),
            )
          : Promise.resolve({ features: [] }), // Places needs a location to search around
        cats.length
          ? getWithFallback('/v2/places', { categories: cats.join(','), limit: '20', ...area }, capped(categoryTimeoutMs))
          : Promise.resolve({ features: [] }),
        // Autocomplete is fast and 1 credit per call whatever the limit, so ask for its maximum.
        getWithFallback('/v1/geocode/autocomplete', { text: q.text, type: 'amenity', format: 'json', limit: '20', ...area }, signal),
      ]);
      let partial = false;
      for (const [what, r] of [['Places name search', places], ['Places category search', byCategory], ['autocomplete', auto]] as const) {
        if (r.status === 'rejected') {
          partial = true;
          if (!(r.reason instanceof GeoapifyError)) {
            console.warn(`Geoapify ${what} skipped: ${(r.reason as Error)?.name === 'TimeoutError' ? 'took too long' : String(r.reason)}`);
          }
        }
      }
      if (places.status === 'rejected' && byCategory.status === 'rejected' && auto.status === 'rejected') throw auto.reason;

      const features = (r: PromiseSettledResult<unknown>) =>
        r.status === 'fulfilled' ? ((r.value as { features?: { properties: GeoProps }[] }).features ?? []).map((f) => f.properties) : [];
      const rows: GeoProps[] = [
        ...features(places),
        ...features(byCategory),
        ...(auto.status === 'fulfilled' ? ((auto.value as { results?: GeoProps[] }).results ?? []) : []),
      ];

      // Same place from both endpoints: keep the first (Places has richer data).
      const seen = new Set<string>();
      const out: PlaceResult[] = [];
      for (const r of rows) {
        if (!r.name) continue;
        const key = r.place_id || `${r.name.toLowerCase()}|${r.lat?.toFixed(4)}|${r.lon?.toFixed(4)}`;
        const near = `${r.name.toLowerCase()}|${r.lat?.toFixed(3)}|${r.lon?.toFixed(3)}`;
        if (seen.has(key) || seen.has(near)) continue;
        seen.add(key);
        seen.add(near);
        out.push(toResult(r));
      }
      return partial ? markPartial(out) : out;
    },

    async geocode(text: string, near?: { lat: number; lon: number }, signal?: AbortSignal): Promise<GeoLocation[]> {
      const params: Record<string, string> = { text, format: 'json', limit: '5' };
      if (near) params.bias = `proximity:${near.lon},${near.lat}`;
      const body = (await get('/v1/geocode/autocomplete', params, signal)) as { results?: GeoProps[] };
      return (body.results ?? [])
        .filter((r) => r.lat != null && r.lon != null)
        .map((r) => ({ label: r.formatted ?? r.name ?? text, lat: r.lat!, lon: r.lon! }));
    },
  };
}

function toResult(r: GeoProps): PlaceResult {
  const cuisine = r.catering?.cuisine ?? r.datasource?.raw?.cuisine ?? '';
  const kinds = (r.categories ?? (r.category ? [r.category] : []))
    .filter((c) => c.startsWith('catering.'))
    .map((c) => c.split('.').pop()!)
    .filter((c, i, all) => all.indexOf(c) === i);
  return {
    id: r.place_id,
    name: r.name!,
    address: r.address_line2 ?? r.formatted ?? null,
    area: r.suburb ?? r.district ?? r.city ?? null,
    lat: r.lat ?? null,
    lon: r.lon ?? null,
    kinds,
    cuisines: cuisine
      .split(/[;,]/)
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean),
    url: r.website ?? r.datasource?.raw?.website ?? r.datasource?.raw?.['contact:website'] ?? null,
  };
}
