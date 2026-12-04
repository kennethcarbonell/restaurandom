import type { PlaceQuery, PlaceResult, PlaceSearchProvider } from './types.ts';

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

/**
 * Geoapify (https://apidocs.geoapify.com), free tier 3,000 credits/day.
 * Searches food places (category "catering") by name with the Places API, and
 * falls back to geocoding autocomplete for places Places can't match by name.
 */
export function geoapifyProvider(apiKey: string, fetchImpl: typeof fetch = fetch): PlaceSearchProvider {
  const get = async (path: string, params: Record<string, string>, signal?: AbortSignal) => {
    const url = new URL(path, BASE);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set('apiKey', apiKey);
    const res = await fetchImpl(url, { signal });
    if (res.status === 401 || res.status === 403) throw new Error('Geoapify rejected the API key');
    if (res.status === 429) throw new Error('Geoapify daily limit reached');
    if (!res.ok) throw new Error(`Geoapify returned ${res.status}`);
    return res.json();
  };

  return {
    id: 'geoapify',
    label: 'Geoapify',
    attribution: 'Powered by Geoapify · © OpenStreetMap contributors',
    async search(q: PlaceQuery, signal?: AbortSignal): Promise<PlaceResult[]> {
      const limit = String(q.limit ?? 10);
      // bias=proximity makes Geoapify rank nearest first; filter=circle drops anything outside the radius.
      const bias: Record<string, string> = q.near ? { bias: `proximity:${q.near.lon},${q.near.lat}` } : {};
      if (q.near && q.radiusMeters) bias.filter = `circle:${q.near.lon},${q.near.lat},${Math.round(q.radiusMeters)}`;

      const places = (await get('/v2/places', { categories: 'catering', name: q.text, limit, ...bias }, signal)) as {
        features?: { properties: GeoProps }[];
      };
      let rows = (places.features ?? []).map((f) => f.properties);

      if (!rows.length) {
        const auto = (await get(
          '/v1/geocode/autocomplete',
          { text: q.text, type: 'amenity', format: 'json', limit, ...bias },
          signal,
        )) as { results?: GeoProps[] };
        rows = auto.results ?? [];
      }

      return rows.filter((r) => r.name).map(toResult);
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
