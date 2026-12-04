import type { Spot } from './api.ts';

export const priceLabel = (price: number | null) => (price ? '$'.repeat(price) : '');

export function relativeDays(iso: string | null): string {
  if (!iso) return 'Never';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} wk ago`;
  if (days < 730) return `${Math.round(days / 30)} mo ago`;
  return `${Math.round(days / 365)} yr ago`;
}

/** Opens directions in Apple Maps on iPhone/iPad, Google Maps everywhere else. */
export function mapsUrl(spot: Pick<Spot, 'name' | 'address' | 'lat' | 'lon'>): string {
  const query = [spot.name, spot.address].filter(Boolean).join(', ');
  const isApple = /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;
  if (isApple) {
    const ll = spot.lat != null && spot.lon != null ? `&ll=${spot.lat},${spot.lon}` : '';
    return `https://maps.apple.com/?q=${encodeURIComponent(query)}${ll}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
