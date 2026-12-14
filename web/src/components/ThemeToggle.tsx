import { useEffect, useRef, useState } from 'react';
import { href } from '../router.ts';
import { getTheme, setTheme, type Theme } from '../theme.ts';

const OPTIONS: { value: Theme; label: string; icon: string }[] = [
  { value: 'system', label: 'Match device', icon: '🌗' },
  { value: 'light', label: 'Light', icon: '☀️' },
  { value: 'dark', label: 'Dark', icon: '🌙' },
];

/** Small light/dark menu for the top-right corner of each screen, with a link to Account. */
export function ThemeToggle() {
  const [theme, set] = useState<Theme>(getTheme);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const current = OPTIONS.find((o) => o.value === theme)!;
  return (
    <div className="theme-toggle" ref={ref}>
      <button
        type="button"
        className="theme-btn"
        aria-label={`Appearance: ${current.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Appearance"
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden>{current.icon}</span>
      </button>
      {open && (
        <div className="theme-menu" role="menu">
          {OPTIONS.map((o) => (
            <button
              type="button"
              key={o.value}
              role="menuitemradio"
              aria-checked={theme === o.value}
              className={theme === o.value ? 'on' : ''}
              onClick={() => {
                setTheme(o.value);
                set(o.value);
                setOpen(false);
              }}
            >
              <span aria-hidden>{o.icon}</span> {o.label}
              {theme === o.value && <span className="check" aria-hidden>✓</span>}
            </button>
          ))}
          <hr />
          <a role="menuitem" href={href.account} onClick={() => setOpen(false)}>
            <span aria-hidden>👤</span> Account &amp; people
          </a>
        </div>
      )}
    </div>
  );
}
