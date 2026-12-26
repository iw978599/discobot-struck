import { MODES, nominal, ratiosAt } from './shapes';
import type { Settings } from './settings';

// One object, touched once. Each mode is a point going round a circle that shrinks: exact at any pitch, and it
// cannot run away. A touch pushes all of them at once, each by how much it moves at the place touched.
const TAU = Math.PI * 2, PLACE_LEFT = 0.17, PLACE_RIGHT = 0.29;
const moves = (mode: number, place: number) => Math.sin((mode + 1) * Math.PI * place);

export class Voice {
  id: number | null = null; note = 0; begun = 0; held = false; quiet = true;
  private readonly rate: number;
  private readonly re = new Float64Array(MODES); private readonly im = new Float64Array(MODES);
  private readonly turn = new Float64Array(MODES); private readonly fall = new Float64Array(MODES); private readonly fallFree = new Float64Array(MODES);
  private readonly cos = new Float64Array(MODES); private readonly sin = new Float64Array(MODES);
  private readonly push = new Float64Array(MODES); private readonly left = new Float64Array(MODES); private readonly right = new Float64Array(MODES);
  private readonly ratios = new Float64Array(MODES);
  private count = 0; private velocity = 0; private age = 0; private contact = 0; private touch: Settings['touch'] = 'strike';
  private give = 0; private scrape = 0; private rattle = 0; private press = 0; private bow = 0; private breath = 0; private last = 0; private seed = 1; private rattled = 0; private scale = 1; private pressing = 0; private swell = 0;
  constructor(rate: number) { this.rate = rate; }
  private noise() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 1073741823.5 - 1; }

  start(id: number, note: number, velocity: number, s: Settings, begun: number) {
    const { rate } = this, pitch = 440 * 2 ** ((note - 69) / 12) * nominal(s.shape);
    Object.assign(this, { id, note, begun, held: true, quiet: false, velocity, age: 0, last: 0, breath: 0, rattled: 0, pressing: 0, swell: 0, touch: s.touch, give: s.give, scrape: s.scrape, rattle: s.rattle });
    this.seed = 1 + (id * 7919 + note * 104729) % 2147483000;
    ratiosAt(s.shape, this.ratios);
    // Large things ring longer than small ones.
    const ring = s.ring * (pitch / 220) ** -0.4;
    this.contact = Math.max(2, rate * (0.00012 + 0.0052 * (1 - s.hard) ** 2.4 * (1.25 - 0.5 * velocity)));
    // A mallet is on the object for a while, and hardly moves a mode that goes round more than once in that time.
    const reaches = (f: number) => { if (s.touch !== 'strike') return 1; const x = f * this.contact / rate; return Math.abs(x - 1) < 0.01 ? 0.5 : Math.abs(Math.sin(Math.PI * x) / (Math.PI * x) / (1 - x * x)); };
    let count = 0, loud = 0, grip = 0;
    for (let mode = 0; mode < MODES; mode++) {
      const f = pitch * this.ratios[mode] ** (1 + s.stretch);
      if (f > rate * 0.45 || f > 17000) continue;
      const seconds = ring / (1 + (s.dull * 3.2) ** 2 * (f / pitch - 1) * 0.35 + (s.dull * f / 5200) ** 2);
      const damped = s.damper > 0 ? Math.min(seconds, 0.04 + 6 * (1 - s.damper) ** 3) : seconds;
      this.turn[count] = TAU * f / rate;
      this.fallFree[count] = 10 ** (-3 / (Math.max(0.01, seconds) * rate)); this.fall[count] = 10 ** (-3 / (Math.max(0.01, damped) * rate));
      const place = moves(mode, s.place);
      // Pulling something aside moves the slow modes most; letting go starts them from there.
      this.push[count] = place * (s.touch === 'pluck' ? 1 / (1 + mode * (1.3 - s.hard)) : 1);
      this.left[count] = moves(mode, PLACE_LEFT); this.right[count] = moves(mode, PLACE_RIGHT);
      this.re[count] = this.im[count] = 0;
      loud += Math.abs(this.push[count]) * (Math.abs(this.left[count]) + Math.abs(this.right[count])) / 2 / (1 + mode * 0.12) * reaches(f); grip += this.push[count] ** 2;
      count++;
    }
    this.count = count;
    this.scale = loud > 0 ? 0.8 / Math.max(0.12, loud) : 0; this.press = grip > 0 ? 1 / grip : 0;
    this.bow = s.hard;
    this.aim(1);
  }
  release() { this.held = false; }
  stop() { this.id = null; this.quiet = true; this.held = false; }
  private aim(bend: number) { for (let mode = 0; mode < this.count; mode++) { const angle = Math.min(3, this.turn[mode] * bend); this.cos[mode] = Math.cos(angle); this.sin[mode] = Math.sin(angle); } }

  // Adds itself to both sides, and to `body`, which every voice shares.
  render(outLeft: Float32Array, outRight: Float32Array, body: Float32Array, from: number, to: number) {
    if (this.quiet) return;
    const { re, im, cos, sin, push, left, right, count, rate } = this, lasting = this.touch === 'bow' || this.touch === 'blow';
    if (this.give > 0 && this.age < rate) this.aim(1 + this.give * 0.9 * this.velocity ** 1.5 * Math.exp(-this.age / rate / 0.045));
    const fall = this.held ? this.fallFree : this.fall, strength = 0.25 + 0.75 * this.velocity;
    let peak = 0;
    for (let at = from; at < to; at++) {
      let force = 0;
      if (this.touch === 'strike') {
        if (this.age < this.contact) force = (1 - Math.cos(TAU * (this.age + 0.5) / this.contact)) / this.contact * this.velocity ** 1.4;
        if (this.scrape > 0 && this.age < rate * 0.03) force += this.noise() * this.scrape * 0.09 * this.velocity * Math.exp(-this.age / (rate * 0.005));
      } else if (this.touch === 'pluck') {
        if (this.age === 0) force = this.velocity ** 1.2;
        if (this.scrape > 0 && this.age < rate * 0.02) force += this.noise() * this.scrape * 0.12 * this.velocity * Math.exp(-this.age / (rate * 0.003));
      } else {
        this.pressing += ((this.held ? 1 : 0) - this.pressing) / (rate * (this.held ? 0.05 : 0.03));
        if (this.touch === 'bow') {
          // Friction: it grips while the bow and the object move together, and slips past a certain speed.
          const slip = this.pressing * 0.5 * strength + this.noise() * this.scrape * 0.03 - this.last, steep = 9 - 6 * this.bow;
          force = this.press * this.pressing * (0.25 + this.bow * 0.35) * slip * Math.exp(0.5 - steep * steep * slip * slip * 0.5) * 0.7;
        } else {
          // Air: noise, softer or brighter, that also leans on the way the object is already moving.
          const soft = 0.04 + 0.7 * this.bow ** 2; this.breath += (this.noise() - this.breath) * soft;
          force = this.press * this.pressing * strength * (this.breath * 0.05 / Math.sqrt(soft) * (0.4 + this.scrape) + Math.tanh(this.last * 3) * 0.004);
        }
      }
      let l = 0, r = 0, speed = 0;
      for (let mode = 0; mode < count; mode++) {
        const x = re[mode] + force * push[mode], y = im[mode], d = fall[mode], c = cos[mode], s = sin[mode];
        const nx = d * (c * x - s * y), ny = d * (s * x + c * y);
        re[mode] = nx; im[mode] = ny;
        l += ny * left[mode]; r += ny * right[mode];
        if (lasting) speed += nx * push[mode];
      }
      this.last = speed; this.age++;
      const gain = this.touch === 'bow' ? this.scale * 1.5 : lasting ? this.scale * 2.2 : this.scale;
      l *= gain; r *= gain;
      if (this.touch === 'blow') {
        // Breath eases off as the object answers, or a thing that rings for long would only grow.
        this.swell += (Math.abs(l) + Math.abs(r) - this.swell) * (12 / rate); const eased = 0.42 / (0.3 + this.swell); l *= eased; r *= eased;
      }
      if (this.rattle > 0) {
        // Something loose jumps when the object swings far enough to reach it.
        const reach = Math.max(0, Math.abs(l + r) * 0.5 - 0.012), buzz = this.noise() * reach * this.rattle * 1.6;
        this.rattled += (buzz - this.rattled) * 0.35; const high = buzz - this.rattled; l += high; r += high * 0.8;
      }
      const loud = Math.abs(l) + Math.abs(r); if (loud > peak) peak = loud;
      outLeft[at] += l; outRight[at] += r; body[at] += (l + r) * 0.5;
    }
    if (peak < 2e-5 && this.age > rate * 0.05 && !(lasting && this.held)) this.stop();
  }
}
