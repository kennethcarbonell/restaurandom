export type CategoryKind = 'cuisine' | 'style' | 'service' | 'custom';

export type Category = {
  id: number;
  name: string;
  kind: CategoryKind;
  emoji: string | null;
  /** Built-ins only: the emoji it ships with. */
  defaultEmoji: string | null;
  builtIn: boolean;
  spotCount: number;
};

export type Spot = {
  id: number;
  name: string;
  area: string | null;
  address: string | null;
  price: number | null;
  notes: string | null;
  url: string | null;
  favorite: boolean;
  lat: number | null;
  lon: number | null;
  source: string | null;
  sourceId: string | null;
  categoryIds: number[];
  visitCount: number;
  lastVisitedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SpotInput = Partial<Omit<Spot, 'id' | 'visitCount' | 'lastVisitedAt' | 'createdAt' | 'updatedAt'>>;

export type PlaceResult = {
  id: string;
  name: string;
  address: string | null;
  area: string | null;
  lat: number | null;
  lon: number | null;
  kinds: string[];
  cuisines: string[];
  url: string | null;
  distanceMiles?: number | null;
};

export type SearchLocation = { label: string; lat: number; lon: number };

export type Settings = {
  searchLocation: SearchLocation | null;
  searchRadiusMiles: number | null;
  defaults: { searchLocation: SearchLocation | null; searchRadiusMiles: number };
};

export type User = { id: number; username: string; displayName: string; isAdmin: boolean; createdAt: string };
export type Person = User & { spotCount: number };
export type Invite = { id: number; createdAt: string; expiresAt: string; createdBy: string };
export type NewAccount = { username: string; displayName: string; password: string };

export type Session = {
  authRequired: boolean;
  /** True once accounts are set up: everyone signs in with a username. */
  accounts: boolean;
  signedIn: boolean;
  user: User | null;
  placesSearch: { provider: string; label: string; attribution: string } | null;
};

export type PickRequest = {
  categoryIds?: number[];
  categoryMatch?: 'any' | 'all';
  prices?: number[];
  favoritesOnly?: boolean;
  notVisitedWithinDays?: number;
  excludeIds?: number[];
  favoriteWeight?: number;
};

export type PickResult = { spot: Spot | null; poolSize: number; remaining: number; roundReset: boolean };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Called when the server says we're signed out, so the app can show the login screen. */
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection.");
  }
  if (res.status === 401 && path !== '/login' && path !== '/account') onUnauthorized();
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

const qs = (params: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return s ? `?${s}` : '';
};

export const api = {
  session: () => request<Session>('GET', '/session'),
  login: (password: string, username?: string) => request<{ ok: true }>('POST', '/login', { username, password }),
  logout: () => request<{ ok: true }>('POST', '/logout'),

  setupAccount: (input: NewAccount) => request<User>('POST', '/account/setup', input),
  updateAccount: (input: { displayName?: string; currentPassword?: string; newPassword?: string }) =>
    request<User>('PATCH', '/account', input),
  users: () => request<Person[]>('GET', '/users'),
  removeUser: (id: number) => request<void>('DELETE', `/users/${id}`),
  invites: () => request<Invite[]>('GET', '/invites'),
  createInvite: () => request<{ token: string; invite: Invite }>('POST', '/invites'),
  revokeInvite: (id: number) => request<void>('DELETE', `/invites/${id}`),
  checkInvite: (token: string) => request<{ invitedBy: string }>('GET', `/invites/${encodeURIComponent(token)}`),
  acceptInvite: (token: string, input: NewAccount) =>
    request<User>('POST', `/invites/${encodeURIComponent(token)}/accept`, input),

  categories: () => request<Category[]>('GET', '/categories'),
  createCategory: (input: { name: string; emoji?: string | null; kind?: CategoryKind }) => request<Category>('POST', '/categories', input),
  updateCategory: (id: number, input: { name?: string; emoji?: string | null; kind?: CategoryKind }) =>
    request<Category>('PATCH', `/categories/${id}`, input),
  deleteCategory: (id: number) => request<void>('DELETE', `/categories/${id}`),

  spots: (q?: string) => request<Spot[]>('GET', `/spots${qs({ q })}`),
  spot: (id: number) => request<Spot>('GET', `/spots/${id}`),
  createSpot: (input: SpotInput) => request<Spot>('POST', '/spots', input),
  updateSpot: (id: number, input: SpotInput) => request<Spot>('PATCH', `/spots/${id}`, input),
  deleteSpot: (id: number) => request<void>('DELETE', `/spots/${id}`),
  addVisit: (id: number) => request<Spot>('POST', `/spots/${id}/visits`),
  undoVisit: (id: number) => request<Spot>('DELETE', `/spots/${id}/visits/latest`),

  pick: (req: PickRequest) => request<PickResult>('POST', '/pick', req),

  settings: () => request<Settings>('GET', '/settings'),
  updateSettings: (input: { searchLocation?: SearchLocation | null; searchRadiusMiles?: number | null }) =>
    request<Settings>('PATCH', '/settings', input),
  geocode: (q: string) => request<{ results: SearchLocation[] }>('GET', `/places/geocode${qs({ q })}`),

  searchPlaces: (q: string) =>
    request<{ results: PlaceResult[]; attribution: string }>('GET', `/places/search${qs({ q })}`),
};
