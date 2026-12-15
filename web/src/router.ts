import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

/**
 * Tiny hash router: #/pick, #/spots, #/spots/12, #/spots/12/edit, #/add, #/add/search, #/categories,
 * #/settings (#/account is an old alias), #/invite/<token>.
 * Hash routes keep the back button working and need no server config.
 */
export type Route =
  | { name: 'pick' }
  | { name: 'spots' }
  | { name: 'spot'; id: number }
  | { name: 'edit'; id: number }
  | { name: 'add'; mode: 'custom' | 'search' }
  | { name: 'categories' }
  | { name: 'settings' }
  | { name: 'invite'; token: string };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const id = Number(parts[1]);
  switch (parts[0]) {
    case 'spots':
      if (Number.isInteger(id) && id > 0) return parts[2] === 'edit' ? { name: 'edit', id } : { name: 'spot', id };
      return { name: 'spots' };
    case 'add':
      return { name: 'add', mode: parts[1] === 'search' ? 'search' : 'custom' };
    case 'categories':
      return { name: 'categories' };
    case 'settings':
    case 'account':
      return { name: 'settings' };
    case 'invite':
      return parts[1] ? { name: 'invite', token: parts[1] } : { name: 'pick' };
    default:
      return { name: 'pick' };
  }
}

export const href = {
  pick: '#/',
  spots: '#/spots',
  spot: (id: number) => `#/spots/${id}`,
  edit: (id: number) => `#/spots/${id}/edit`,
  add: '#/add',
  addSearch: '#/add/search',
  categories: '#/categories',
  settings: '#/settings',
  invite: (token: string) => `#/invite/${token}`,
};

export const navigate = (to: string, opts: { replace?: boolean } = {}) => {
  if (opts.replace) location.replace(to);
  else location.hash = to;
};

// We put each screen at the top ourselves; the browser restoring an old scroll
// position after the swap makes the page jump on iPhone.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/**
 * The current route. The swap to the new screen and the scroll to the top
 * happen in the same frame: rendering synchronously (flushSync) on hashchange
 * means the phone never paints the old screen scrolled up, or a half-drawn new
 * one, which showed as a flicker in the iPhone Home Screen app.
 */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const update = () => {
      flushSync(() => setRoute(parseRoute(location.hash)));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}
