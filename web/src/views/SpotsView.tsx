import { useDeferredValue, useMemo, useState } from 'react';
import { CategoryChips } from '../components/CategoryChips.tsx';
import { SpotRow } from '../components/SpotCard.tsx';
import { matchesCategories, useData, usePruneDeletedCategories, useStoredState } from '../data.tsx';
import { href } from '../router.ts';
import { ThemeToggle } from '../components/ThemeToggle.tsx';

type Sort = 'name' | 'recent' | 'visited' | 'stale';

const SORTS: { key: Sort; label: string }[] = [
  { key: 'name', label: 'A–Z' },
  { key: 'recent', label: 'Newest' },
  { key: 'visited', label: 'Most visited' },
  { key: 'stale', label: 'Not lately' },
];

export function SpotsView() {
  const { spots, categoryById, categories, loaded } = useData();
  const [state, setState] = useStoredState('rr.spotsView', {
    sort: 'name' as Sort,
    categoryIds: [] as number[],
    showCats: false,
  });
  usePruneDeletedCategories(state.categoryIds, (categoryIds) => setState((st) => ({ ...st, categoryIds })));
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim().toLowerCase());

  const filtered = useMemo(() => {
    const terms = q.split(/\s+/).filter(Boolean);
    let list = spots.filter((s) => {
      if (state.categoryIds.length && !matchesCategories(s.categoryIds, state.categoryIds, categoryById)) return false;
      if (!terms.length) return true;
      const hay = [
        s.name,
        s.area,
        s.address,
        s.notes,
        ...s.categoryIds.map((id) => categoryById.get(id)?.name),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    const byName = (a: (typeof list)[0], b: (typeof list)[0]) => a.name.localeCompare(b.name);
    list = list.slice().sort((a, b) => {
      switch (state.sort) {
        case 'recent':
          return b.createdAt.localeCompare(a.createdAt);
        case 'visited':
          return b.visitCount - a.visitCount || byName(a, b);
        case 'stale':
          return (a.lastVisitedAt ?? '').localeCompare(b.lastVisitedAt ?? '') || byName(a, b);
        default:
          return Number(b.favorite) - Number(a.favorite) || byName(a, b);
      }
    });
    return list;
  }, [spots, q, state.sort, state.categoryIds, categoryById]);

  return (
    <section className="view">
      <header className="view-header">
        <h1>Your spots</h1>
        <span className="count">{spots.length}</span>
        <ThemeToggle />
      </header>

      <div className="search-bar">
        <input
          type="search"
          inputMode="search"
          placeholder="Search name, area, category, notes…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search your spots"
        />
      </div>

      <div className="toolbar">
        <div className="segmented tiny scroll">
          {SORTS.map((s) => (
            <button
              key={s.key}
              className={state.sort === s.key ? 'seg on' : 'seg'}
              onClick={() => setState({ ...state, sort: s.key })}
            >
              {s.label}
            </button>
          ))}
        </div>
        {categories.length > 0 && (
          <button
            className={state.categoryIds.length ? 'btn small filter-btn active' : 'btn small filter-btn'}
            onClick={() => setState({ ...state, showCats: !state.showCats })}
            aria-expanded={state.showCats}
          >
            Categories{state.categoryIds.length ? ` · ${state.categoryIds.length}` : ''}
          </button>
        )}
      </div>

      {state.showCats && categories.length > 0 && (
        <div className="card">
          {/* Every category from the Categories screen, a tab per group. */}
          <CategoryChips
            selected={state.categoryIds}
            onChange={(categoryIds) => setState({ ...state, categoryIds })}
          />
        </div>
      )}

      {!loaded ? null : spots.length === 0 ? (
        <div className="empty">
          <p>No spots yet.</p>
          <a className="btn primary" href={href.add}>
            Add a spot
          </a>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty">
          <p>No spots match.</p>
          <button className="btn small" onClick={() => {
              setSearch('');
              setState({ ...state, categoryIds: [] });
            }}>
            Clear search
          </button>
        </div>
      ) : (
        <div className="list">
          {filtered.map((s) => (
            <SpotRow key={s.id} spot={s} />
          ))}
        </div>
      )}
    </section>
  );
}
