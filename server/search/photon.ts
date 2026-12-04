import type { GeoLocation, PlaceQuery, PlaceResult, PlaceSearchProvider } from './types.ts';

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties: {
    osm_id?: number;
    osm_type?: string;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    locality?: string;
    city?: string;
    state?: string;
    postcode?: string;
  };
};

/** Food-related OpenStreetMap tags to search within. */
const FOOD_TAGS = [
  'amenity:restaurant',
  'amenity:fast_food',
  'amenity:cafe',
  'amenity:food_court',
  'amenity:ice_cream',
  'amenity:bar',
  'amenity:pub',
  'shop:bakery',
];

/**
 * Photon (OpenStreetMap search, https://github.com/komoot/photon). Point it at
 * your own Photon server for unlimited use; the public demo is for light testing only.
 */
export function photonProvider(baseUrl: string, fetchImpl: typeof fetch = fetch): PlaceSearchProvider {
  return {
    id: 'photon',
    label: 'Photon (OpenStreetMap)',
    attribution: '© OpenStreetMap contributors',
    async search(q: PlaceQuery, signal?: AbortSignal): Promise<PlaceResult[]> {
      const url = new URL('/api', baseUrl);
      url.searchParams.set('q', q.text);
      url.searchParams.set('limit', String(q.limit ?? 10));
      url.searchParams.set('lang', 'en');
      for (const tag of FOOD_TAGS) url.searchParams.append('osm_tag', tag);
      if (q.near) {
        url.searchParams.set('lat', String(q.near.lat));
        url.searchParams.set('lon', String(q.near.lon));
      }

      const res = await fetchImpl(url, { signal });
      if (!res.ok) throw new Error(`Photon returned ${res.status}`);
      const body = (await res.json()) as { features?: PhotonFeature[] };
      return (body.features ?? [])
        .filter((f) => f.properties.name)
        .map((f) => {
          const p = f.properties;
          const street = [p.housenumber, p.street].filter(Boolean).join(' ');
          const address = [street, p.city, p.state].filter(Boolean).join(', ') || null;
          const [lon, lat] = f.geometry?.coordinates ?? [null, null];
          return {
            id: `${p.osm_type ?? ''}${p.osm_id ?? ''}`,
            name: p.name!,
            address,
            area: p.district ?? p.locality ?? p.city ?? null,
            lat,
            lon,
            kinds: p.osm_value ? [p.osm_value] : [],
            cuisines: [],
            url: null,
          };
        });
    },

    async geocode(text: string, near?: { lat: number; lon: number }, signal?: AbortSignal): Promise<GeoLocation[]> {
      const url = new URL('/api', baseUrl);
      url.searchParams.set('q', text);
      url.searchParams.set('limit', '5');
      url.searchParams.set('lang', 'en');
      if (near) {
        url.searchParams.set('lat', String(near.lat));
        url.searchParams.set('lon', String(near.lon));
      }
      const res = await fetchImpl(url, { signal });
      if (!res.ok) throw new Error(`Photon returned ${res.status}`);
      const body = (await res.json()) as { features?: PhotonFeature[] };
      return (body.features ?? [])
        .filter((f) => f.geometry?.coordinates)
        .map((f) => {
          const p = f.properties;
          const label = [p.name, p.city, p.state, p.postcode].filter(Boolean).join(', ');
          const [lon, lat] = f.geometry!.coordinates!;
          return { label: label || text, lat, lon };
        });
    },
  };
}
