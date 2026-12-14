import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type Category, type Session, type Spot } from './api.ts';

type Data = {
  session: Session;
  spots: Spot[];
  categories: Category[];
  categoryById: Map<number, Category>;
  loaded: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  /** Put a changed spot into the local list without refetching everything. */
  upsertSpot: (spot: Spot) => void;
  removeSpot: (id: number) => void;
  setCategories: (cats: Category[]) => void;
};

const DataContext = createContext<Data | null>(null);

export function DataProvider({ session, children }: { session: Session; children: ReactNode }) {
  const [spots, setSpots] = useState<Spot[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([api.spots(), api.categories()]);
      setSpots(s);
      setCategories(c);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const upsertSpot = useCallback(
    (spot: Spot) => {
      setSpots((prev) => {
        const i = prev.findIndex((s) => s.id === spot.id);
        if (i === -1) return [...prev, spot];
        const next = prev.slice();
        next[i] = spot;
        return next;
      });
      // Category counts may have changed.
      void api.categories().then(setCategories).catch(() => {});
    },
    [],
  );

  const removeSpot = useCallback((id: number) => {
    setSpots((prev) => prev.filter((s) => s.id !== id));
    void api.categories().then(setCategories).catch(() => {});
  }, []);

  const value = useMemo<Data>(
    () => ({
      session,
      spots,
      categories,
      categoryById: new Map(categories.map((c) => [c.id, c])),
      loaded,
      error,
      refresh,
      upsertSpot,
      removeSpot,
      setCategories,
    }),
    [session, spots, categories, loaded, error, refresh, upsertSpot, removeSpot],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): Data {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData outside DataProvider');
  return ctx;
}

/** useState that remembers its value in localStorage (per browser). */
export function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...initial, ...JSON.parse(raw) } : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage unavailable (private mode): fine, just not remembered
    }
  }, [key, value]);
  return [value, setValue] as const;
}

/**
 * Drops ids of categories that no longer exist (deleted since the filter was
 * saved), so a stale filter never silently hides everything.
 */
export function usePruneDeletedCategories(ids: number[], onChange: (ids: number[]) => void) {
  const { categoryById, loaded, error } = useData();
  useEffect(() => {
    if (!loaded || error || !ids.length) return;
    const known = ids.filter((id) => categoryById.has(id));
    if (known.length !== ids.length) onChange(known);
  }, [ids, categoryById, loaded, error, onChange]);
}

/**
 * The "any" category filter: any chosen category within a group (Cuisine,
 * Type, Dining, Other), and every group with a choice must match. Same rule
 * as the server's pick.
 */
export function matchesCategories(spotIds: number[], chosen: number[], categoryById: Map<number, Category>) {
  const byKind = new Map<string, number[]>();
  for (const id of chosen) {
    const kind = categoryById.get(id)?.kind;
    if (kind) byKind.set(kind, [...(byKind.get(kind) ?? []), id]);
  }
  return [...byKind.values()].every((ids) => ids.some((id) => spotIds.includes(id)));
}
