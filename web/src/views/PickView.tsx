import { useEffect, useRef, useState } from 'react';
import { api, type PickRequest, type Spot } from '../api.ts';
import { CategoryChips } from '../components/CategoryChips.tsx';
import { PriceChips } from '../components/PriceChips.tsx';
import { CategoryTags, SpotMeta } from '../components/SpotCard.tsx';
import { useData, usePruneDeletedCategories, useStoredState } from '../data.tsx';
import { mapsUrl, relativeDays } from '../format.ts';
import { href } from '../router.ts';
import { useToast } from '../toast.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';

type Filters = {
  categoryIds: number[];
  categoryMatch: 'any' | 'all';
  prices: number[];
  favoritesOnly: boolean;
  skipRecent: boolean;
  recentDays: number;
  favoritesBoost: boolean;
};

const DEFAULT_FILTERS: Filters = {
  categoryIds: [],
  categoryMatch: 'any',
  prices: [],
  favoritesOnly: false,
  skipRecent: false,
  recentDays: 7,
  favoritesBoost: false,
};

const SHUFFLE_MS = 900;
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function PickView() {
  const { spots, categories, categoryById, upsertSpot, loaded } = useData();
  const toast = useToast();
  const [filters, setFilters] = useStoredState<Filters>('rr.pickFilters', DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [result, setResult] = useState<{ spot: Spot | null; remaining: number; poolSize: number } | null>(null);
  const [shuffleName, setShuffleName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef<number[]>([]);
  const spansGroups = new Set(filters.categoryIds.map((id) => categoryById.get(id)?.kind)).size > 1;
  usePruneDeletedCategories(filters.categoryIds, (categoryIds) => setFilters((f) => ({ ...f, categoryIds })));

  const activeFilterCount =
    (filters.categoryIds.length ? 1 : 0) +
    (filters.prices.length ? 1 : 0) +
    (filters.favoritesOnly ? 1 : 0) +
    (filters.skipRecent ? 1 : 0);

  // Changing filters starts a fresh round.
  const filterKey = JSON.stringify(filters);
  useEffect(() => {
    seen.current = [];
    setResult(null);
  }, [filterKey]);

  const request = (): PickRequest => ({
    categoryIds: filters.categoryIds,
    categoryMatch: filters.categoryMatch,
    prices: filters.prices,
    favoritesOnly: filters.favoritesOnly,
    notVisitedWithinDays: filters.skipRecent ? filters.recentDays : 0,
    favoriteWeight: filters.favoritesBoost ? 2 : 1,
    excludeIds: seen.current,
  });

  const pick = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const call = api.pick(request());

    // Flip through names while we wait, like a slot machine.
    let timer: number | undefined;
    if (!reducedMotion() && spots.length > 1) {
      let i = Math.floor(Math.random() * spots.length);
      timer = window.setInterval(() => {
        i = (i + 1 + Math.floor(Math.random() * 3)) % spots.length;
        setShuffleName(spots[i].name);
      }, 70);
      await new Promise((r) => setTimeout(r, SHUFFLE_MS));
    }

    try {
      const res = await call;
      if (res.spot) {
        seen.current = res.roundReset ? [res.spot.id] : [...seen.current, res.spot.id];
        if (res.roundReset) toast({ text: 'You’ve seen every match, starting a new round' });
      }
      setResult({ spot: res.spot, remaining: res.remaining, poolSize: res.poolSize });
      navigator.vibrate?.(20);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      window.clearInterval(timer);
      setShuffleName(null);
      setBusy(false);
    }
  };

  const markVisited = async (spot: Spot) => {
    try {
      const updated = await api.addVisit(spot.id);
      upsertSpot(updated);
      setResult((r) => (r ? { ...r, spot: updated } : r));
      toast({
        text: `Enjoy ${spot.name}!`,
        action: {
          label: 'Undo',
          run: () =>
            void api.undoVisit(spot.id).then((s) => {
              upsertSpot(s);
              setResult((r) => (r?.spot?.id === s.id ? { ...r, spot: s } : r));
            }),
        },
      });
    } catch (e) {
      toast({ text: (e as Error).message });
    }
  };

  if (loaded && spots.length === 0) {
    return (
      <section className="view pick-view">
        <header className="view-header">
          <h1>Where to eat?</h1>
          <ThemeToggle />
        </header>
        <div className="empty big">
          <div className="empty-art" aria-hidden>
            🍜🌮🍣
          </div>
          <h2>Add a few spots first</h2>
          <p>Save the places you like, and Restaurandom picks one for you when nobody can decide.</p>
          <a className="btn primary" href={href.add}>
            Add your first spot
          </a>
        </div>
      </section>
    );
  }

  const spot = result?.spot;

  return (
    <section className="view pick-view">
      <header className="view-header">
        <h1>Where to eat?</h1>
        <button
          className={activeFilterCount ? 'btn small filter-btn active' : 'btn small filter-btn'}
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
        >
          Filters{activeFilterCount ? ` · ${activeFilterCount}` : ''}
        </button>
        <ThemeToggle />
      </header>

      {showFilters && (
        <div className="card filters">
          {categories.length > 0 && (
            <div className="filter-block">
              <div className="filter-title">
                <span>Craving</span>
                {filters.categoryIds.length > 1 && (
                  <div className="segmented tiny">
                    {(['any', 'all'] as const).map((m) => (
                      <button
                        key={m}
                        className={filters.categoryMatch === m ? 'seg on' : 'seg'}
                        onClick={() => setFilters({ ...filters, categoryMatch: m })}
                      >
                        {m === 'any' ? 'Any of these' : 'All of these'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {/* Every category from the Categories screen, a tab per group, like the spot form. */}
              <CategoryChips
                selected={filters.categoryIds}
                onChange={(categoryIds) => setFilters({ ...filters, categoryIds })}
              />
              {filters.categoryMatch === 'any' && spansGroups && (
                <p className="muted small">Any one in each tab, e.g. Mexican or Thai, and Takeout.</p>
              )}
            </div>
          )}
          <div className="filter-block">
            <div className="filter-title">
              <span>Price</span>
            </div>
            <PriceChips multi value={filters.prices} onChange={(prices) => setFilters({ ...filters, prices })} />
          </div>
          <label className="switch-row">
            <span>Favorites only</span>
            <input
              type="checkbox"
              checked={filters.favoritesOnly}
              onChange={(e) => setFilters({ ...filters, favoritesOnly: e.target.checked })}
            />
          </label>
          {!filters.favoritesOnly && (
            <label className="switch-row">
              <span>Favorites come up more often</span>
              <input
                type="checkbox"
                checked={filters.favoritesBoost}
                onChange={(e) => setFilters({ ...filters, favoritesBoost: e.target.checked })}
              />
            </label>
          )}
          <label className="switch-row">
            <span>
              Skip places we went to in the last{' '}
              <select
                value={filters.recentDays}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setFilters({ ...filters, recentDays: Number(e.target.value), skipRecent: true })}
              >
                {[3, 7, 14, 30].map((d) => (
                  <option key={d} value={d}>
                    {d} days
                  </option>
                ))}
              </select>
            </span>
            <input
              type="checkbox"
              checked={filters.skipRecent}
              onChange={(e) => setFilters({ ...filters, skipRecent: e.target.checked })}
            />
          </label>
          {activeFilterCount > 0 && (
            <button className="btn ghost small" onClick={() => setFilters(DEFAULT_FILTERS)}>
              Clear filters
            </button>
          )}
        </div>
      )}

      <div className={`stage${busy ? ' spinning' : ''}${spot && !busy ? ' landed' : ''}`}>
        {busy && shuffleName ? (
          <div className="stage-shuffle" aria-hidden>
            {shuffleName}
          </div>
        ) : spot ? (
          <article className="result" aria-live="polite">
            <div className="result-kicker">Tonight’s pick</div>
            <h2 className="result-name">
              {spot.favorite && <span className="fav">★ </span>}
              {spot.name}
            </h2>
            <SpotMeta spot={spot} />
            <CategoryTags ids={spot.categoryIds} />
            {spot.notes && <p className="result-notes">“{spot.notes}”</p>}
            <p className="result-visits">
              {spot.visitCount
                ? `Been here ${spot.visitCount}× · last ${relativeDays(spot.lastVisitedAt).toLowerCase()}`
                : 'Haven’t been yet'}
            </p>
            <div className="result-actions">
              <button className="btn primary" onClick={() => void markVisited(spot)}>
                We’re going!
              </button>
              <a className="btn" href={mapsUrl(spot)} target="_blank" rel="noreferrer">
                Directions
              </a>
              <a className="btn ghost" href={href.spot(spot.id)}>
                Details
              </a>
            </div>
          </article>
        ) : result && !result.spot ? (
          <div className="stage-empty">
            <p>Nothing matches these filters.</p>
            <button className="btn small" onClick={() => setShowFilters(true)}>
              Change filters
            </button>
          </div>
        ) : (
          <div className="stage-idle">
            <span className="dice" aria-hidden>
              🎲
            </span>
            <p>
              {spots.length} spot{spots.length === 1 ? '' : 's'} in the hat
            </p>
          </div>
        )}
      </div>

      {error && <p className="field-error center">{error}</p>}

      <div className="pick-bar">
        <button className="btn primary huge" onClick={() => void pick()} disabled={busy}>
          {busy ? 'Picking…' : spot ? 'Nah, pick again' : 'Pick for me'}
        </button>
        {result?.spot && (
          <p className="round-info">
            {result.remaining > 0
              ? `${result.remaining} more to go before any repeats`
              : result.poolSize > 1
                ? 'That was the last new one; next pick starts over'
                : 'Only one spot matches'}
          </p>
        )}
      </div>
    </section>
  );
}
