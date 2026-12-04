import { useState } from 'react';
import { getTheme, setTheme, type Theme } from '../theme.ts';

const OPTIONS: { value: Theme; label: string; icon: string }[] = [
  { value: 'system', label: 'Match phone', icon: '🌗' },
  { value: 'light', label: 'Light', icon: '☀️' },
  { value: 'dark', label: 'Dark', icon: '🌙' },
];

export function ThemeSwitch() {
  const [theme, set] = useState<Theme>(getTheme);
  return (
    <div className="segmented theme-switch" role="radiogroup" aria-label="Theme">
      {OPTIONS.map((o) => (
        <button
          type="button"
          key={o.value}
          role="radio"
          aria-checked={theme === o.value}
          className={theme === o.value ? 'seg on' : 'seg'}
          onClick={() => {
            setTheme(o.value);
            set(o.value);
          }}
        >
          <span aria-hidden>{o.icon}</span> {o.label}
        </button>
      ))}
    </div>
  );
}
