import type { Spot } from '../api.ts';
import { useData } from '../data.tsx';
import { priceLabel, relativeDays } from '../format.ts';
import { href } from '../router.ts';

export function SpotMeta({ spot }: { spot: Spot }) {
  const bits = [priceLabel(spot.price), spot.area].filter(Boolean);
  return bits.length ? <span className="meta">{bits.join(' · ')}</span> : null;
}

export function CategoryTags({ ids, limit }: { ids: number[]; limit?: number }) {
  const { categoryById } = useData();
  const cats = ids.map((id) => categoryById.get(id)).filter((c) => c !== undefined);
  const shown = limit ? cats.slice(0, limit) : cats;
  if (!cats.length) return null;
  return (
    <span className="tags">
      {shown.map((c) => (
        <span key={c.id} className="tag">
          {c.emoji ? `${c.emoji} ` : ''}
          {c.name}
        </span>
      ))}
      {cats.length > shown.length && <span className="tag more">+{cats.length - shown.length}</span>}
    </span>
  );
}

export function SpotRow({ spot }: { spot: Spot }) {
  return (
    <a className="spot-row" href={href.spot(spot.id)}>
      <div className="spot-row-main">
        <div className="spot-row-title">
          {spot.favorite && <span className="fav" aria-label="Favorite">★</span>}
          <span className="name">{spot.name}</span>
        </div>
        <SpotMeta spot={spot} />
        <CategoryTags ids={spot.categoryIds} limit={3} />
      </div>
      <div className="spot-row-side">
        <span className="last-visit">{spot.visitCount ? relativeDays(spot.lastVisitedAt) : 'New'}</span>
        <span className="chevron" aria-hidden>›</span>
      </div>
    </a>
  );
}
