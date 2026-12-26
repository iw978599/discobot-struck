// What rings, and how. Every object vibrates in many ways at once; each way (a mode) has its own pitch, set by the
// object's shape. These are those pitches, as multiples of the lowest one, from the physics of each shape.
export const MODES = 40;
export type ShapeId = 'string' | 'bar' | 'tuned' | 'bell' | 'skin' | 'plate' | 'tube';
export interface Shape { id: ShapeId; name: string; says: string; ratios: number[]; }

const times = (make: (n: number) => number) => Array.from({ length: MODES }, (_, index) => make(index + 1));
const lowest = (list: number[]) => { const sorted = [...list].sort((a, b) => a - b).slice(0, MODES); return sorted.map(value => value / sorted[0]); };
// Zeros of the Bessel functions by McMahon's series, good to a cent or two past the first few, which are written out.
const FIRST = [[2.4048, 5.5201, 8.6537], [3.8317, 7.0156, 10.1735], [5.1356, 8.4172, 11.6198], [6.3802, 9.761, 13.0152], [7.5883, 11.0647, 14.3725], [8.7715, 12.3386, 15.7002], [9.9361, 13.5893, 17.0038], [11.0864, 14.8213, 18.2876], [12.2251, 16.0378, 19.5545]];
const bessel = (m: number, k: number) => { if (FIRST[m]?.[k - 1]) return FIRST[m][k - 1]; const b = (k + m / 2 - 0.25) * Math.PI, u = 4 * m * m; return b - (u - 1) / (8 * b) - 4 * (u - 1) * (7 * u - 31) / (3 * (8 * b) ** 3); };

export const SHAPES: Shape[] = [
  // A stiff string: a little sharper the higher it goes, as a piano's are.
  { id: 'string', name: 'String', says: 'Overtones in a row, a little stretched.', ratios: lowest(times(n => n * Math.sqrt(1 + 0.00012 * n * n))) },
  // Air in a tube closed at one end: odd overtones only.
  { id: 'tube', name: 'Tube', says: 'Every other overtone: hollow.', ratios: lowest(times(n => 2 * n - 1)) },
  // A bar cut away underneath until its second mode is two octaves up, and its third a tenth above that.
  { id: 'tuned', name: 'Tuned bar', says: 'A bar carved so that its overtones agree.', ratios: lowest(times(n => (n < 4 ? [1, 4, 10][n - 1] : 10 * ((2 * n + 1) / 7) ** 2))) },
  // A bar free at both ends, before anyone has tuned it.
  { id: 'bar', name: 'Bar', says: 'Overtones far apart and out of tune.', ratios: lowest(times(n => (n === 1 ? 3.0112 ** 2 : (2 * n + 1) ** 2))) },
  // A church bell's partials, from the note it is named for; the hum an octave under comes first.
  { id: 'bell', name: 'Bell', says: 'A minor third inside, and a hum below.', ratios: lowest([0.5, 1, 1.183, 1.506, 2, 2.514, 2.662, 3.011, 4.166, 5.433, 6.796, 8.215, ...Array.from({ length: MODES - 12 }, (_, index) => 9.7 + index * 1.55)]) },
  { id: 'skin', name: 'Skin', says: 'A drumhead: crowded, no clear note.', ratios: lowest(Array.from({ length: 14 }, (_, m) => Array.from({ length: 8 }, (_, k) => bessel(m, k + 1))).flat()) },
  // A thin square-ish plate held at its edges.
  { id: 'plate', name: 'Plate', says: 'Dense and metallic, like a gong or a sheet.', ratios: lowest(Array.from({ length: 12 }, (_, m) => Array.from({ length: 12 }, (_, n) => (m + 1) ** 2 + ((n + 1) * 1.31) ** 2)).flat()) },
];
export const shapeAt = (id: string) => Math.max(0, SHAPES.findIndex(shape => shape.id === id));

// Between two shapes, each mode slides from its pitch in one to its pitch in the other, evenly by ear.
export function ratiosAt(position: number, out = new Float64Array(MODES)): Float64Array {
  const at = Math.max(0, Math.min(SHAPES.length - 1, position)), from = SHAPES[Math.floor(at)].ratios, to = SHAPES[Math.min(SHAPES.length - 1, Math.floor(at) + 1)].ratios, part = at - Math.floor(at);
  for (let mode = 0; mode < MODES; mode++) out[mode] = from[mode] ** (1 - part) * to[mode] ** part;
  return out;
}
// The bell is named by its second partial, as bells are: its hum is what is lowest.
export const nominal = (position: number) => { const bell = shapeAt('bell'), near = Math.max(0, 1 - Math.abs(position - bell)); return 2 ** -near; };
