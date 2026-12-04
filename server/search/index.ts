import { withCache } from './cache.ts';
import { geoapifyProvider } from './geoapify.ts';
import { photonProvider } from './photon.ts';
import type { PlaceSearchProvider } from './types.ts';

export type { GeoLocation, PlaceResult, PlaceQuery, PlaceSearchProvider } from './types.ts';

/**
 * Builds the online place search provider from env vars.
 *
 *   SEARCH_PROVIDER=geoapify (default)  needs GEOAPIFY_API_KEY
 *   SEARCH_PROVIDER=photon              needs PHOTON_URL (self-hosted Photon)
 *   SEARCH_PROVIDER=none                online search off
 *
 * Returns null when search is off or not configured; adding spots by hand
 * always works either way.
 */
export function providerFromEnv(env: NodeJS.ProcessEnv): PlaceSearchProvider | null {
  const choice = (env.SEARCH_PROVIDER ?? 'geoapify').trim().toLowerCase();
  let provider: PlaceSearchProvider | null = null;
  switch (choice) {
    case '':
    case 'none':
    case 'off':
      return null;
    case 'geoapify':
      if (!env.GEOAPIFY_API_KEY) {
        console.log('Online search is off: set GEOAPIFY_API_KEY to turn on Geoapify search.');
        return null;
      }
      provider = geoapifyProvider(env.GEOAPIFY_API_KEY);
      break;
    case 'photon':
      if (!env.PHOTON_URL) {
        console.log('Online search is off: SEARCH_PROVIDER=photon needs PHOTON_URL.');
        return null;
      }
      provider = photonProvider(env.PHOTON_URL);
      break;
    default:
      console.warn(`Unknown SEARCH_PROVIDER "${choice}"; online search is off.`);
      return null;
  }
  return withCache(provider);
}

/** Parses "lat,lon" (e.g. SEARCH_BIAS=37.3382,-121.8863). */
export function parseLatLon(value: string | undefined): { lat: number; lon: number } | undefined {
  if (!value) return undefined;
  const [lat, lon] = value.split(',').map((v) => Number(v.trim()));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return undefined;
  return { lat, lon };
}
