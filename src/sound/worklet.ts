import { Instrument, type Event } from './instrument';
import { readSettings, type Settings } from './settings';

// The audio thread: this page's own playing on the first output, and each Discobot lane it plays on one of the rest,
// so that Discobot can mix every lane by itself. Times are the audio clock's.
export const PARTS = 6;
export type ToSound = { type: 'settings'; settings: Settings } | { type: 'play'; part: number; event: Event } | { type: 'hush'; part: number | null; time: number };
declare const sampleRate: number, currentTime: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: unknown): void;

class Struck extends AudioWorkletProcessor {
  private readonly parts = Array.from({ length: PARTS }, () => new Instrument(sampleRate));
  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<ToSound>) => {
      if (data.type === 'settings') { const settings = readSettings(data.settings); for (const part of this.parts) part.settings = settings; }
      else if (data.type === 'play') this.parts[data.part]?.play(data.event);
      else for (const [index, part] of this.parts.entries()) if (data.part === null || data.part === index) part.hush(data.time);
    };
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    outputs.forEach((output, index) => this.parts[index].render(output[0], output[1] ?? output[0], currentTime));
    return true;
  }
}
class Tap extends AudioWorkletProcessor {
  private left = new Float32Array(1024); private right = new Float32Array(1024); private count = 0; private start = 0;
  process(inputs: Float32Array[][]) {
    const [l, r] = inputs[0] ?? [];
    if (!this.count) this.start = currentTime;
    if (l) { this.left.set(l, this.count); this.right.set(r ?? l, this.count); }
    this.count += 128;
    if (this.count >= 1024) { this.port.postMessage({ time: this.start, left: this.left, right: this.right }, [this.left.buffer, this.right.buffer]); this.left = new Float32Array(1024); this.right = new Float32Array(1024); this.count = 0; }
    return true;
  }
}
registerProcessor('struck', Struck); registerProcessor('struck-tap', Tap);
