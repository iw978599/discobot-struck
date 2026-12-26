import { START, type Settings } from './sound/settings';
const make = (name: string, note: number, patch: Partial<Settings>) => ({ name, note, settings: { ...START, stretch: 0, give: 0, rattle: 0, ...patch } });
// `note` is where each sounds most like itself, for trying it and for saving it as a single sound.
export const PRESETS = [
  make('Rosewood bar', 60, {}),
  make('Glass rod', 72, { shape: 3, ring: 4, dull: 0.12, hard: 0.75, place: 0.22, body: 0, damper: 0 }),
  make('Tin bell', 67, { shape: 4, ring: 5.5, dull: 0.3, hard: 0.6, place: 0.24, body: 0.1, damper: 0 }),
  make('Cathedral bell', 45, { shape: 4, ring: 13, dull: 0.35, hard: 0.3, place: 0.38, body: 0.2, size: 0.9, damper: 0 }),
  make('Gut string', 50, { touch: 'pluck', shape: 0, ring: 1.8, dull: 0.55, hard: 0.35, place: 0.18, scrape: 0.25, body: 0.65, size: 0.5, damper: 0.7 }),
  make('Piano wire', 48, { shape: 0, ring: 9, dull: 0.3, hard: 0.55, place: 0.12, scrape: 0.05, body: 0.35, size: 0.75, damper: 0.9 }),
  make('Bowed saw', 69, { touch: 'bow', shape: 2.6, ring: 5, dull: 0.4, hard: 0.35, place: 0.31, scrape: 0.15, body: 0.2, damper: 0.45 }),
  make('Cello-ish', 48, { touch: 'bow', shape: 0, ring: 1.4, dull: 0.35, hard: 0.6, place: 0.13, scrape: 0.3, body: 0.7, size: 0.55, damper: 0.75 }),
  make('Bottle', 62, { touch: 'blow', shape: 1, ring: 0.8, dull: 0.5, hard: 0.35, place: 0.5, scrape: 0.4, body: 0.15, damper: 0.7 }),
  make('Floor drum', 36, { shape: 5, ring: 0.9, dull: 0.6, hard: 0.25, place: 0.42, scrape: 0.15, give: 0.35, body: 0.4, size: 0.85, damper: 0 }),
  make('Skin and wires', 53, { shape: 5, ring: 0.4, dull: 0.4, hard: 0.8, place: 0.35, scrape: 0.5, give: 0.15, rattle: 0.9, body: 0.3, size: 0.4, damper: 0 }),
  make('Sheet steel', 43, { shape: 6, ring: 8, dull: 0.2, hard: 0.7, place: 0.11, scrape: 0.2, give: 0.05, body: 0, damper: 0 }),
  make('Loose plate', 55, { shape: 6, ring: 1.6, dull: 0.35, hard: 0.5, place: 0.27, rattle: 0.6, body: 0.25, size: 0.3, damper: 0.3 }),
  make('Between bell and drum', 52, { shape: 4.5, ring: 3.2, dull: 0.35, hard: 0.45, place: 0.33, give: 0.1, body: 0.3, size: 0.6, damper: 0.1 }),
  make('Frozen choir of rods', 64, { touch: 'blow', shape: 3.4, stretch: -0.15, ring: 11, dull: 0.15, hard: 0.6, place: 0.21, scrape: 0.1, body: 0.2, size: 0.7, damper: 0.2 }),
];
