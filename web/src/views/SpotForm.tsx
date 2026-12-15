import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, type PlaceResult, type Spot, type SpotInput } from '../api.ts';
import { CategoryChips } from '../components/CategoryChips.tsx';
import { PriceChips } from '../components/PriceChips.tsx';
import { useData } from '../data.tsx';
import { suggestCategories } from '../placeCategories.ts';
import { href, navigate } from '../router.ts';
import { useToast } from '../toast.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';

type FormState = {
  name: string;
  area: string;
  address: string;
  price: number | null;
  notes: string;
  url: string;
  favorite: boolean;
  categoryIds: number[];
  lat: number | null;
  lon: number | null;
  source: string | null;
  sourceId: string | null;
};

const fromSpot = (s?: Spot): FormState => ({
  name: s?.name ?? '',
  area: s?.area ?? '',
  address: s?.address ?? '',
  price: s?.price ?? null,
  notes: s?.notes ?? '',
  url: s?.url ?? '',
  favorite: s?.favorite ?? false,
  categoryIds: s?.categoryIds ?? [],
  lat: s?.lat ?? null,
  lon: s?.lon ?? null,
  source: s?.source ?? null,
  sourceId: s?.sourceId ?? null,
});

/**
 * Add or edit a spot. `place` pre-fills a new spot from an online search
 * result; `embedded` drops the page header (when shown inside the Add tabs).
 */
export function SpotForm({
  spotId,
  place,
  embedded,
  onAdded,
}: {
  spotId?: number;
  place?: PlaceResult;
  embedded?: boolean;
  /** Called after a new spot is saved (the Add tab stays mounted, so it clears itself). */
  onAdded?: () => void;
}) {
  const { spots, categories, upsertSpot, removeSpot, session, loaded } = useData();
  const toast = useToast();
  const existing = spotId ? spots.find((s) => s.id === spotId) : undefined;
  const [form, setForm] = useState<FormState>(() => {
    const base = fromSpot(existing);
    if (!place) return base;
    return {
      ...base,
      name: place.name,
      address: place.address ?? '',
      area: place.area ?? '',
      url: place.url ?? '',
      lat: place.lat,
      lon: place.lon,
      source: session.placesSearch?.provider ?? null,
      sourceId: place.id,
      categoryIds: suggestCategories(place, categories),
    };
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  // If we landed on the edit page directly, the spot arrives after the first render.
  const hydrated = useRef(Boolean(existing));
  useEffect(() => {
    if (existing && !hydrated.current) {
      hydrated.current = true;
      setForm(fromSpot(existing));
    }
  }, [existing]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const duplicate =
    !spotId && form.name.trim().length > 2
      ? spots.find((s) => s.name.trim().toLowerCase() === form.name.trim().toLowerCase())
      : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Give the spot a name');
      nameRef.current?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    const input: SpotInput = { ...form };
    try {
      const saved = spotId ? await api.updateSpot(spotId, input) : await api.createSpot(input);
      upsertSpot(saved);
      toast({ text: spotId ? 'Saved' : `Added ${saved.name}` });
      if (spotId) navigate(href.spot(saved.id), { replace: true });
      else {
        setForm(fromSpot());
        onAdded?.();
        navigate(href.spot(saved.id));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!spotId) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await api.deleteSpot(spotId);
      removeSpot(spotId);
      toast({ text: 'Deleted' });
      navigate(href.spots, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (spotId && loaded && !existing) {
    return (
      <section className="view">
        <div className="empty">
          <p>That spot doesn’t exist anymore.</p>
          <a className="btn" href={href.spots}>
            Back to spots
          </a>
        </div>
      </section>
    );
  }

  const formEl = (
      <form className="form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Name</span>
          <input
            ref={nameRef}
            value={form.name}
            maxLength={120}
            autoComplete="off"
            placeholder="e.g. Pho Ha Noi"
            onChange={(e) => set('name', e.target.value)}
            required
          />
          {duplicate && (
            <span className="field-hint">
              You already have <a href={href.spot(duplicate.id)}>{duplicate.name}</a>.
            </span>
          )}
        </label>

        <div className="field">
          <span>Categories</span>
          <CategoryChips allowCreate selected={form.categoryIds} onChange={(ids) => set('categoryIds', ids)} />
        </div>

        <div className="field">
          <span>Price</span>
          <PriceChips value={form.price ? [form.price] : []} onChange={(v) => set('price', v[0] ?? null)} />
        </div>

        <label className="field">
          <span>Area or neighborhood</span>
          <input
            value={form.area}
            maxLength={120}
            placeholder="e.g. Japantown, Santana Row"
            onChange={(e) => set('area', e.target.value)}
          />
        </label>

        <label className="field">
          <span>Address</span>
          <input
            value={form.address}
            maxLength={300}
            autoComplete="off"
            placeholder="Optional"
            onChange={(e) => set('address', e.target.value)}
          />
        </label>

        <label className="field">
          <span>Link</span>
          <input
            type="url"
            inputMode="url"
            value={form.url}
            maxLength={500}
            placeholder="Menu, website or Yelp page (optional)"
            onChange={(e) => set('url', e.target.value)}
          />
        </label>

        <label className="field">
          <span>Notes</span>
          <textarea
            value={form.notes}
            maxLength={2000}
            rows={3}
            placeholder="What to order, when it’s busy…"
            onChange={(e) => set('notes', e.target.value)}
          />
        </label>

        <label className="switch-row">
          <span>★ Favorite</span>
          <input type="checkbox" checked={form.favorite} onChange={(e) => set('favorite', e.target.checked)} />
        </label>

        {error && <p className="field-error">{error}</p>}

        <div className="form-actions">
          <button className="btn primary wide" type="submit" disabled={saving}>
            {saving ? 'Saving…' : spotId ? 'Save changes' : 'Add spot'}
          </button>
          {spotId && (
            <button type="button" className={confirmDelete ? 'btn danger wide' : 'btn ghost wide'} onClick={() => void remove()}>
              {confirmDelete ? 'Tap again to delete for good' : 'Delete spot'}
            </button>
          )}
        </div>
      </form>
  );

  if (embedded) return formEl;

  return (
    <section className="view">
      <header className="view-header">
        {spotId && (
          <a className="back" href={href.spot(spotId)} aria-label="Back">
            ‹
          </a>
        )}
        <h1>{spotId ? 'Edit spot' : 'Add a spot'}</h1>
        <ThemeToggle />
      </header>
      {formEl}
    </section>
  );
}
