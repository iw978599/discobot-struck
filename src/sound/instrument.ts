import { START, type Settings } from './settings';
import { Voice } from './voice';

// A box the objects stand on: a few broad resonances of its own, the same for every note, as a guitar's are.
const BOX = [1, 1.86, 2.31, 3.42, 4.6, 6.13, 8.4, 11.2], BOX_LOUD = [1, 0.9, 0.55, 0.6, 0.45, 0.4, 0.3, 0.2];
class Body {
  private readonly state = new Float64Array(BOX.length * 4); private readonly made = new Float64Array(BOX.length * 3); private size = -1;
  constructor(private readonly rate: number) {}
  render(input: Float32Array, left: Float32Array, right: Float32Array, amount: number, size: number, frames: number) {
    if (size !== this.size) {
      this.size = size;
      const lowest = 420 * 0.16 ** size;
      BOX.forEach((ratio, index) => { const f = Math.min(this.rate * 0.4, lowest * ratio), w = 2 * Math.PI * f / this.rate, r = Math.exp(-Math.PI * f / (7 + index) / this.rate); this.made[index * 3] = 2 * r * Math.cos(w); this.made[index * 3 + 1] = -r * r; this.made[index * 3 + 2] = (1 - r * r) * 0.5 * BOX_LOUD[index]; });
    }
    const { state, made } = this, dry = 1 - amount * 0.45;
    for (let at = 0; at < frames; at++) {
      const x = input[at]; let l = 0, r = 0;
      for (let index = 0; index < BOX.length; index++) {
        const s = index * 4, m = index * 3, y = made[m + 2] * (x - state[s + 1]) + made[m] * state[s + 2] + made[m + 1] * state[s + 3];
        state[s + 1] = state[s]; state[s] = x; state[s + 3] = state[s + 2]; state[s + 2] = y;
        if (index % 2) l += y; else r += y;
        if (index < 2) { l += y * 0.5; r += y * 0.5; }
      }
      left[at] = left[at] * dry + l * amount * 2.4; right[at] = right[at] * dry + r * amount * 2.4;
    }
    for (let index = 0; index < state.length; index++) if (Math.abs(state[index]) < 1e-20) state[index] = 0;
  }
}

export type Event = { kind: 'on'; id: number; note: number; velocity: number; time: number; seconds?: number } | { kind: 'off'; id: number; time: number };
export const VOICES = 10;
export class Instrument {
  settings: Settings = START;
  private readonly voices: Voice[]; private readonly box: Body; private events: Event[] = []; private begun = 0; private readonly sum = new Float32Array(2048);
  private level = START.level; private bodyAmount = START.body; private time = 0;
  constructor(readonly rate: number) { this.voices = Array.from({ length: VOICES }, () => new Voice(rate)); this.box = new Body(rate); }
  get busy() { return this.voices.some(voice => !voice.quiet) || this.events.length > 0; }
  // Times are in seconds by the clock `render` is told.
  play(event: Event) {
    const put = (item: Event) => { let at = this.events.length; while (at > 0 && this.events[at - 1].time > item.time) at--; this.events.splice(at, 0, item); };
    if (this.events.length > 4000) return;
    put(event);
    if (event.kind === 'on' && event.seconds !== undefined) put({ kind: 'off', id: event.id, time: event.time + event.seconds });
  }
  // Lets go of everything, and forgets what was to start at or after `time`.
  hush(time: number) { this.events = this.events.filter(event => event.kind === 'off' || event.time < time); for (const voice of this.voices) if (voice.held && voice.id !== null) this.play({ kind: 'off', id: voice.id, time }); }
  private take(event: Event) {
    if (event.kind === 'off') { for (const voice of this.voices) if (voice.id === event.id) voice.release(); return; }
    // The same note struck again is the same object: it is not there twice.
    const voice = this.voices.find(item => item.quiet) ?? this.voices.reduce((a, b) => (a.held === b.held ? (a.begun <= b.begun ? a : b) : a.held ? b : a));
    voice.start(event.id, event.note, Math.max(0.02, Math.min(1, event.velocity)), this.settings, ++this.begun);
  }
  render(left: Float32Array, right: Float32Array, time = this.time) {
    const frames = left.length, sum = this.sum.subarray(0, frames);
    left.fill(0); right.fill(0); sum.fill(0);
    for (let at = 0; at < frames;) {
      while (this.events.length && Math.round((this.events[0].time - time) * this.rate) <= at) this.take(this.events.shift()!);
      const next = this.events.length ? Math.round((this.events[0].time - time) * this.rate) : frames, to = Math.min(frames, next, at + 32);
      for (const voice of this.voices) voice.render(left, right, sum, at, to);
      at = to;
    }
    this.bodyAmount += (this.settings.body - this.bodyAmount) * 0.2;
    this.box.render(sum, left, right, this.bodyAmount, this.settings.size, frames);
    const start = this.level; this.level += (this.settings.level - this.level) * 0.2;
    for (let at = 0; at < frames; at++) {
      const gain = start + (this.level - start) * at / frames, bend = (x: number) => { const size = Math.abs(x); return size < 0.7 ? x : Math.sign(x) * (0.7 + 0.29 * Math.tanh((size - 0.7) / 0.29)); };
      left[at] = bend(left[at] * gain); right[at] = bend(right[at] * gain);
    }
    this.time = time + frames / this.rate;
  }
}
// One note alone, as long as asked, for a file.
export function strike(settings: Settings, note: number, velocity: number, held: number, seconds: number, rate = 44100): [Float32Array, Float32Array] {
  const instrument = new Instrument(rate), frames = Math.round(seconds * rate), left = new Float32Array(frames), right = new Float32Array(frames);
  instrument.settings = settings; instrument.play({ kind: 'on', id: 1, note, velocity, time: 0, seconds: held });
  for (let at = 0; at < frames; at += 128) instrument.render(left.subarray(at, at + 128), right.subarray(at, at + 128), at / rate);
  return [left, right];
}
