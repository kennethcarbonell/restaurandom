import { useEffect, useState } from 'react';
import { updateStatusBar } from './theme.ts';

/**
 * Accent color (the app's orange by default). Saved on this device, like Light/Dark.
 * The colors for both light and dark mode are worked out once and stored, so the
 * tiny script in index.html can apply them before first paint (no flash of orange).
 */

export type AccentPreset = { id: string; name: string; light: string; dark: string };

export const DEFAULT_ACCENT = 'tomato';

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'tomato', name: 'Tomato', light: '#e4572e', dark: '#ff7f57' },
  { id: 'cherry', name: 'Cherry', light: '#d33545', dark: '#ff6b78' },
  { id: 'berry', name: 'Berry', light: '#cc2f6b', dark: '#ff6ea4' },
  { id: 'grape', name: 'Grape', light: '#7a4bd0', dark: '#ab8cff' },
  { id: 'blueberry', name: 'Blueberry', light: '#2f6ad8', dark: '#73a2ff' },
  { id: 'mint', name: 'Mint', light: '#0f877c', dark: '#3fcdbb' },
  { id: 'basil', name: 'Basil', light: '#2e8a3c', dark: '#66d276' },
  { id: 'mustard', name: 'Mustard', light: '#b77c00', dark: '#f5b83d' },
];

export type Accent = { id: string; hex?: string };

type Stored = Accent & { vars: Record<string, string> };

const KEY = 'rr.accent';
const EVENT = 'rr-accent';
const LIGHT_BG = '#ffffff';
const DARK_BG = '#171311';
const DARK_TEXT = '#1a1210';

// ---------- color math ----------

type RGB = [number, number, number];

function parse(hex: string): RGB {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as RGB;
}

function toHex(rgb: RGB): string {
  return '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
}

function mix(a: string, b: string, amountOfA: number): string {
  const x = parse(a);
  const y = parse(b);
  return toHex([0, 1, 2].map((i) => x[i] * amountOfA + y[i] * (1 - amountOfA)) as RGB);
}

function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/** Text on a filled accent button: white unless the accent is too light for it. */
function textOn(accent: string): string {
  return contrast(accent, '#ffffff') >= contrast(accent, DARK_TEXT) ? '#ffffff' : DARK_TEXT;
}

/** Nudge a color toward black or white until it stands out enough from the page. */
function readableOn(color: string, bg: string, min: number): string {
  const toward = luminance(bg) > 0.5 ? '#000000' : '#ffffff';
  let c = color;
  for (let i = 0; i < 12 && contrast(c, bg) < min; i++) c = mix(c, toward, 0.88);
  return c;
}

export function isHex(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
}

/** Light- and dark-mode colors for an accent. */
export function accentColors(accent: Accent): { light: string; dark: string } {
  const preset = ACCENT_PRESETS.find((p) => p.id === accent.id);
  if (preset) return preset;
  const hex = isHex(accent.hex) ? accent.hex.toLowerCase() : ACCENT_PRESETS[0].light;
  return {
    light: readableOn(hex, LIGHT_BG, 3),
    // A little brighter on the dark background, like the built-in colors.
    dark: readableOn(mix(hex, '#ffffff', 0.8), DARK_BG, 4.5),
  };
}

/** CSS variables styles.css reads for light (-l) and dark (-d) mode. */
export function accentVars(accent: Accent): Record<string, string> {
  const { light, dark } = accentColors(accent);
  return {
    '--accent-l': light,
    '--accent-l-text': textOn(light),
    '--accent-l-soft': mix(light, LIGHT_BG, 0.17),
    '--accent-d': dark,
    '--accent-d-text': textOn(dark),
    '--accent-d-soft': mix(dark, DARK_BG, 0.22),
  };
}

// ---------- saved choice ----------

function readStored(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Stored;
    return v && typeof v.id === 'string' ? v : null;
  } catch {
    return null;
  }
}

export function getAccent(): Accent {
  const s = readStored();
  return s ? { id: s.id, hex: s.hex } : { id: DEFAULT_ACCENT };
}

/** The accent's light-mode color, used for the phone's status bar. */
export function accentLight(): string {
  return accentColors(getAccent()).light;
}

export function setAccent(accent: Accent) {
  const vars = accentVars(accent);
  try {
    if (accent.id === DEFAULT_ACCENT) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ ...accent, vars }));
  } catch {
    // storage blocked: still apply for this visit
  }
  const style = document.documentElement.style;
  for (const [k, v] of Object.entries(vars)) {
    if (accent.id === DEFAULT_ACCENT) style.removeProperty(k);
    else style.setProperty(k, v);
  }
  updateStatusBar();
  window.dispatchEvent(new Event(EVENT));
}

/** The current accent choice, kept in step across every screen. */
export function useAccent(): Accent {
  const [accent, set] = useState<Accent>(getAccent);
  useEffect(() => {
    const update = () => set(getAccent());
    window.addEventListener(EVENT, update);
    return () => window.removeEventListener(EVENT, update);
  }, []);
  return accent;
}
