// The audio clock beside the computer's. In Firefox on Linux, asking how long sound takes to reach the speakers (both
// getOutputTimestamp and outputLatency do) can stop the whole page for good, so it is never asked there. Nothing is lost:
// what goes to Discobot leaves before the speakers. Its audio clock moves in jumps, so the gap between the two is averaged.
interface Stamp { contextTime: number; performanceTime: number }
const careful = /firefox/i.test(navigator.userAgent), gaps = new WeakMap<AudioContext, number>();
export function stampOf(context: AudioContext): Stamp | null {
  if (!careful) { const stamp = context.getOutputTimestamp?.(); return stamp?.performanceTime && stamp.contextTime ? { contextTime: stamp.contextTime, performanceTime: stamp.performanceTime } : null; }
  if (context.state !== 'running') return null;
  const contextTime = context.currentTime, now = performance.now() - contextTime * 1000, was = gaps.get(context), gap = was === undefined || Math.abs(now - was) > 60 ? now : was + (now - was) * 0.03;
  gaps.set(context, gap); return contextTime > 0 ? { contextTime, performanceTime: contextTime * 1000 + gap } : null;
}
