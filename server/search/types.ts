/** A place found through an external search provider, ready to save as a spot. */
export type PlaceResult = {
  /** Provider-specific id, stored on the spot as source_id. */
  id: string;
  name: string;
  address: string | null;
  /** Neighborhood or city, used as the spot's "area". */
  area: string | null;
  lat: number | null;
  lon: number | null;
  /** Provider's own category labels, e.g. "restaurant", "fast_food". */
  kinds: string[];
  /** Cuisine tags when the provider knows them, e.g. ["vietnamese"]. */
  cuisines: string[];
  url: string | null;
  /** Miles from the search center; set by the server after searching. */
  distanceMiles?: number | null;
};

export type PlaceQuery = {
  text: string;
  /** Bias results toward this point. */
  near?: { lat: number; lon: number };
  /** Only return places within this many meters of `near`. */
  radiusMeters?: number;
  limit?: number;
};

/**
 * One external place search backend. To add a provider, implement this and
 * register it in ./index.ts.
 */
export interface PlaceSearchProvider {
  id: string;
  label: string;
  /** Text the UI must show beside results (licence terms of the data). */
  attribution: string;
  search(q: PlaceQuery, signal?: AbortSignal): Promise<PlaceResult[]>;
  /** Look up a city, ZIP code or address, for setting the search location. */
  geocode?(text: string, near?: { lat: number; lon: number }, signal?: AbortSignal): Promise<GeoLocation[]>;
}

export type GeoLocation = { label: string; lat: number; lon: number };

/**
 * Set on a result list when part of the search was cut off (e.g. a lookup
 * took too long). Such lists, and empty ones, are not cached, so trying
 * again can do better.
 */
export const PARTIAL = Symbol('partial results');
export const isPartial = (results: PlaceResult[]) => (results as PlaceResult[] & { [PARTIAL]?: boolean })[PARTIAL] === true;
export const markPartial = (results: PlaceResult[]) =>
  Object.assign(results, { [PARTIAL]: true }) as PlaceResult[];
