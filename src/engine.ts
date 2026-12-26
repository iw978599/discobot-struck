import type { Settings } from './sound/settings';
import type { Event } from './sound/instrument';
import type { ToSound } from './sound/worklet';

export const wallNow = () => performance.timeOrigin + performance.now();
export interface Block { wall: number; sampleRate: number; left: Float32Array; right: Float32Array }
const PARTS = 6;

export class Engine {
  context: AudioContext | null = null;
  private node: AudioWorkletNode | null = null; private monitor: GainNode | null = null; private scope: AnalyserNode | null = null;
  private readying: Promise<void> | null = null; private taps = new Map<number, AudioWorkletNode>(); private waiting: ToSound[] = [];
  constructor(private settings: Settings) {}
  // The sound can only be switched on by someone touching the page, or by Discobot's Play for a guest.
  ready(): Promise<void> {
    this.context ??= new AudioContext({ latencyHint: 'interactive' });
    const { context } = this;
    void context.resume().catch(() => undefined);
    return this.readying ??= (async () => {
      await context.audioWorklet.addModule(new URL('./struck.js', document.baseURI).href);
      this.node = new AudioWorkletNode(context, 'struck', { numberOfInputs: 0, numberOfOutputs: PARTS, outputChannelCount: Array(PARTS).fill(2) });
      this.monitor = context.createGain(); this.scope = context.createAnalyser(); this.scope.fftSize = 1024;
      this.node.connect(this.monitor, 0).connect(context.destination); this.node.connect(this.scope, 0);
      this.send({ type: 'settings', settings: this.settings });
      for (const message of this.waiting.splice(0)) this.send(message);
    })().catch(cause => { this.readying = null; throw cause; });
  }
  private send(message: ToSound) { if (this.node) this.node.port.postMessage(message); else if (this.waiting.length < 200) this.waiting.push(message); }
  set(settings: Settings) { this.settings = settings; if (this.node) this.send({ type: 'settings', settings }); }
  play(event: Event, part = 0) { this.send({ type: 'play', part, event }); }
  hush(part: number | null, time: number) { if (this.node) this.send({ type: 'hush', part, time }); }
  get now() { return this.context?.currentTime ?? 0; }
  get loud() { if (!this.scope) return 0; const data = new Float32Array(256); this.scope.getFloatTimeDomainData(data); return data.reduce((most, value) => Math.max(most, Math.abs(value)), 0); }

  // The audio clock and the computer's, which this page and Discobot share.
  timeAt(wall: number) { const context = this.context!, s = context.getOutputTimestamp(); return s.performanceTime && s.contextTime ? s.contextTime + (wall - performance.timeOrigin - s.performanceTime) / 1000 : context.currentTime + (wall - wallNow()) / 1000; }
  wallAt(time: number) { const context = this.context!, s = context.getOutputTimestamp(); return s.performanceTime && s.contextTime ? performance.timeOrigin + s.performanceTime + (time - s.contextTime) * 1000 : wallNow() + (time - context.currentTime) * 1000; }

  // Sends the sound of some parts away instead of to the speakers.
  stream(parts: number[], onBlock: (part: number, block: Block) => void) {
    const context = this.context!, node = this.node!;
    this.monitor!.gain.value = parts.length ? 0 : 1;
    for (const [part, tap] of this.taps) if (!parts.includes(part)) { node.disconnect(tap, part); tap.disconnect(); tap.port.onmessage = null; this.taps.delete(part); }
    for (const part of parts) if (!this.taps.has(part)) {
      const tap = new AudioWorkletNode(context, 'struck-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      tap.port.onmessage = ({ data }) => onBlock(part, { wall: this.wallAt(data.time), sampleRate: context.sampleRate, left: data.left, right: data.right });
      // The tap itself is silent; being connected keeps it running.
      node.connect(tap, part); tap.connect(context.destination); this.taps.set(part, tap);
    }
  }
}
