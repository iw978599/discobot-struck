import { SHAPES } from './sound/shapes';
import type { Settings } from './sound/settings';

// The object from the side: what it is, bending as it rings. Each shape is an upper and a lower edge, so between
// two shapes there is always something to draw.
const EDGES: Array<(x: number) => [number, number]> = [
  () => [0.012, -0.012],
  x => [0.16, x > 0.97 ? 0.16 : -0.16],
  x => [0.11, -0.11 + 0.15 * Math.exp(-(((x - 0.5) / 0.2) ** 2))],
  () => [0.11, -0.11],
  x => { const u = Math.abs(x - 0.5) * 2, top = 0.62 * (1 - u ** 2.6) - 0.3; return [top, Math.max(-0.38, top - 0.1 - u ** 6 * 0.1)]; },
  x => { const rim = Math.min(x, 1 - x) < 0.035; return [rim ? 0.1 : 0.02, rim ? -0.4 : -0.015]; },
  x => { const curl = Math.sin(x * 5.2 + 0.4) * 0.05; return [curl + 0.022, curl - 0.022]; },
];
export class Picture {
  private energy = 0; private low = 1; private began = 0;
  constructor(private readonly canvas: HTMLCanvasElement, private readonly still: () => boolean) {}
  hit(note: number, velocity: number) { this.energy = Math.min(1, this.energy * 0.6 + velocity); this.low = 2 ** ((60 - note) / 24); this.began = performance.now(); }
  draw(s: Settings, loud: number) {
    const { canvas } = this, ratio = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
    const c = canvas.getContext('2d')!, pad = w * 0.06, wide = w - pad * 2, mid = h * 0.53, unit = Math.min(h * 0.8, wide * 0.5), t = (performance.now() - this.began) / 1000;
    c.setTransform(ratio, 0, 0, ratio, 0, 0); c.clearRect(0, 0, w, h);
    this.energy *= loud > 0.002 ? 0.995 : 0.9;
    const swing = this.still() ? 0 : Math.min(1, loud * 3) * this.energy * h * 0.07 * Math.min(2, this.low), at = Math.floor(s.shape), part = s.shape - at, next = Math.min(SHAPES.length - 1, at + 1);
    const bend = (x: number) => { let y = 0; for (let mode = 1; mode <= 4; mode++) y += Math.sin(mode * Math.PI * x) * Math.sin(mode * Math.PI * s.place) * Math.cos(t * (9 + mode * 7)) / mode; return y * swing; };
    const edge = (x: number, side: 0 | 1) => mid - (EDGES[at](x)[side] * (1 - part) + EDGES[next](x)[side] * part) * unit + bend(x);
    c.beginPath();
    for (let i = 0; i <= 160; i++) c.lineTo(pad + wide * i / 160, edge(i / 160, 0));
    for (let i = 160; i >= 0; i--) c.lineTo(pad + wide * i / 160, edge(i / 160, 1));
    c.closePath(); c.fillStyle = '#17130a'; c.fill(); c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#17130a'; c.stroke();
    // What touches it, where.
    const x = pad + wide * s.place, top = edge(s.place, 0), size = h * (0.035 + 0.05 * (1 - s.hard)), up = Math.min(1, t * 4);
    c.fillStyle = '#d3311c'; c.strokeStyle = '#d3311c'; c.lineWidth = 4;
    if (s.touch === 'strike') { const y = top - size - 4 - up * h * 0.1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + h * 0.3, y - h * 0.2); c.stroke(); c.beginPath(); c.arc(x, y, size, 0, 7); c.fill(); }
    else if (s.touch === 'pluck') { const y = top - 3 - up * h * 0.05; c.beginPath(); c.moveTo(x, y); c.lineTo(x - size, y - size * 2.4); c.lineTo(x + size, y - size * 2.4); c.fill(); }
    else if (s.touch === 'bow') { const slide = Math.sin(t * 2) * Math.min(1, loud * 4) * w * 0.05; c.lineWidth = 7 + s.hard * 8; c.beginPath(); c.moveTo(x - h * 0.42 + slide, top - h * 0.1); c.lineTo(x + h * 0.42 + slide, top + 2 - h * 0.02); c.stroke(); }
    else for (let line = -1; line <= 1; line++) { c.beginPath(); c.moveTo(x + line * size * 1.6, top - 10); c.lineTo(x + line * size * 1.6, top - 14 - h * (0.12 + loud * 0.15)); c.stroke(); }
  }
  placeAt(clientX: number) { const box = this.canvas.getBoundingClientRect(), x = (clientX - box.left - box.width * 0.06) / (box.width * 0.88); return Math.max(0, Math.min(1, x)); }
}
