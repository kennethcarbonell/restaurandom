import { useEffect, useState } from 'react';

/**
 * Tiny hash router: #/pick, #/spots, #/spots/12, #/spots/12/edit, #/add, #/add/search, #/categories.
 * Hash routes keep the back button working and need no server config.
 */
export type Route =
  | { name: 'pick' }
  | { name: 'spots' }
  | { name: 'spot'; id: number }
  | { name: 'edit'; id: number }
  | { name: 'add'; mode: 'custom' | 'search' }
  | { name: 'categories' };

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
};

export const navigate = (to: string, opts: { replace?: boolean } = {}) => {
  if (opts.replace) location.replace(to);
  else location.hash = to;
};

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const update = () => {
      setRoute(parseRoute(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}
