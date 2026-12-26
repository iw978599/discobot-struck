import { SHAPES } from './shapes';

export const TOUCHES = [
  { id: 'strike', name: 'Strike', says: 'A mallet, soft to hard.' },
  { id: 'pluck', name: 'Pluck', says: 'Pulled aside and let go.' },
  { id: 'bow', name: 'Bow', says: 'Gripped and slipping for as long as the key is held.' },
  { id: 'blow', name: 'Blow', says: 'Air across it for as long as the key is held.' },
] as const;
export type Touch = typeof TOUCHES[number]['id'];

export interface Settings {
  touch: Touch;
  shape: number;   // a place along SHAPES; between two, something between them
  stretch: number; // overtones pushed apart or together
  ring: number;    // seconds the lowest mode of A3 takes to fall by 60 dB
  dull: number;    // how much sooner the high modes go
  hard: number;    // the mallet, or how close the bow and breath press
  place: number;   // where it is touched: 0.5 is the middle, 0 the edge
  scrape: number;  // noise of the touch itself
  give: number;    // how far a hard hit pushes the pitch up before it settles
  rattle: number;  // something loose against it
  body: number;    // how much of the sound goes through a box
  size: number;    // how large that box is
  damper: number;  // how firmly letting go of the key stops it
  level: number;
}
export const LIMITS: Record<Exclude<keyof Settings, 'touch'>, [number, number]> = {
  shape: [0, SHAPES.length - 1], stretch: [-0.4, 0.4], ring: [0.05, 14], dull: [0, 1], hard: [0, 1], place: [0.02, 0.5], scrape: [0, 1], give: [0, 1], rattle: [0, 1], body: [0, 1], size: [0, 1], damper: [0, 1], level: [0, 1],
};
export const START: Settings = { touch: 'strike', shape: 2, stretch: 0, ring: 2.6, dull: 0.45, hard: 0.35, place: 0.3, scrape: 0.1, give: 0, rattle: 0, body: 0.3, size: 0.45, damper: 0.2, level: 0.8 };

// Settings from storage, a link or another page: every number inside its limits, and what is missing as at the start.
export function readSettings(value: unknown, otherwise = START): Settings {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>, out = { ...otherwise };
  for (const [key, [low, high]] of Object.entries(LIMITS) as Array<[keyof typeof LIMITS, [number, number]]>) { const given = input[key]; if (typeof given === 'number' && Number.isFinite(given)) out[key] = Math.max(low, Math.min(high, given)); }
  if (TOUCHES.some(touch => touch.id === input.touch)) out.touch = input.touch as Touch;
  return out;
}
