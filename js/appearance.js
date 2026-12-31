// Folio appearance — accent presets and persistence. Available to everyone.
const ACCENT_KEY = 'folio_accent';
export const DEFAULT_ACCENT = 'ember';

export const ACCENT_PRESETS = [
  { id: 'ember', name: 'Ember', color: '#c2410c', dark: '#f08a5b' },
  { id: 'emerald', name: 'Emerald', color: '#047857', dark: '#34d399' },
  { id: 'violet', name: 'Violet', color: '#6d28d9', dark: '#a78bfa' },
  { id: 'rose', name: 'Rose', color: '#be123c', dark: '#fb7185' },
  { id: 'amber', name: 'Amber', color: '#b45309', dark: '#fbbf24' },
  { id: 'graphite', name: 'Graphite', color: '#475569', dark: '#94a3b8' }
];

const ACCENT_IDS = new Set(ACCENT_PRESETS.map((p) => p.id));

// Legacy value "blue" (Royal Blue) from older builds maps to the default Ember.
export function normalizeAccent(id) {
  if (id === 'blue') return DEFAULT_ACCENT;
  return ACCENT_IDS.has(id) ? id : DEFAULT_ACCENT;
}

export function getAccent() {
  try {
    return normalizeAccent(localStorage.getItem(ACCENT_KEY));
  } catch {
    return DEFAULT_ACCENT;
  }
}

export function applyAccent(id) {
  const preset = normalizeAccent(id);
  if (preset === DEFAULT_ACCENT) document.documentElement.removeAttribute('data-accent');
  else document.documentElement.setAttribute('data-accent', preset);
  try { localStorage.setItem(ACCENT_KEY, preset); } catch {}
  return preset;
}
