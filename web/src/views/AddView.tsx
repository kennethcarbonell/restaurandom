import { useEffect, useState } from 'react';
import { api, type PlaceResult } from '../api.ts';
import { SearchArea } from '../components/SearchArea.tsx';
import { useData } from '../data.tsx';
import { href } from '../router.ts';
import { SpotForm } from './SpotForm.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';

/** The Add tab: "Custom spot" (default) and "Search a spot". */
export function AddView({ mode }: { mode: 'custom' | 'search' }) {
  const { session } = useData();
  // A picked search result; kept here so "Back to results" returns to the same list.
  const [picked, setPicked] = useState<PlaceResult | null>(null);

  return (
    <section className="view">
      <header className="view-header">
        <h1>Add a spot</h1>
        <ThemeToggle />
      </header>

      <nav className="segmented subtabs" aria-label="How to add">
        <a href={href.add} className={mode === 'custom' ? 'seg on' : 'seg'} aria-current={mode === 'custom' ? 'page' : undefined}>
          ✏️ Custom spot
        </a>
        <a
          href={href.addSearch}
          className={mode === 'search' ? 'seg on' : 'seg'}
          aria-current={mode === 'search' ? 'page' : undefined}
        >
          🔎 Search a spot
        </a>
      </nav>

      {mode === 'custom' && <SpotForm key="custom" embedded />}

      {mode === 'search' &&
        (!session.placesSearch ? (
          <div className="card">
            <h2 className="card-title">Online search isn’t set up</h2>
            <p className="muted small">
              Add a free Geoapify key as <code>GEOAPIFY_API_KEY</code> in the server’s <code>.env</code> file and restart
              the app. Until then you can add spots by hand.
            </p>
            <a className="btn primary" href={href.add}>
              Add a custom spot
            </a>
          </div>
        ) : (
          <>
            {/* Stays mounted while a result is open, so the query and results survive "Back". */}
            <div hidden={picked !== null}>
              <PlaceSearch onPick={setPicked} attribution={session.placesSearch.attribution} />
            </div>
            {picked && (
              <>
                <div className="picked-bar">
                  <button type="button" className="btn small ghost" onClick={() => setPicked(null)}>
                    ‹ Back to results
                  </button>
                  <span className="muted small">Check the details, then save.</span>
                </div>
                <SpotForm key={picked.id} place={picked} embedded onAdded={() => setPicked(null)} />
              </>
            )}
          </>
        ))}
    </section>
  );
}

function PlaceSearch({ onPick, attribution }: { onPick: (p: PlaceResult) => void; attribution: string }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'done'>('idle');
  const [error, setError] = useState('');
  // Bumped when the search location changes, to re-run the search.
  const [areaVersion, setAreaVersion] = useState(0);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) {
      setResults([]);
      setStatus('idle');
      return;
    }
    let cancelled = false;
    // Wait for a pause in typing so we stay well inside the free daily limit.
    const t = window.setTimeout(async () => {
      setStatus('loading');
      try {
        const res = await api.searchPlaces(text);
        if (!cancelled) {
          setResults(res.results);
          setStatus('done');
        }
      } catch (e) {
        if (!cancelled) {
          setStatus('error');
          setError((e as Error).message);
        }
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [q, areaVersion]);

  return (
    <div className="place-search">
      <SearchArea onChange={() => setAreaVersion((v) => v + 1)} />
      <div className="search-bar">
        <input
          type="search"
          inputMode="search"
          value={q}
          placeholder="Search restaurants by name"
          aria-label="Search restaurants online"
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {status === 'idle' && <p className="muted small center">Type at least 3 letters, e.g. “pho” or “Falafel’s”.</p>}
      {status === 'loading' && <p className="muted small center">Searching…</p>}
      {status === 'error' && <p className="field-error center">{error}</p>}
      {status === 'done' && results.length === 0 && (
        <div className="empty">
          <p>No matches online. New places are sometimes missing.</p>
          <a className="btn small" href={href.add}>
            Add it as a custom spot
          </a>
        </div>
      )}
      {results.length > 0 && (
        <ul className="place-results">
          {results.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onPick(r)}>
                <span className="place-title">
                  <strong>{r.name}</strong>
                  {r.distanceMiles != null && <span className="distance">{r.distanceMiles} mi</span>}
                </span>
                <span className="muted small">
                  {[r.address, [...r.cuisines, ...r.kinds][0]?.replace(/_/g, ' ')].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="attribution">{attribution}</p>
    </div>
  );
}
