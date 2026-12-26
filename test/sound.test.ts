import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODES, SHAPES, nominal, ratiosAt, shapeAt } from '../src/sound/shapes';
import { LIMITS, START, TOUCHES, readSettings, type Settings } from '../src/sound/settings';
import { Instrument, strike } from '../src/sound/instrument';

const RATE = 44100, plain: Settings = { ...START, body: 0, scrape: 0, damper: 0, dull: 0.2, level: 1 };
// How strong one pitch is in a stretch of sound (Goertzel, with a window).
const at = (sound: Float32Array, pitch: number, from = 2000, length = 32768) => { let re = 0, im = 0; for (let index = 0; index < length; index++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * index / length), v = (sound[from + index] ?? 0) * w; re += v * Math.cos(2 * Math.PI * pitch * index / RATE); im += v * Math.sin(2 * Math.PI * pitch * index / RATE); } return Math.hypot(re, im) / length * 4; };
const loud = (sound: Float32Array, from: number, to: number) => Math.sqrt(sound.slice(from, to).reduce((sum, value) => sum + value * value, 0) / (to - from));
const peak = (sound: Float32Array) => sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);

test('every shape has all its modes in order, beginning at its lowest', () => {
  for (const shape of SHAPES) { assert.equal(shape.ratios.length, MODES); assert.equal(shape.ratios[0], 1); assert.ok(shape.ratios.every((ratio, index) => !index || ratio >= shape.ratios[index - 1]), shape.id); }
  const near = (value: number, wanted: number) => assert.ok(Math.abs(value / wanted - 1) < 0.004, `${value} for ${wanted}`);
  // Published values: a free bar 2.756 and 5.404, a drumhead 1.594, 2.136, 2.296 and 2.653, a marimba bar 4 and 10.
  near(SHAPES[shapeAt('bar')].ratios[1], 2.756); near(SHAPES[shapeAt('bar')].ratios[2], 5.404);
  [1.594, 2.136, 2.296, 2.653].forEach((ratio, index) => near(SHAPES[shapeAt('skin')].ratios[index + 1], ratio));
  near(SHAPES[shapeAt('tuned')].ratios[1], 4);
  assert.ok(ratiosAt(2.5)[1] > Math.min(SHAPES[2].ratios[1], SHAPES[3].ratios[1]) && ratiosAt(2.5)[1] < Math.max(SHAPES[2].ratios[1], SHAPES[3].ratios[1]));
});
test('a note is in tune, whatever it is made of', () => {
  SHAPES.forEach((shape, place) => { for (const note of [45, 69]) {
    const pitch = 440 * 2 ** ((note - 69) / 12) * nominal(place), [sound] = strike({ ...plain, shape: place, ring: 8 }, note, 0.8, 2, 2), here = at(sound, pitch);
    assert.ok(here > 0.003 && here > at(sound, pitch * 1.06) * 5 && here > at(sound, pitch * 0.94) * 5, `${shape.id} ${note}: ${here}`);
  } });
});
test('it rings for as long as it says, and the high modes go first', () => {
  const [sound] = strike({ ...plain, shape: 0, ring: 2, dull: 0 }, 57, 0.8, 3, 3), first = at(sound, 220, 4410, 16384), later = at(sound, 220, 4410 + 44100, 16384);
  // Sixty decibels in two seconds is thirty in one.
  assert.ok(Math.abs(20 * Math.log10(first / later) - 30) < 1.5, `${20 * Math.log10(first / later)} dB`);
  const [dull] = strike({ ...plain, shape: 0, ring: 4, dull: 0.6 }, 57, 0.8, 3, 3), fell = (pitch: number) => at(dull, pitch, 2000, 8192) / at(dull, pitch, 24000, 8192);
  assert.ok(fell(220 * 5) > fell(220) * 2);
});
test('a harder mallet and a harder hit are brighter; the middle of a string has no even overtones', () => {
  const bright = (settings: Partial<Settings>, velocity = 0.8) => { const [sound] = strike({ ...plain, shape: 0, ...settings }, 57, velocity, 1, 1); return at(sound, 220 * 9, 0, 8192) / at(sound, 220, 0, 8192); };
  assert.ok(bright({ hard: 0.9 }) > bright({ hard: 0.1 }) * 3); assert.ok(bright({ hard: 0.2 }, 1) > bright({ hard: 0.2 }, 0.2) * 1.05);
  const [middle] = strike({ ...plain, shape: 0, place: 0.5, hard: 0.9 }, 57, 0.8, 1, 1); assert.ok(at(middle, 440.2) < at(middle, 220) * 0.02);
});
test('letting go stops it when there is a damper', () => {
  const after = (damper: number) => { const [sound] = strike({ ...plain, ring: 8, damper }, 57, 0.8, 0.3, 1.5); return loud(sound, 40000, 50000); };
  assert.ok(after(1) < after(0) * 0.001); assert.ok(after(0) > 0.005);
});
test('bowed and blown it lasts while the key is held, at its own pitch, and ends after', () => {
  for (const touch of ['bow', 'blow'] as const) SHAPES.forEach((shape, place) => {
    const [sound] = strike({ ...plain, touch, shape: place, ring: 3, hard: 0.5, damper: 0.7 }, 57, 0.8, 3, 5), early = loud(sound, RATE, 1.5 * RATE), late = loud(sound, 2.4 * RATE, 2.9 * RATE);
    console.log(`# ${touch} ${shape.id}: ${early.toFixed(3)} ${late.toFixed(3)} after ${loud(sound, 4.5 * RATE, 5 * RATE).toFixed(5)}`);
    assert.ok(late > 0.03 && late < 0.45 && late > early * 0.3, `${touch} ${shape.id} lasts`); assert.ok(loud(sound, 4.5 * RATE, 5 * RATE) < late * 0.05, `${touch} ${shape.id} ends`);
  });
});
test('nothing anyone can set runs away, is silent for ever, or goes over full scale', () => {
  let seed = 7; const next = () => { seed = seed * 48271 % 2147483647; return seed / 2147483647; };
  const levels: number[] = [];
  for (let round = 0; round < 160; round++) {
    const settings = readSettings({ ...Object.fromEntries(Object.entries(LIMITS).map(([key, [low, high]]) => [key, next() < 0.15 ? low : next() > 0.85 ? high : low + (high - low) * next()])), level: 1, touch: TOUCHES[round % 4].id });
    const [left, right] = strike(settings, 24 + Math.floor(next() * 80), 0.8, 0.5, 0.8), most = Math.max(peak(left), peak(right));
    assert.ok([...left, ...right].every(Number.isFinite) && most <= 1, JSON.stringify(settings)); levels.push(most);
  }
  console.log(`# peaks: least ${Math.min(...levels).toFixed(3)}, middle ${[...levels].sort((a, b) => a - b)[80].toFixed(3)}, silent ${levels.filter(level => level < 0.01).length}`);
  assert.ok(levels.filter(level => level < 0.01).length < 8);
});
test('ten notes at once cost little, a chord is held to full scale, and silence costs nothing', () => {
  const instrument = new Instrument(48000), left = new Float32Array(128), right = new Float32Array(128); let most = 0;
  instrument.settings = { ...plain, shape: 0, ring: 10 };
  for (let id = 0; id < 14; id++) instrument.play({ kind: 'on', id, note: 36 + id * 4, velocity: 1, time: 0 });
  const began = performance.now(); for (let block = 0; block < 1875; block++) { instrument.render(left, right); most = Math.max(most, peak(left)); }
  const share = (performance.now() - began) / 5000; console.log(`# ten voices take ${(share * 100).toFixed(1)}% of real time`);
  assert.ok(share < 0.5 && most <= 1); instrument.settings = { ...instrument.settings, damper: 1 };
  instrument.hush(5); for (let block = 0; block < 20000 && instrument.busy; block++) instrument.render(left, right); assert.equal(instrument.busy, false);
});
test('settings from anywhere are held to their limits', () => {
  assert.deepEqual(readSettings(null), START); assert.deepEqual(readSettings({ shape: 'x', ring: NaN, touch: 'kick' }), START); assert.equal(readSettings({ ring: 1e9 }).ring, LIMITS.ring[1]);
});

test('an object survives being put in a link, and a bad link is nobody\'s object', async () => {
  const { readLink, writeLink } = await import('../src/link'), { PRESETS } = await import('../src/presets');
  for (const { settings } of PRESETS) { const back = readLink(writeLink(settings))!; assert.equal(back.touch, settings.touch); for (const [key, [low, high]] of Object.entries(LIMITS)) assert.ok(Math.abs((back as any)[key] - (settings as any)[key]) <= (high - low) / 1900, key); }
  for (const bad of ['', '#o=', '#o=kick.1.2', '#o=bow.1.2', '#o=<b>']) assert.equal(readLink(bad), null);
});
test('every object it starts with can be heard, and none is much louder than the rest', async () => {
  const { PRESETS } = await import('../src/presets');
  const levels = PRESETS.map(({ name, note, settings }) => { const [left, right] = strike({ ...settings, level: 1 }, note, 0.8, 1, 1), most = Math.max(peak(left), peak(right)), power = loud(left, 0, RATE / 2); console.log(`# ${name}: peak ${most.toFixed(2)}, loudness ${(20 * Math.log10(power)).toFixed(1)} dB`); return { name, most, power: 20 * Math.log10(power) }; });
  for (const { name, most, power } of levels) assert.ok(most > 0.08 && power > -36, name);
  assert.ok(Math.max(...levels.map(level => level.power)) - Math.min(...levels.map(level => level.power)) < 18);
});
