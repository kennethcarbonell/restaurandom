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

/**
 * Move to an in-app address without a browser navigation. A real navigation
 * (even just a #hash change) makes the iPhone Home Screen app redraw the
 * whole page, which showed as a flicker on every tab switch.
 */
export const navigate = (to: string, opts: { replace?: boolean } = {}) => {
  if (to === location.hash || (to === '#/' && !location.hash)) return void window.scrollTo(0, 0);
  if (opts.replace) history.replaceState(null, '', to);
  else history.pushState(null, '', to);
  window.dispatchEvent(new Event(ROUTE_EVENT));
};

const ROUTE_EVENT = 'rr-route';

// In-app links (href="#/...") go through navigate() instead of the browser.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element | null)?.closest?.('a[href^="#/"]');
  if (!a || a.getAttribute('target')) return;
  e.preventDefault();
  navigate(a.getAttribute('href')!);
});

// We put each screen at the top ourselves; the browser restoring an old scroll
// position after the swap makes the page jump on iPhone.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/**
 * The current route. The swap to the new screen and the scroll to the top
 * happen in the same frame (flushSync), so the phone never paints the old
 * screen scrolled up or a half-drawn new one.
 */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const update = () => {
      flushSync(() => setRoute(parseRoute(location.hash)));
      window.scrollTo(0, 0);
    };
    window.addEventListener(ROUTE_EVENT, update);
    window.addEventListener('popstate', update);
    window.addEventListener('hashchange', update);
    return () => {
      window.removeEventListener(ROUTE_EVENT, update);
      window.removeEventListener('popstate', update);
      window.removeEventListener('hashchange', update);
    };
  }, []);
  return route;
}
