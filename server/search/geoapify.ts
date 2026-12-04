import type { GeoLocation, PlaceQuery, PlaceResult, PlaceSearchProvider } from './types.ts';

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
 * Each search asks two endpoints at once and merges the answers:
 * - Places API (food places, category "catering", matched by name), and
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
  opts: { placesTimeoutMs?: number } = {},
): PlaceSearchProvider {
  // The Places API can take 10-20 s for name searches over a wide area, while
  // autocomplete answers in 1-2 s. Places only gets this long; if it's slower,
  // the autocomplete results are used on their own.
  const placesTimeoutMs = opts.placesTimeoutMs ?? 3500;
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
      const limit = String(q.limit ?? 10);
      // bias=proximity ranks nearest first; filter=circle keeps results inside the radius.
      const area: Record<string, string> = {};
      if (q.near) area.bias = `proximity:${q.near.lon},${q.near.lat}`;
      if (q.near && q.radiusMeters) area.filter = `circle:${q.near.lon},${q.near.lat},${Math.round(q.radiusMeters)}`;

      const [places, auto] = await Promise.allSettled([
        q.near
          ? getWithFallback(
              '/v2/places',
              { categories: 'catering', name: q.text, limit, ...area },
              signal ? AbortSignal.any([signal, AbortSignal.timeout(placesTimeoutMs)]) : AbortSignal.timeout(placesTimeoutMs),
            )
          : Promise.resolve({ features: [] }), // Places needs a location to search around
        getWithFallback('/v1/geocode/autocomplete', { text: q.text, type: 'amenity', format: 'json', limit, ...area }, signal),
      ]);
      if (places.status === 'rejected' && auto.status === 'rejected') throw auto.reason;

      const rows: GeoProps[] = [
        ...(places.status === 'fulfilled' ? ((places.value as { features?: { properties: GeoProps }[] }).features ?? []).map((f) => f.properties) : []),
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
      return out;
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
