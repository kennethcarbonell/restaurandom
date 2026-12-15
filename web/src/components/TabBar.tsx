import type { Route } from '../router.ts';
import { href } from '../router.ts';

const tabs = [
  { key: 'pick', label: 'Pick', to: href.pick, icon: '🎲' },
  { key: 'spots', label: 'Spots', to: href.spots, icon: '📍' },
  { key: 'add', label: 'Add', to: href.add, icon: '＋' },
  { key: 'categories', label: 'Categories', to: href.categories, icon: '🏷️' },
  { key: 'settings', label: 'Settings', to: href.settings, icon: '⚙️' },
] as const;

export function TabBar({ route }: { route: Route }) {
  const active = route.name === 'spot' || route.name === 'edit' ? 'spots' : route.name;
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map((t) => (
        <a
          key={t.key}
          href={t.to}
          className={active === t.key ? `tab on tab-${t.key}` : `tab tab-${t.key}`}
          aria-current={active === t.key ? 'page' : undefined}
        >
          <span className="tab-icon" aria-hidden>
            {t.icon}
          </span>
          <span className="tab-label">{t.label}</span>
        </a>
      ))}
    </nav>
  );
}
