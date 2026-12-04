import { api, type Spot } from '../api.ts';
import { CategoryTags } from '../components/SpotCard.tsx';
import { useData } from '../data.tsx';
import { mapsUrl, priceLabel, relativeDays } from '../format.ts';
import { href } from '../router.ts';
import { useToast } from '../toast.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';

export function SpotDetail({ id }: { id: number }) {
  const { spots, upsertSpot, loaded } = useData();
  const toast = useToast();
  const spot = spots.find((s) => s.id === id);

  if (!spot) {
    return (
      <section className="view">
        {loaded && (
          <div className="empty">
            <p>That spot doesn’t exist anymore.</p>
            <a className="btn" href={href.spots}>
              Back to spots
            </a>
          </div>
        )}
      </section>
    );
  }

  const run = async (fn: () => Promise<Spot>, msg?: string, undo?: () => Promise<Spot>) => {
    try {
      upsertSpot(await fn());
      if (msg)
        toast({
          text: msg,
          action: undo ? { label: 'Undo', run: () => void undo().then(upsertSpot) } : undefined,
        });
    } catch (e) {
      toast({ text: (e as Error).message });
    }
  };

  return (
    <section className="view">
      <header className="view-header">
        <a className="back" href={href.spots} aria-label="Back to spots">
          ‹
        </a>
        <h1 className="detail-title">{spot.name}</h1>
        <button
          className={spot.favorite ? 'icon-btn fav on' : 'icon-btn fav'}
          aria-pressed={spot.favorite}
          aria-label={spot.favorite ? 'Remove from favorites' : 'Add to favorites'}
          onClick={() => void run(() => api.updateSpot(spot.id, { favorite: !spot.favorite }))}
        >
          {spot.favorite ? '★' : '☆'}
        </button>
        <ThemeToggle />
      </header>

      <div className="card detail">
        <CategoryTags ids={spot.categoryIds} />
        <dl className="facts">
          {spot.price && (
            <>
              <dt>Price</dt>
              <dd>{priceLabel(spot.price)}</dd>
            </>
          )}
          {spot.area && (
            <>
              <dt>Area</dt>
              <dd>{spot.area}</dd>
            </>
          )}
          {spot.address && (
            <>
              <dt>Address</dt>
              <dd>{spot.address}</dd>
            </>
          )}
          <dt>Visits</dt>
          <dd>
            {spot.visitCount
              ? `${spot.visitCount}× · last ${relativeDays(spot.lastVisitedAt).toLowerCase()}`
              : 'Not yet'}
          </dd>
          {spot.url && (
            <>
              <dt>Link</dt>
              <dd>
                <a href={spot.url} target="_blank" rel="noreferrer">
                  {spot.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                </a>
              </dd>
            </>
          )}
        </dl>
        {spot.notes && <p className="notes">{spot.notes}</p>}
      </div>

      <div className="stack">
        <button
          className="btn primary wide"
          onClick={() =>
            void run(() => api.addVisit(spot.id), `Logged a visit to ${spot.name}`, () => api.undoVisit(spot.id))
          }
        >
          We went here today
        </button>
        <a className="btn wide" href={mapsUrl(spot)} target="_blank" rel="noreferrer">
          Directions
        </a>
        <a className="btn ghost wide" href={href.edit(spot.id)}>
          Edit
        </a>
      </div>
    </section>
  );
}
