import { useEffect, useState } from 'react';
import { api, type SearchLocation, type Settings } from '../api.ts';

const RADII = [10, 25, 50, 100, 0];
const radiusLabel = (r: number) => (r ? `${r} mi` : 'Any');

/**
 * "Searching near X, within N mi · Change". Opens a panel to set your own
 * location (city, ZIP, address or current location) and radius. Calls
 * onChange after saving so the parent can re-run its search.
 */
export function SearchArea({ onChange }: { onChange: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api.settings().then(setSettings).catch(() => {});
  }, []);

  if (!settings) return null;
  const loc = settings.searchLocation ?? settings.defaults.searchLocation;
  const radius = settings.searchRadiusMiles ?? settings.defaults.searchRadiusMiles;

  const save = async (input: Parameters<typeof api.updateSettings>[0]) => {
    setSettings(await api.updateSettings(input));
    onChange();
  };

  return (
    <div className="card search-area">
      <div className="search-area-row">
        <span className="search-area-text">
          📍 Near <strong>{loc ? shortLabel(loc.label) : 'anywhere'}</strong>
          {loc && <span className="muted"> · {radius ? `within ${radius} mi` : 'any distance'}</span>}
        </span>
        <button type="button" className="btn small" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? 'Done' : 'Change'}
        </button>
      </div>
      {open && (
        <LocationPanel
          settings={settings}
          radius={radius}
          onPick={(searchLocation) => void save({ searchLocation }).then(() => setOpen(false))}
          onRadius={(r) => void save({ searchRadiusMiles: r })}
          onReset={() => void save({ searchLocation: null, searchRadiusMiles: null }).then(() => setOpen(false))}
        />
      )}
    </div>
  );
}

const shortLabel = (label: string) => label.replace(/, United States( of America)?$/, '');

function LocationPanel(props: {
  settings: Settings;
  radius: number;
  onPick: (loc: SearchLocation) => void;
  onRadius: (r: number) => void;
  onReset: () => void;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<SearchLocation[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [error, setError] = useState('');
  // Browsers only share your location with https pages (or localhost).
  const canLocate = window.isSecureContext && 'geolocation' in navigator;

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(async () => {
      setStatus('loading');
      try {
        const res = await api.geocode(text);
        if (!cancelled) {
          setResults(res.results);
          setStatus('idle');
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
  }, [q]);

  const locate = () => {
    setStatus('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setStatus('idle');
        props.onPick({
          label: 'My current location',
          lat: Math.round(pos.coords.latitude * 1e5) / 1e5,
          lon: Math.round(pos.coords.longitude * 1e5) / 1e5,
        });
      },
      (err) => {
        setStatus('error');
        setError(err.code === err.PERMISSION_DENIED ? 'Location access was blocked' : 'Couldn’t get your location');
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  };

  return (
    <div className="location-panel">
      <label className="field">
        <span>Search near</span>
        <input
          type="search"
          value={q}
          autoFocus
          placeholder="City, ZIP code or address"
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {status === 'loading' && <p className="muted small">Looking…</p>}
      {status === 'error' && <p className="field-error">{error}</p>}
      {results.length > 0 && (
        <ul className="place-results">
          {results.map((r, i) => (
            <li key={`${r.lat},${r.lon},${i}`}>
              <button type="button" onClick={() => props.onPick(r)}>
                <strong>{shortLabel(r.label)}</strong>
              </button>
            </li>
          ))}
        </ul>
      )}
      {canLocate && (
        <button type="button" className="btn small" onClick={locate}>
          📡 Use my current location
        </button>
      )}

      <div className="field">
        <span>How far</span>
        <div className="segmented" role="group" aria-label="Search radius">
          {RADII.map((r) => (
            <button
              type="button"
              key={r}
              className={props.radius === r ? 'seg on' : 'seg'}
              aria-pressed={props.radius === r}
              onClick={() => props.onRadius(r)}
            >
              {radiusLabel(r)}
            </button>
          ))}
        </div>
      </div>

      {(props.settings.searchLocation || props.settings.searchRadiusMiles != null) && (
        <button type="button" className="btn small ghost" onClick={props.onReset}>
          Reset to default ({shortLabel(props.settings.defaults.searchLocation?.label ?? 'anywhere')},{' '}
          {radiusLabel(props.settings.defaults.searchRadiusMiles)})
        </button>
      )}
    </div>
  );
}
