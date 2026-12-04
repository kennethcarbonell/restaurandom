import type { PlaceResult } from './types.ts';

const METERS_PER_MILE = 1609.344;
export const milesToMeters = (miles: number) => miles * METERS_PER_MILE;

/** Great-circle distance in miles. */
export function distanceMiles(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h)) / METERS_PER_MILE;
}

/**
 * Adds distance from the search center, drops anything outside the radius
 * (for providers that can't filter by area themselves), and sorts nearest
 * first. Results without coordinates go last. Cheap: at most a few dozen rows.
 */
export function nearestFirst(
  results: PlaceResult[],
  center: { lat: number; lon: number } | undefined,
  radiusMiles: number | undefined,
): PlaceResult[] {
  if (!center) return results;
  return results
    .map((r) => ({
      ...r,
      distanceMiles:
        r.lat != null && r.lon != null ? Math.round(distanceMiles(center, { lat: r.lat, lon: r.lon }) * 10) / 10 : null,
    }))
    .filter((r) => !radiusMiles || r.distanceMiles == null || r.distanceMiles <= radiusMiles)
    .sort((a, b) => (a.distanceMiles ?? Infinity) - (b.distanceMiles ?? Infinity));
}
