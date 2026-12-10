import { useSyncExternalStore } from 'react';

// Toothless's settings and remote control, shared by the cat on the desktop (with his bed and
// bowls by the Dock) and the Toothless app. Kept between visits. The bed and bowls are off until
// the visitor puts them out; his meows are off until the visitor turns them on.
const KEY = 'toothless-settings';
const DEFAULTS = { bed: false, food: false, water: false, sound: false };

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (saved.sound === undefined && localStorage.getItem('toothless-sound') === '1') saved.sound = true;
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

let state = typeof window === 'undefined' ? { ...DEFAULTS } : load();
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export const catStore = {
  get: () => state,
  set(patch) {
    state = { ...state, ...patch };
    try {
      const { bed, food, water, sound } = state;
      localStorage.setItem(KEY, JSON.stringify({ bed, food, water, sound }));
    } catch {
      /* private mode: kept for this visit only */
    }
    emit();
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  // the running cat (set by the desktop cat once he has loaded), and his pounce reports
  engine: null,
  onPounce: null,
};

export function useCatSettings() {
  return useSyncExternalStore(catStore.subscribe, catStore.get, () => DEFAULTS);
}
